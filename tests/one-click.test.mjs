import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { NotesEngine, defaultSlideSelection } from '../lib/engine.js'
import { resolveFfmpeg } from '../lib/ffmpeg.js'

const testsDir = dirname(fileURLToPath(import.meta.url))

function runProcess(binary, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk) => {
      stderr = (stderr + chunk).slice(-4000)
    })
    child.once('error', reject)
    child.once('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(stderr.trim() || `FFmpeg exited with code ${code}`))
    })
  })
}

async function waitFor(predicate, job, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (predicate()) return
    if (job.status === 'failed') throw new Error(job.error?.message || 'Job failed before the assertion could run.')
    await delay(20)
  }
  throw new Error(`Timed out waiting for extraction (status=${job.status}, phase=${job.phase}).`)
}

test('default slide selection bypasses low-information triage only in one-click mode', () => {
  const slides = [
    { id: 'slide-001', suggested: true },
    { id: 'slide-002', suggested: false },
    { id: 'slide-003', suggested: false },
  ]
  assert.deepEqual(defaultSlideSelection(slides, true), ['slide-001', 'slide-002', 'slide-003'])
  assert.deepEqual(defaultSlideSelection(slides), ['slide-001'])
  assert.deepEqual(defaultSlideSelection(slides, false), ['slide-001'])
})

test('one-click keeps flagged low-information slides while manual confirmation still deselects them', { timeout: 60000 }, async () => {
  const ffmpeg = resolveFfmpeg()
  assert.ok(ffmpeg, 'The bundled FFmpeg is required for the extraction regression test.')
  const base = await mkdtemp(join(testsDir, '.one-click-test-'))
  const root = join(base, 'runtime')
  const pluginDir = join(base, 'plugin')
  await mkdir(root, { recursive: true })
  await mkdir(pluginDir, { recursive: true })
  const videoPath = join(base, 'lecture-with-dark-slide.mp4')
  const ctx = {
    get(name) {
      if (name === 'workspaceRegistry') return { list: () => [{ id: 'test-workspace', title: 'Test workspace', path: root }] }
    },
  }
  const engine = new NotesEngine(ctx, {
    rootDir: root,
    pluginDir,
    ffmpeg,
    notifier: { notify: async () => {}, dispose: async () => {} },
  })
  try {
    // Keep the existing bright slides and append four seconds of a stable dark slide.
    await runProcess(ffmpeg, [
      '-hide_banner', '-nostdin', '-loglevel', 'error', '-y',
      '-i', join(testsDir, 'fixtures', 'fixture-lecture.mp4'),
      '-f', 'lavfi', '-i', 'color=c=black:s=1280x720:r=1:d=4',
      '-filter_complex', '[0:v]trim=duration=6,setpts=PTS-STARTPTS[v0];[1:v]setpts=PTS-STARTPTS[v1];[v0][v1]concat=n=2:v=1:a=0[v]',
      '-map', '[v]', '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'ultrafast', '-crf', '30', videoPath,
    ])

    await engine.ready
    const generated = []
    engine.generate = async (jobId, input) => {
      generated.push({ jobId, input })
      return { ok: true }
    }

    const autoDetail = await engine.createJob({ videoPath, auto: true, courseProfileId: 'profile-military-theory' })
    const autoJob = engine.jobs.get(autoDetail.id)
    await waitFor(() => generated.length > 0, autoJob)
    const autoLowSlides = autoJob.slides.filter((slide) => slide.flags.includes('low-information'))
    assert.ok(autoLowSlides.length > 0, 'The dark slide should be flagged as low-information.')
    assert.ok(autoLowSlides.every((slide) => slide.suggested === false))
    assert.equal(autoJob.detection.lowInformation, autoLowSlides.length)
    assert.deepEqual(autoJob.selection, autoJob.slides.map((slide) => slide.id))
    assert.deepEqual(generated[0].input.slideIds, autoJob.selection)
    assert.equal(generated[0].input.auto, true)

    const manualDetail = await engine.createJob({ videoPath })
    const manualJob = engine.jobs.get(manualDetail.id)
    await waitFor(() => manualJob.status === 'awaiting_confirmation', manualJob)
    const manualLowSlides = manualJob.slides.filter((slide) => slide.flags.includes('low-information'))
    assert.ok(manualLowSlides.length > 0)
    assert.equal(manualJob.detection.lowInformation, manualLowSlides.length)
    const lowIds = new Set(manualLowSlides.map((slide) => slide.id))
    assert.ok(manualJob.selection.length > 0)
    assert.ok(manualJob.selection.every((id) => !lowIds.has(id)))
    assert.deepEqual(manualJob.selection, manualJob.slides.filter((slide) => slide.suggested).map((slide) => slide.id))
  } finally {
    engine.dispose()
    await rm(base, { recursive: true, force: true })
  }
})
