import { createWorker } from 'tesseract.js'
import { mkdir } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { unlink } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SPLIT_LAYOUT_RIGHT_EDGE } from './slides.js'

const here = dirname(fileURLToPath(import.meta.url))
const packagedLangPath = join(here, '..', 'assets', 'tessdata')

const HAN = /\p{Script=Han}/gu
const OTHER_CONTENT = /[A-Za-z0-9０-９]/g
const STRONG_MATH_SYMBOL = /[＝≈≠≡≤≥∫∮∑∏√∞∂∇Δδπθλμσ±→⇔∈∉⊂⊆∪∩]/gu
const FORMULA_PATTERN = /[A-Za-z0-9）)]\s*[=＝]\s*[A-Za-z0-9（(√-]|[A-Za-z]\s*[_^]\s*\{?\d|\b(?:frac|sqrt|sum|int|lim)\b\s*[({]/u
const NOISE_LINE = /知识产权保护|未经.{0,10}授权|不得翻录转载|追究法律责任|课堂教学视频受/u

function isAbortError(error) {
  return error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
}

/**
 * Normalize Tesseract's spaced Chinese output while leaving ordinary English
 * word spacing intact. This is deliberately conservative: the text cleanup
 * model still receives the text with frame indices and may remove OCR noise.
 */
export function normalizeOcrText(raw) {
  return String(raw ?? '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => {
      let text = line.replace(/[\u200b\ufeff]/g, '').replace(/[ \t]+/g, ' ').trim()
      if (!text) return ''
      text = text
        .replace(/\s+(?=\p{Script=Han}|[，。；：？！、（）《》“”‘’【】])/gu, '')
        .replace(/(?<=\p{Script=Han}|[，。；：？！、（）《》“”‘’【】])\s+/gu, '')
      return text
    })
    .filter(Boolean)
}

function countMatches(text, pattern) {
  pattern.lastIndex = 0
  return [...text.matchAll(pattern)].length
}

function isPlausibleNaturalText(text, confidence) {
  const han = countMatches(text, HAN)
  if (han >= 4) return true
  if (han >= 2 && confidence >= 28) return true
  // Latin/technical lines are trusted only when Tesseract itself is confident.
  return !/[\u3400-\u9fff]/u.test(text) && confidence >= 68 && /[A-Za-z]{2,}/.test(text)
}

/**
 * Turn raw Tesseract blocks into compact text, per-line confidence, and local
 * triage metrics. Geometry is retained only for diagnostics, not sent to LLM.
 */
export function summarizeOcr(data, { width = 1, height = 1 } = {}) {
  const lines = []
  for (const block of data?.blocks ?? []) {
    for (const paragraph of block.paragraphs ?? []) {
      for (const line of paragraph.lines ?? []) {
        const text = normalizeOcrText(line.text).join(' ')
        if (!text || text.length < 2 || NOISE_LINE.test(text)) continue
        const confidence = Math.max(0, Math.min(100, Number(line.confidence) || 0))
        const bbox = line.bbox ?? { x0: 0, y0: 0, x1: 0, y1: 0 }
        lines.push({
          text,
          confidence: Math.round(confidence),
          bbox: [bbox.x0, bbox.y0, bbox.x1, bbox.y1],
          relativeY: height ? (bbox.y0 + bbox.y1) / (2 * height) : 0,
        })
      }
    }
  }
  // Fallback for any provider/image result that only yielded plain text.
  if (lines.length === 0) {
    for (const text of normalizeOcrText(data?.text)) {
      if (text.length >= 2 && !NOISE_LINE.test(text)) lines.push({ text, confidence: Math.round(Number(data?.confidence) || 0) })
    }
  }
  lines.sort((a, b) => (a.bbox?.[1] ?? 0) - (b.bbox?.[1] ?? 0) || (a.bbox?.[0] ?? 0) - (b.bbox?.[0] ?? 0))
  const rawText = lines.map((line) => line.text).join('\n')
  const meaningfulChars = countMatches(rawText, HAN) + countMatches(rawText, OTHER_CONTENT)
  const hanChars = countMatches(rawText, HAN)
  const weighted = lines.reduce((sum, line) => sum + line.text.length * line.confidence, 0)
  const chars = lines.reduce((sum, line) => sum + line.text.length, 0)
  const highConfidenceChars = lines.filter((line) => line.confidence >= 35).reduce((sum, line) => sum + line.text.length, 0)
  const plausible = lines.filter((line) => isPlausibleNaturalText(line.text, line.confidence))
  const plausibleText = plausible.map((line) => line.text).join('\n')
  const plausibleChars = plausible.reduce((sum, line) => sum + line.text.length, 0)
  const plausibleConfidence = plausibleChars
    ? Math.round(plausible.reduce((sum, line) => sum + line.text.length * line.confidence, 0) / plausibleChars)
    : 0
  const confidence = chars ? Math.round(weighted / chars) : Math.round(Number(data?.confidence) || 0)
  const strongSymbols = countMatches(rawText, STRONG_MATH_SYMBOL)
  return {
    rawText,
    lines: lines.map(({ text, confidence: c, relativeY }) => ({ text, confidence: c, relativeY: Number((relativeY || 0).toFixed(3)) })),
    stats: {
      confidence,
      chars,
      meaningfulChars,
      hanChars,
      highConfidenceChars,
      plausibleChars,
      plausibleConfidence,
      reliableHanChars: countMatches(plausibleText, HAN),
      lineCount: lines.length,
      hasMathSymbols: strongSymbols >= 2 || FORMULA_PATTERN.test(rawText),
    },
  }
}

/**
 * Automatic hybrid routing. Most readable text slides only need the text model;
 * sparse, unreliable or symbol-heavy frames are queued for visual review.
 */
export function chooseReviewMode(ocr, options = {}) {
  const policy = options.policy === 'all' || options.policy === 'text' ? options.policy : 'auto'
  if (policy === 'all') return { mode: 'visual', reason: '课程方案要求逐页复核图片', automatic: true }
  if (policy === 'text') return { mode: 'text', reason: '课程方案仅使用文字整理', automatic: true }
  const stats = ocr?.stats ?? {}
  const meaningful = Number(stats.meaningfulChars) || 0
  const confidence = Number(stats.confidence) || 0
  const reliableHan = Number(stats.reliableHanChars) || 0
  const plausibleChars = Number(stats.plausibleChars) || 0
  if (meaningful < 7 || plausibleChars < 6 || reliableHan < 3) {
    return { mode: 'visual', reason: 'OCR 文字过少，可能有图片、图表或公式', automatic: true }
  }
  if (stats.hasMathSymbols) return { mode: 'visual', reason: '检测到公式或符号，需要看图校对', automatic: true }
  if (
    reliableHan < 9 ||
    Number(stats.plausibleConfidence) < 25 ||
    (Number(stats.plausibleConfidence) < 32 && reliableHan < 24 && confidence < 35)
  ) {
    return { mode: 'visual', reason: 'OCR 可靠文字较少或置信度偏低', automatic: true }
  }
  return { mode: 'text', reason: '文字信息较完整，仅交给文字模型整理', automatic: true }
}

function runImagePrep(binary, args, signal) {
  return new Promise((resolve, reject) => {
    let stderr = ''
    let child
    try {
      child = spawn(binary, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'], signal })
    } catch (error) {
      reject(error)
      return
    }
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-1200)
    })
    child.once('error', (error) => {
      if (signal?.aborted || isAbortError(error)) reject(Object.assign(new Error('处理已取消。'), { name: 'AbortError' }))
      else reject(error)
    })
    child.once('close', (code) => {
      if (signal?.aborted) reject(Object.assign(new Error('处理已取消。'), { name: 'AbortError' }))
      else if (code === 0) resolve()
      else reject(new Error(`OCR 图像预处理失败：${stderr.trim() || `退出码 ${code}`}`))
    })
  })
}

/**
 * One lazily-created local Tesseract worker. All work stays on this machine
 * and the bundled fast integer models require no network access.
 */
export class LocalOcr {
  constructor({ cacheDir, workDir, ffmpeg, langPath = packagedLangPath } = {}) {
    this.cacheDir = cacheDir || join(here, '..', '.ocr-cache')
    this.workDir = workDir || join(this.cacheDir, 'prepared')
    this.ffmpeg = ffmpeg || null
    this.langPath = langPath
    this.workerPromise = null
    this.queue = Promise.resolve()
    this.disposed = false
  }

  async getWorker() {
    if (this.disposed) throw new Error('OCR 引擎已停止。')
    if (!this.workerPromise) {
      this.workerPromise = (async () => {
        await mkdir(this.cacheDir, { recursive: true })
        return await createWorker(['chi_sim', 'eng'], 1, {
          langPath: this.langPath,
          cachePath: this.cacheDir,
          cacheMethod: 'readOnly',
          gzip: true,
          logger: () => {},
          errorHandler: () => {},
        })
      })().catch((error) => {
        this.workerPromise = null
        throw new Error(`无法启动本地 OCR：${error?.message || error}`)
      })
    }
    return await this.workerPromise
  }

  async recognize(imagePath, { signal, width, height, layout = 'full' } = {}) {
    if (signal?.aborted) throw Object.assign(new Error('处理已取消。'), { name: 'AbortError' })
    const task = async () => {
      if (signal?.aborted) throw Object.assign(new Error('处理已取消。'), { name: 'AbortError' })
      const worker = await this.getWorker()
      if (signal?.aborted) throw Object.assign(new Error('处理已取消。'), { name: 'AbortError' })
      let prepared = null
      let ocrInput = imagePath
      try {
        // The fast Tesseract model reads enlarged teaching slides noticeably
        // better. For the split layout, crop away the companion column first.
        if (layout === 'split' && this.ffmpeg) {
          await mkdir(this.workDir, { recursive: true })
          prepared = join(this.workDir, `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.png`)
          const cropWidth = Math.max(2, Math.floor((width * SPLIT_LAYOUT_RIGHT_EDGE) / 2) * 2)
          const cropHeight = Math.max(2, Math.floor((height * 0.944) / 2) * 2)
          await runImagePrep(
            this.ffmpeg,
            ['-hide_banner', '-nostdin', '-loglevel', 'error', '-y', '-i', imagePath, '-vf', `crop=${cropWidth}:${cropHeight}:0:0,scale=1920:-2:flags=lanczos`, '-frames:v', '1', prepared],
            signal,
          )
          ocrInput = prepared
        }
        const { data } = await worker.recognize(ocrInput, {}, { text: true, blocks: true })
        const result = summarizeOcr(data, { width, height })
        result.layout = layout
        result.engine = 'tesseract.js/chi_sim+eng/fast'
        return result
      } catch (error) {
        if (isAbortError(error) || signal?.aborted) throw Object.assign(new Error('处理已取消。'), { name: 'AbortError' })
        throw new Error(`本地 OCR 识别失败：${error?.message || error}`)
      } finally {
        if (prepared) {
          try {
            await unlink(prepared)
          } catch {
            // Best-effort cleanup of the temporary enlarged frame.
          }
        }
      }
    }
    const run = this.queue.then(task, task)
    this.queue = run.catch(() => {})
    return await run
  }

  async dispose() {
    this.disposed = true
    const pending = this.workerPromise
    this.workerPromise = null
    if (pending) {
      try {
        const worker = await pending
        await worker.terminate()
      } catch {
        // A worker that failed during initialization has nothing to terminate.
      }
    }
  }
}
