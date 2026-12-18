/**
 * Local, layout-aware slide detection.
 *
 * The recorded PKU lectures contain a moving classroom inset and a mouse
 * pointer on top of the PPT. The detector compares only pixels outside the
 * inset region and requires a stable state for more than one sampled frame.
 */

export const DEFAULT_IGNORE_REGIONS = [
  // Top-right classroom camera inset. Deliberately a little larger than the
  // inset visible in the lecture format to absorb scaling and rounding.
  { x0: 0.705, y0: 0, x1: 0.965, y1: 0.28 },
]

export const DETECTOR_DEFAULTS = {
  pixelDelta: 18,
  maxQuietMad: 1.15,
  maxSparseFraction: 0.0018,
  maxSparseMad: 2.4,
  minStableFrames: 2,
}

/**
 * Layouts observed in downloaded classroom recordings:
 * - `split`: a screen/PPT recording on the left, with a classroom camera or a
 *   dark companion column on the right;
 * - `full`: the teaching picture occupies the whole frame (the inset, when
 *   present, is only the small top-right camera tile).
 */
export const SPLIT_LAYOUT_RIGHT_EDGE = 0.748

export function buildAnalysisMask(width, height, { layout = 'full', ignoreRegions = DEFAULT_IGNORE_REGIONS } = {}) {
  const indexes = []
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = (x + 0.5) / width
      const ny = (y + 0.5) / height
      if (layout === 'split') {
        if (nx < SPLIT_LAYOUT_RIGHT_EDGE) indexes.push(y * width + x)
        continue
      }
      const ignored = ignoreRegions.some((r) => nx >= r.x0 && nx <= r.x1 && ny >= r.y0 && ny <= r.y1)
      if (!ignored) indexes.push(y * width + x)
    }
  }
  if (indexes.length === 0) throw new Error('画面比较区域为空。')
  return indexes
}

/**
 * Decide whether a recording has the split-left teaching layout by checking
 * the right-hand strip across several stable states. The synthetic full-frame
 * test pattern has a bright/colorful right strip, whereas the real classroom
 * companion column is consistently dark.
 */
export function detectLectureLayout(frameSet, runs) {
  const { frames, width, height } = frameSet
  const samples = runs.length ? runs.map((run) => frames[run.timeSeconds]).filter(Boolean) : frames.filter((_, i) => i % Math.max(1, Math.floor(frames.length / 12)) === 0)
  if (!samples.length) return 'full'
  const means = samples.map((frame) => {
    let sum = 0
    let count = 0
    for (let y = 0; y < height; y += 1) {
      for (let x = Math.floor(width * 0.79); x < width; x += 1) {
        sum += frame[y * width + x]
        count += 1
      }
    }
    return count ? sum / count : 255
  })
  means.sort((a, b) => a - b)
  const median = means[Math.floor(means.length / 2)]
  return median < 78 ? 'split' : 'full'
}

export function buildComparisonMask(width, height, regions = DEFAULT_IGNORE_REGIONS) {
  const indexes = []
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const nx = (x + 0.5) / width
      const ny = (y + 0.5) / height
      const ignored = regions.some((r) => nx >= r.x0 && nx <= r.x1 && ny >= r.y0 && ny <= r.y1)
      if (!ignored) indexes.push(y * width + x)
    }
  }
  if (indexes.length === 0) throw new Error('画面比较区域为空。')
  return indexes
}

export function compareFrames(left, right, indexes, pixelDelta = DETECTOR_DEFAULTS.pixelDelta) {
  let sum = 0
  let large = 0
  for (let i = 0; i < indexes.length; i += 1) {
    const p = indexes[i]
    const delta = Math.abs(left[p] - right[p])
    sum += delta
    if (delta > pixelDelta) large += 1
  }
  return { mad: sum / indexes.length, largeFraction: large / indexes.length }
}

function sameState(metric, options) {
  return (
    metric.mad <= options.maxQuietMad ||
    (metric.largeFraction <= options.maxSparseFraction && metric.mad <= options.maxSparseMad)
  )
}

/**
 * Find runs of settled frames. A PPT that is progressively built with bullets
 * may produce several runs; those runs are kept so no revealed content is lost.
 * Vision deduplication and the user's preview selection handle repeated stages.
 */
export function detectSlideCandidates(frameSet, overrides = {}) {
  const options = { ...DETECTOR_DEFAULTS, ...overrides }
  const { frames, width, height } = frameSet
  if (!Array.isArray(frames) || frames.length === 0) throw new Error('没有可比较的视频画面。')
  const indexes = buildComparisonMask(width, height, options.ignoreRegions ?? DEFAULT_IGNORE_REGIONS)
  const runs = []
  let current = null
  const pushCurrent = () => {
    if (!current) return
    if (current.last - current.first + 1 >= options.minStableFrames) runs.push(current)
  }
  for (let i = 0; i < frames.length; i += 1) {
    if (!current) {
      current = { first: i, last: i, reference: frames[i], lastMetric: { mad: 0, largeFraction: 0 } }
      continue
    }
    const metric = compareFrames(current.reference, frames[i], indexes, options.pixelDelta)
    if (sameState(metric, options)) {
      current.last = i
      current.lastMetric = metric
    } else {
      pushCurrent()
      current = { first: i, last: i, reference: frames[i], lastMetric: { mad: 0, largeFraction: 0 } }
    }
  }
  pushCurrent()
  return runs.map((run) => ({
    firstSeenSeconds: run.first,
    timeSeconds: run.last,
    stableSamples: run.last - run.first + 1,
  }))
}

/**
 * Remove a transition frame that happens to be followed by another transition
 * with almost exactly the same signature? No: real consecutive identical
 * slides can exist. Instead this helper only merges adjacent runs whose chosen
 * signatures are nearly identical, which can happen around a single corrupt or
 * duplicate sample. It is intentionally conservative.
 */
export function mergeIdenticalAdjacentRuns(runs, frameSet, overrides = {}) {
  const options = { ...DETECTOR_DEFAULTS, ...overrides }
  const indexes = buildComparisonMask(frameSet.width, frameSet.height, options.ignoreRegions ?? DEFAULT_IGNORE_REGIONS)
  const merged = []
  for (const run of runs) {
    const previous = merged[merged.length - 1]
    if (previous) {
      const metric = compareFrames(
        frameSet.frames[previous.timeSeconds],
        frameSet.frames[run.timeSeconds],
        indexes,
        options.pixelDelta,
      )
      if (sameState(metric, options)) {
        previous.timeSeconds = run.timeSeconds
        previous.stableSamples += run.stableSamples
        continue
      }
    }
    merged.push({ ...run })
  }
  return merged
}

/** Low-resolution tone statistics used only for local content triage. */
export function frameTone(signature, indexes) {
  let sum = 0
  let sumSquares = 0
  let bright = 0
  let dark = 0
  for (let i = 0; i < indexes.length; i += 1) {
    const value = signature[indexes[i]]
    sum += value
    sumSquares += value * value
    if (value >= 190) bright += 1
    else if (value <= 55) dark += 1
  }
  const mean = sum / indexes.length
  return {
    mean,
    std: Math.sqrt(Math.max(0, sumSquares / indexes.length - mean * mean)),
    brightFraction: bright / indexes.length,
    darkFraction: dark / indexes.length,
  }
}

export const PROGRESSIVE_ADDITION_DEFAULTS = {
  backgroundDelta: 24,
  changeDelta: 24,
  maxOldForegroundChangedFraction: 0.045,
  minAddedPixelsFraction: 0.00035,
  minAddedBackgroundPixels: 7,
}

/**
 * Return true only when `next` looks like a superset of `previous`: what was
 * already drawn on the slide stays in place, while new foreground appears on
 * areas that were previously background. A slide transition normally changes
 * or removes old foreground and therefore fails this test.
 */
export function isProgressiveAddition(previous, next, indexes, options = {}) {
  const o = { ...PROGRESSIVE_ADDITION_DEFAULTS, ...options }
  if (previous.length !== next.length) return { progressive: false, reason: 'size-mismatch' }
  const histogram = new Uint32Array(256)
  for (let i = 0; i < indexes.length; i += 1) histogram[previous[indexes[i]]] += 1
  let background = 0
  let best = 0
  for (let value = 0; value < 256; value += 1) {
    if (histogram[value] > best) {
      best = histogram[value]
      background = value
    }
  }
  let foreground = 0
  let oldForegroundChanged = 0
  let newOnBackground = 0
  let totalChanged = 0
  for (let i = 0; i < indexes.length; i += 1) {
    const p = indexes[i]
    const a = previous[p]
    const b = next[p]
    const delta = Math.abs(a - b)
    if (delta > o.changeDelta) totalChanged += 1
    if (Math.abs(a - background) > o.backgroundDelta) {
      foreground += 1
      if (delta > o.changeDelta) oldForegroundChanged += 1
    } else if (delta > o.changeDelta) {
      newOnBackground += 1
    }
  }
  const oldChangedFraction = foreground > 0 ? oldForegroundChanged / foreground : 0
  const addedFraction = newOnBackground / indexes.length
  const progressive =
    totalChanged / indexes.length >= o.minAddedPixelsFraction &&
    newOnBackground >= o.minAddedBackgroundPixels &&
    (foreground < 20 || oldChangedFraction <= o.maxOldForegroundChangedFraction)
  return { progressive, background, foreground, oldForegroundChanged, oldChangedFraction, newOnBackground, addedFraction }
}

/**
 * Collapse a chain such as bullet 1 -> bullets 1+2 -> bullets 1+2+3 into the
 * final complete state. The earliest appearance time is retained for traceability.
 */
export function collapseProgressiveAdditions(runs, frameSet, options = {}) {
  const { layout = 'full' } = options
  const indexes = buildAnalysisMask(frameSet.width, frameSet.height, { layout, ...options })
  const kept = []
  for (const run of runs) {
    const next = { ...run }
    const previous = kept[kept.length - 1]
    if (previous) {
      const metric = isProgressiveAddition(
        frameSet.frames[previous.timeSeconds],
        frameSet.frames[next.timeSeconds],
        indexes,
        options.additionOptions,
      )
      if (metric.progressive) {
        previous.timeSeconds = next.timeSeconds
        previous.stableSamples = next.stableSamples
        previous.supersededCount = (previous.supersededCount ?? 0) + 1 + (next.supersededCount ?? 0)
        continue
      }
    }
    kept.push(next)
  }
  return kept
}
