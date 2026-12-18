import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)

/** Width and height of the tiny grayscale frames used only for local change detection. */
export const SIGNATURE_WIDTH = 160
export const SIGNATURE_HEIGHT = 90
export const SIGNATURE_BYTES = SIGNATURE_WIDTH * SIGNATURE_HEIGHT

export function resolveFfmpeg() {
  if (process.env.COURSE_NOTES_FFMPEG && existsSync(process.env.COURSE_NOTES_FFMPEG)) {
    return process.env.COURSE_NOTES_FFMPEG
  }
  try {
    const manifest = require.resolve('@ffmpeg-installer/win32-x64/package.json')
    const candidate = join(dirname(manifest), 'ffmpeg.exe')
    if (existsSync(candidate)) return candidate
  } catch {
    // The caller receives a clear, actionable error below.
  }
  return null
}

function tail(text, limit = 1800) {
  const clean = String(text ?? '').replace(/\u0000/g, '').trim()
  return clean.length > limit ? clean.slice(-limit) : clean
}

function isAbort(error, signal) {
  return signal?.aborted || error?.name === 'AbortError' || error?.code === 'ABORT_ERR'
}

/** Parse the human-readable header FFmpeg prints for an input file. */
export function parseProbe(stderr) {
  const text = String(stderr ?? '')
  const durationMatch = text.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/)
  if (!durationMatch) throw new Error('无法读取视频时长，文件可能不是有效的 MP4。')
  const durationSeconds =
    Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
  const videoLine = text.split(/\r?\n/).find((line) => /Stream #\d+:\d+.*Video:/.test(line))
  if (!videoLine) throw new Error('文件中没有可解码的视频画面。')
  const sizeMatch = videoLine.match(/(?:^|[\s,])(\d{2,5})x(\d{2,5})(?:[\s,\[]|$)/)
  if (!sizeMatch) throw new Error('无法读取视频分辨率。')
  const fpsMatch = videoLine.match(/([\d.]+)\s*fps/)
  return {
    durationSeconds,
    width: Number(sizeMatch[1]),
    height: Number(sizeMatch[2]),
    fps: fpsMatch ? Number(fpsMatch[1]) : null,
  }
}

async function collectProcess(binary, args, { signal } = {}) {
  return await new Promise((resolve, reject) => {
    let stderr = ''
    let child
    try {
      child = spawn(binary, args, {
        windowsHide: true,
        stdio: ['ignore', 'ignore', 'pipe'],
        signal,
      })
    } catch (error) {
      reject(error)
      return
    }
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-12000)
    })
    child.once('error', (error) => {
      if (isAbort(error, signal)) reject(Object.assign(new Error('处理已取消。'), { name: 'AbortError' }))
      else reject(error)
    })
    child.once('close', (code) => resolve({ code, stderr }))
  })
}

export async function probeVideo(binary, inputPath, options = {}) {
  const { stderr } = await collectProcess(binary, ['-hide_banner', '-nostdin', '-i', inputPath], options)
  return parseProbe(stderr)
}

/**
 * Decode one small grayscale frame per second. The video is decoded locally and
 * never written to a temporary movie or uploaded.
 */
export async function readSignatures(binary, inputPath, durationSeconds, options = {}) {
  const { signal, onProgress } = options
  const args = [
    '-hide_banner',
    '-nostdin',
    '-loglevel', 'error',
    '-i', inputPath,
    '-an', '-sn', '-dn',
    '-vf', `fps=1,scale=${SIGNATURE_WIDTH}:${SIGNATURE_HEIGHT}:flags=area,format=gray`,
    '-f', 'rawvideo',
    '-pix_fmt', 'gray',
    'pipe:1',
  ]
  return await new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(binary, args, {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        signal,
      })
    } catch (error) {
      reject(error)
      return
    }
    const frames = []
    let carry = Buffer.alloc(0)
    let stderr = ''
    let settled = false
    let lastReport = 0
    const expected = Math.max(1, Math.ceil(durationSeconds))
    const fail = (error) => {
      if (settled) return
      settled = true
      reject(error)
    }
    child.once('error', (error) => {
      if (isAbort(error, signal)) fail(Object.assign(new Error('处理已取消。'), { name: 'AbortError' }))
      else fail(error)
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-8000)
    })
    child.stdout.on('data', (chunk) => {
      if (settled) return
      carry = carry.length === 0 ? chunk : Buffer.concat([carry, chunk])
      while (carry.length >= SIGNATURE_BYTES) {
        frames.push(Buffer.from(carry.subarray(0, SIGNATURE_BYTES)))
        carry = carry.subarray(SIGNATURE_BYTES)
      }
      const now = Date.now()
      if (onProgress && now - lastReport > 200) {
        lastReport = now
        onProgress(frames.length, expected)
      }
    })
    child.once('close', (code) => {
      if (settled) return
      if (signal?.aborted) {
        fail(Object.assign(new Error('处理已取消。'), { name: 'AbortError' }))
        return
      }
      if (code !== 0) {
        fail(new Error(`FFmpeg 无法读取视频画面：${tail(stderr) || `退出码 ${code}`}`))
        return
      }
      if (frames.length === 0) {
        fail(new Error('没有从视频中解码出任何画面。'))
        return
      }
      settled = true
      onProgress?.(frames.length, frames.length)
      resolve({ frames, width: SIGNATURE_WIDTH, height: SIGNATURE_HEIGHT })
    })
  })
}

export async function extractFrame(binary, inputPath, timeSeconds, outputPath, options = {}) {
  await mkdir(dirname(outputPath), { recursive: true })
  const time = Math.max(0, timeSeconds)
  const args = [
    '-hide_banner',
    '-nostdin',
    '-loglevel', 'error',
    '-y',
    '-ss', time.toFixed(3),
    '-i', inputPath,
    '-map', '0:v:0',
    '-frames:v', '1',
    '-q:v', '2',
    outputPath,
  ]
  const { code, stderr } = await collectProcess(binary, args, options)
  if (code !== 0) throw new Error(`提取第 ${time.toFixed(0)} 秒的画面失败：${tail(stderr) || `退出码 ${code}`}`)
  if (!existsSync(outputPath)) throw new Error(`提取第 ${time.toFixed(0)} 秒的画面失败：没有生成图片。`)
  return outputPath
}

export function formatTimestamp(value) {
  const total = Math.max(0, Math.round(Number(value) || 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return [hours, minutes, seconds].map((part) => String(part).padStart(2, '0')).join(':')
}
