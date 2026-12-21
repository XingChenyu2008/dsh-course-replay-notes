import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { cleanMarkdownResponse, parseJsonLoose } from '../lib/ai.js'
import { NotesEngine } from '../lib/engine.js'
import { formatTimestamp, parseProbe } from '../lib/ffmpeg.js'
import { detectSlideCandidates, mergeIdenticalAdjacentRuns } from '../lib/slides.js'

test('probe parser reads duration and resolution', () => {
  const stderr = `
Input #0, mov,mp4,m4a,3gp,3g2,mj2, from 'lecture.mp4':
  Duration: 01:59:50.04, start: 0.000000, bitrate: 420 kb/s
    Stream #0:0(und): Video: h264 (High) (avc1 / 0x31637661), yuv420p, 1920x1080 [SAR 1:1 DAR 16:9], 410 kb/s, 25 fps, 25 tbr, 12800 tbn
`
  const result = parseProbe(stderr)
  assert.equal(result.durationSeconds, 7190.04)
  assert.equal(result.width, 1920)
  assert.equal(result.height, 1080)
  assert.equal(result.fps, 25)
  assert.equal(formatTimestamp(4310), '01:11:50')
  assert.throws(() => parseProbe('not a video'), /无法读取视频时长/)
})

function makeFrames(width = 160, height = 90) {
  const a = Buffer.alloc(width * height, 225)
  const a2 = Buffer.from(a)
  const b = Buffer.alloc(width * height, 225)
  const c = Buffer.alloc(width * height, 225)
  const paint = (buffer, x0, y0, x1, y1, value) => {
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) buffer[y * width + x] = value
  }
  paint(b, 8, 18, 90, 45, 35)
  paint(c, 8, 18, 90, 45, 35)
  paint(c, 8, 50, 110, 68, 80)
  // Vary only the ignored classroom inset in every frame.
  let tick = 0
  for (const frame of [a, a2, b, c]) {
    for (let y = 0; y < 24; y += 1) {
      for (let x = 116; x < 153; x += 1) frame[y * width + x] = (x * 7 + y * 11 + tick * 37) % 255
    }
    tick += 1
  }
  // Small pointer movement outside the inset must not create a slide.
  for (const [x, y] of [[30, 70], [31, 70], [30, 71], [31, 71], [32, 70], [30, 72]]) a2[y * width + x] = 20
  return { width, height, frames: [a, a2, b, Buffer.from(b), b, c, Buffer.from(c), a, Buffer.from(a)] }
}

test('slide detector ignores moving inset and pointer, splits real content changes', () => {
  const set = makeFrames()
  const runs = detectSlideCandidates(set)
  assert.deepEqual(
    runs.map(({ firstSeenSeconds, timeSeconds }) => [firstSeenSeconds, timeSeconds]),
    [[0, 1], [2, 4], [5, 6], [7, 8]],
  )
  assert.deepEqual(mergeIdenticalAdjacentRuns(runs, set), runs)
})

test('unstable flashes shorter than two samples are not emitted', () => {
  const set = makeFrames()
  // Only one sample of the second state before the first returns.
  const short = { ...set, frames: [set.frames[0], set.frames[0], set.frames[2], set.frames[0], set.frames[0]] }
  const runs = detectSlideCandidates(short)
  assert.deepEqual(runs.map((run) => [run.firstSeenSeconds, run.timeSeconds]), [[0, 1], [3, 4]])
})

test('strict JSON parsing tolerates fences and surrounding prose', () => {
  assert.deepEqual(parseJsonLoose('```json\n{"title":"标题","keyPoints":["甲"]}\n```'), { title: '标题', keyPoints: ['甲'] })
  assert.deepEqual(parseJsonLoose('结果如下： {"title":"标题"} 以上。'), { title: '标题' })
  assert.throws(() => parseJsonLoose('没有对象'))
})

test('Markdown cleanup removes wrapper fences and duplicated title metadata', () => {
  assert.equal(cleanMarkdownResponse('```markdown\n## 考前速览\n- 要点\n```'), '## 考前速览\n- 要点')
  assert.equal(cleanMarkdownResponse('---\ntitle: x\n---\n\n# 标题\n\n## 核心要点\n- 要点'), '## 核心要点\n- 要点')
  assert.equal(cleanMarkdownResponse('# 标题\r\n\r\n正文'), '正文')
})

test('output folder stays inside workspace and saved files are unique per lecture', async () => {
  const rootDir = await mkdtemp(join(tmpdir(), 'course-notes-test-'))
  const ctx = {}
  const engine = new NotesEngine(ctx, { rootDir, pluginDir: join(rootDir, 'plugin'), ffmpeg: null })
  try {
    await engine.ready
    await assert.rejects(() => engine.updateSettings({ outputDir: '../escape' }), /不能使用|必须位于/)
    await assert.rejects(() => engine.updateSettings({ outputDir: 'C:\\outside' }), /相对文件夹/)
    await assert.rejects(() => engine.updateSettings({ outputDir: '.course-replay-notes' }), /内部使用/)
    await assert.rejects(() => engine.updateSettings({ outputDir: 'CON' }), /不支持的字符/)
    const state = await engine.updateSettings({ outputDir: '复习资料/军事理论' })
    assert.equal(state.settings.outputDir, '复习资料/军事理论')
    assert.ok(state.settings.defaultOutputDirectory.startsWith(rootDir))
    const job = { id: 'test-a', outputPath: null, outputWorkspacePath: rootDir, outputDir: '复习资料/军事理论', course: '军事理论', lecture: '第7–8节', video: { name: 'lecture.mp4' } }
    const first = await engine.writeOutput(job, '第一版')
    job.outputPath = first
    assert.equal(first, join(rootDir, '复习资料', '军事理论', '军事理论 第7–8节-复习提纲.md'))
    assert.equal(await readFile(first, 'utf8'), '第一版')
    const second = await engine.writeOutput({ ...job, id: 'test-b', outputPath: null, video: { name: 'other.mp4' } }, '另一任务')
    assert.notEqual(second, first)
    assert.match(second, / \(2\)-复习提纲\.md$/)
    assert.equal(await engine.writeOutput(job, '第二版'), first)
    assert.equal(await readFile(first, 'utf8'), '第二版')
    job.lecture = '第9节'
    const renamed = await engine.writeOutput(job, '改名后的内容')
    assert.notEqual(renamed, first)
    assert.match(renamed, /第9节-复习提纲\.md$/)
    assert.equal(await readFile(first, 'utf8'), '第二版')
    await mkdir(join(rootDir, '.course-replay-notes'), { recursive: true })
  } finally {
    engine.dispose()
    await rm(rootDir, { recursive: true, force: true })
  }
})

test('review selections and titles persist as a draft only while awaiting confirmation', async () => {
  const rootDir = await mkdtemp(join(tmpdir(), 'course-notes-draft-'))
  const engine = new NotesEngine({}, { rootDir, pluginDir: join(rootDir, 'plugin'), ffmpeg: null })
  try {
    await engine.ready
    const job = {
      id: 'draft-job',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'awaiting_confirmation',
      stage: 'confirm',
      phase: 'awaiting_confirmation',
      label: '画面已提取，等待确认',
      progress: null,
      video: { name: 'lecture.mp4', path: 'lecture.mp4', durationSeconds: 20 },
      slides: [{ id: 'slide-001', index: 1 }, { id: 'slide-002', index: 2 }],
      selection: ['slide-001', 'slide-002'],
      defaultCourse: '',
      defaultLecture: 'lecture',
      course: '',
      lecture: 'lecture',
      draftSaved: false,
    }
    await mkdir(join(rootDir, '.course-replay-notes', 'jobs', 'draft-job'), { recursive: true })
    engine.jobs.set(job.id, job)
    await engine.persist(job)
    await engine.updateDraft('draft-job', { slideIds: ['slide-002'], course: ' 军事理论 ', lecture: ' 第一讲 ' })
    assert.deepEqual(job.selection, ['slide-002'])
    assert.equal(job.course, '军事理论')
    assert.equal(job.lecture, '第一讲')
    assert.equal(job.draftSaved, true)
    const reread = JSON.parse(await readFile(join(rootDir, '.course-replay-notes', 'jobs', 'draft-job', 'job.json'), 'utf8'))
    assert.deepEqual(reread.selection, ['slide-002'])
    assert.equal(reread.course, '军事理论')
    // An explicitly cleared selection must stay empty instead of being reset to "all".
    await engine.updateDraft('draft-job', { slideIds: [], lecture: '' })
    assert.deepEqual(job.selection, [])
    assert.equal(job.lecture, '')
    await assert.rejects(() => engine.updateDraft('draft-job', { slideIds: ['not-a-slide'] }), /不属于这次任务/)
    job.status = 'generating'
    await assert.rejects(() => engine.updateDraft('draft-job', { slideIds: ['slide-001'] }), /不在画面确认阶段/)
  } finally {
    engine.dispose()
    await rm(rootDir, { recursive: true, force: true })
  }
})
