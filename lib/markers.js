import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'

export const MARKER_GRID_WIDTH = 160
export const MARKER_GRID_HEIGHT = 90
export const MARKER_SET_VERSION = 1

/**
 * Geometry calibrated for the fixed front-of-class camera used by the
 * Military Theory recording room. Coordinates are in the 160×90 local gray
 * analysis grid. Other courses calibrate and store their own set.
 */
export const CLASSROOM_MARKER_PRESETS = [
  { id: 'clock', name: '电子时钟', rect: { x: 41, y: 0, w: 32, h: 15 }, threshold: 0.68 },
  { id: 'projector', name: '投影仪', rect: { x: 110, y: 0, w: 50, h: 27 }, threshold: 0.62 },
  { id: 'podium', name: '讲台', rect: { x: 0, y: 70, w: 40, h: 20 }, threshold: 0.6 },
]

function abortError() {
  return Object.assign(new Error('处理已取消。'), { name: 'AbortError' })
}

/** Decode one reference photo/screenshot into the same low-res grayscale grid used for every sampled video second. */
export async function decodeMarkerReference(ffmpeg, imagePath, signal) {
  if (!ffmpeg) throw new Error('没有找到内置 FFmpeg，无法读取标志物参考帧。')
  const args = [
    '-hide_banner', '-nostdin', '-loglevel', 'error',
    '-i', imagePath,
    '-frames:v', '1',
    '-vf', `scale=${MARKER_GRID_WIDTH}:${MARKER_GRID_HEIGHT}:flags=area,format=gray`,
    '-f', 'rawvideo', 'pipe:1',
  ]
  return await new Promise((resolve, reject) => {
    let child
    try {
      child = spawn(ffmpeg, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal })
    } catch (error) {
      reject(error)
      return
    }
    const chunks = []
    let stderr = ''
    let settled = false
    child.once('error', (error) => {
      if (settled) return
      settled = true
      reject(signal?.aborted || error?.name === 'AbortError' ? abortError() : error)
    })
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-1600)
    })
    child.stdout.on('data', (chunk) => chunks.push(chunk))
    child.once('close', (code) => {
      if (settled) return
      settled = true
      if (signal?.aborted) return reject(abortError())
      if (code !== 0) return reject(new Error(`读取参考帧失败：${stderr.trim() || `退出码 ${code}`}`))
      const bytes = Buffer.concat(chunks)
      if (bytes.length !== MARKER_GRID_WIDTH * MARKER_GRID_HEIGHT) return reject(new Error('参考帧尺寸无效，请选择清晰的 JPG/PNG 课堂实拍截图。'))
      resolve(bytes)
    })
  })
}

function clampRect(rect) {
  const x = Math.max(0, Math.min(MARKER_GRID_WIDTH - 1, Math.floor(Number(rect?.x) || 0)))
  const y = Math.max(0, Math.min(MARKER_GRID_HEIGHT - 1, Math.floor(Number(rect?.y) || 0)))
  const w = Math.max(4, Math.min(MARKER_GRID_WIDTH - x, Math.floor(Number(rect?.w) || 0)))
  const h = Math.max(4, Math.min(MARKER_GRID_HEIGHT - y, Math.floor(Number(rect?.h) || 0)))
  if (w < 4 || h < 4) throw new Error('标志物区域太小。')
  return { x, y, w, h }
}

/**
 * Extract fixed-object templates from one classroom-view reference. Each
 * patch is stored as z-scored local contrast, making matching robust to small
 * exposure differences between recordings while retaining shape/texture.
 */
export function buildMarkerSet({ profileId, gray, markers = CLASSROOM_MARKER_PRESETS, source = {} }) {
  if (!gray || gray.length !== MARKER_GRID_WIDTH * MARKER_GRID_HEIGHT) throw new Error('标志物参考图数据无效。')
  const built = []
  for (const marker of markers) {
    if (!marker?.id || !marker?.name) continue
    const rect = clampRect(marker.rect)
    const values = []
    let sum = 0
    let sumSq = 0
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        const value = gray[y * MARKER_GRID_WIDTH + x]
        values.push(value)
        sum += value
        sumSq += value * value
      }
    }
    const n = values.length
    const variance = sumSq / n - (sum / n) ** 2
    if (variance < 9) continue // Flat patches cannot identify a room.
    const threshold = Math.max(0.45, Math.min(0.95, Number(marker.threshold) || 0.65))
    built.push({ id: String(marker.id).slice(0, 30), name: String(marker.name).slice(0, 40), rect, threshold: Number(threshold.toFixed(2)), values })
  }
  if (built.length === 0) throw new Error('参考帧中没有提取到有纹理的标志物，请换一张更清晰的课堂实拍画面。')
  return {
    version: MARKER_SET_VERSION,
    profileId,
    createdAt: new Date().toISOString(),
    grid: { width: MARKER_GRID_WIDTH, height: MARKER_GRID_HEIGHT },
    rule: { minMatches: Math.min(2, built.length) },
    markers: built,
    source: { kind: 'classroom-reference', ...source },
  }
}

/** Validate a set loaded from disk and prepare compact normalized templates. */
export function prepareMarkerRuntime(set) {
  if (!set || set.version !== MARKER_SET_VERSION || !Array.isArray(set.markers) || set.markers.length === 0) return null
  const markers = []
  for (const marker of set.markers) {
    const rect = clampRect(marker.rect)
    if (!Array.isArray(marker.values) || marker.values.length !== rect.w * rect.h) continue
    const n = rect.w * rect.h
    let sum = 0
    let sumSq = 0
    for (const value of marker.values) {
      sum += value
      sumSq += value * value
    }
    const mean = sum / n
    const std = Math.sqrt(Math.max(1e-6, sumSq / n - mean * mean))
    const z = new Float32Array(n)
    for (let i = 0; i < n; i += 1) z[i] = (marker.values[i] - mean) / std
    markers.push({ id: marker.id, name: marker.name, rect, threshold: Number(marker.threshold) || 0.65, z, n, sqrtN: Math.sqrt(n), hash: createHash('sha1').update(Buffer.from(marker.values)).digest('hex').slice(0, 12) })
  }
  if (!markers.length) return null
  return { ...set, markers, rule: { minMatches: Math.max(1, Math.min(markers.length, Number(set.rule?.minMatches) || Math.min(2, markers.length))) } }
}

function normalizedCorrelation(frame, marker, dx, dy) {
  const { rect, z, n, sqrtN } = marker
  let sum = 0
  let sumSq = 0
  let dot = 0
  for (let y = 0; y < rect.h; y += 1) {
    const yy = rect.y + y + dy
    if (yy < 0 || yy >= MARKER_GRID_HEIGHT) continue
    for (let x = 0; x < rect.w; x += 1) {
      const xx = rect.x + x + dx
      if (xx < 0 || xx >= MARKER_GRID_WIDTH) continue
      const value = frame[yy * MARKER_GRID_WIDTH + xx]
      sum += value
      sumSq += value * value
      dot += value * z[y * rect.w + x]
    }
  }
  const variance = Math.max(1e-6, sumSq / n - (sum / n) ** 2)
  // z is scaled to unit variance over n samples, so n*sqrt(var) normalizes covariance to [-1,1].
  return dot / (n * Math.sqrt(variance))
}

/**
 * Directional rule: only views that visibly contain the calibrated classroom
 * landmarks at their expected full-video position/scale are classroom views.
 * Tiny picture-in-picture copies inside a slide do not match at full scale.
 */
export function evaluateClassroomView(signature, markerRuntime, { shifts = 2 } = {}) {
  if (!markerRuntime) return { classroom: false, matchCount: 0, minMatches: 0, matches: [], reason: 'no-markers' }
  const matches = []
  for (const marker of markerRuntime.markers) {
    let score = -1
    for (let dy = -shifts; dy <= shifts; dy += 1) {
      for (let dx = -shifts; dx <= shifts; dx += 1) {
        const value = normalizedCorrelation(signature, marker, dx, dy)
        if (value > score) score = value
      }
    }
    matches.push({ id: marker.id, name: marker.name, score: Number(score.toFixed(4)), threshold: marker.threshold, matched: score >= marker.threshold })
  }
  const matchCount = matches.filter((item) => item.matched).length
  return { classroom: matchCount >= markerRuntime.rule.minMatches, matchCount, minMatches: markerRuntime.rule.minMatches, matches }
}

export function markerSummary(markerRuntime) {
  if (!markerRuntime) return null
  return {
    version: markerRuntime.version,
    createdAt: markerRuntime.createdAt,
    rule: markerRuntime.rule,
    markers: markerRuntime.markers.map((marker) => ({ id: marker.id, name: marker.name, threshold: marker.threshold, hash: marker.hash })),
    source: markerRuntime.source ?? null,
  }
}
