import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { synthesizeOutline } from '../lib/ai.js'
import { NotesEngine } from '../lib/engine.js'
import { normalizeOcrText, summarizeOcr, chooseReviewMode } from '../lib/ocr.js'
import { MARKER_GRID_HEIGHT, MARKER_GRID_WIDTH, buildMarkerSet, evaluateClassroomView, prepareMarkerRuntime } from '../lib/markers.js'
import { buildAnalysisMask, collapseProgressiveAdditions, isProgressiveAddition } from '../lib/slides.js'

function fakeContext(workspaces) {
  const defaultSelection = { provider: 'qoder', model: 'vision-fast', reasoningEffort: 'low' }
  return {
    get(name) {
      if (name === 'workspaceRegistry') return { list: () => workspaces.map((item) => ({ ...item, sessionIds: [] })) }
      if (name === 'modelController') {
        return {
          catalog: async () => ({
            default: defaultSelection,
            failures: [],
            groups: [
              {
                id: 'qoder',
                name: 'Qoder',
                models: [
                  { id: 'vision-fast', name: 'Vision Fast', description: 'multimodal', reasoning: { efforts: [{ id: 'low', name: 'Low' }, { id: 'high', name: 'High' }], defaultEffort: 'low' } },
                  { id: 'text-fast', name: 'Text Fast', description: 'text only', inputModalities: ['text'] },
                ],
              },
            ],
          }),
        }
      }
      if (name === 'llm') {
        return {
          resolveModelInfo: async (_provider, model) => ({ id: model, inputModalities: model === 'text-fast' ? ['text'] : ['text', 'image'] }),
        }
      }
      if (name === 'agentDefaultModel') return { currentSelection: () => defaultSelection }
      return undefined
    },
  }
}

test('OCR normalization and hybrid routing keep readable text off the vision model', () => {
  assert.deepEqual(normalizeOcrText('排 水 量 12600 吨 ， 舰 宽 20 多 米\nHello world'), ['排水量12600吨，舰宽20多米', 'Hello world'])
  const clear = summarizeOcr({ blocks: [{ paragraphs: [{ lines: [
    { text: '中 国 武 装 力 量', confidence: 92, bbox: { x0: 10, y0: 10, x1: 500, y1: 50 } },
    { text: '主 要 担 负 中 远 程 精 确 打 击 任 务', confidence: 88, bbox: { x0: 10, y0: 80, x1: 600, y1: 120 } },
  ] }] }] })
  assert.equal(chooseReviewMode(clear, { policy: 'auto' }).mode, 'text')
  assert.equal(chooseReviewMode(clear, { policy: 'text' }).mode, 'text')
  assert.equal(chooseReviewMode(clear, { policy: 'all' }).mode, 'visual')
  const sparse = summarizeOcr({ blocks: [{ paragraphs: [{ lines: [
    { text: 'S = πr²', confidence: 48, bbox: { x0: 100, y0: 200, x1: 400, y1: 260 } },
  ] }] }] })
  assert.equal(chooseReviewMode(sparse, { policy: 'auto' }).mode, 'visual')
  const garbage = summarizeOcr({ blocks: [{ paragraphs: [{ lines: [
    { text: 'S S N N R R 人 人 了 了', confidence: 3, bbox: { x0: 0, y0: 0, x1: 500, y1: 50 } },
    { text: '课 堂 教 学 视 频 受 知 识 产 权 保 护', confidence: 90, bbox: { x0: 0, y0: 900, x1: 800, y1: 950 } },
  ] }] }] })
  assert.ok(!garbage.lines.some((line) => line.text.includes('知识产权')))
  assert.equal(chooseReviewMode(garbage, { policy: 'auto' }).mode, 'visual')
})

test('raw OCR output is handed directly to the final text-model synthesis call', async () => {
  let captured = null
  const ctx = {
    get(name) {
      if (name !== 'llm') return undefined
      return {
        stream(request) {
          captured = request
          return (async function* () {
            yield { type: 'text-delta', index: 0, text: '## 考前速览\n- 要点一\n\n## 核心要点\n- 清理后的要点（课件 1 · 00:00:05）' }
            yield { type: 'finish', reason: { kind: 'stop' } }
          })()
        },
      }
    },
  }
  const slide = { id: 'slide-001', index: 1, timeSeconds: 5, ocr: { rawText: '原 始 O C R 输 出：思 考 题 与 重 复 句', stats: { confidence: 42 } } }
  const result = await synthesizeOutline(ctx, {
    provider: 'qoder',
    model: 'text-fast',
    course: '军事理论',
    lecture: '第一讲',
    slides: [slide],
    ocrFrames: [slide],
    visualReviews: {},
    courseInstructions: '只在实际出现时保留思考题。',
    profileName: '军事理论',
    signal: new AbortController().signal,
  })
  assert.match(result.markdown, /^## 考前速览/)
  assert.equal(captured.provider, 'qoder')
  assert.equal(captured.model, 'text-fast')
  assert.equal(captured.messages.length, 1)
  // Text mode is text-only: no image blocks or intermediate dedupe call.
  assert.equal(captured.messages[0].content.length, 1)
  assert.equal(captured.messages[0].content[0].type, 'text')
  const payload = captured.messages[0].content[0].text
  assert.match(payload, /OCR 原始输出（直接交给文字模型统一清理、去重、汇总）/)
  assert.match(payload, /原 始 O C R 输 出：思 考 题 与 重 复 句/)
  assert.match(payload, /OCR置信度/)
  assert.match(payload, /42/)
  assert.match(captured.system, /OCR 原始输出可能带错别字/)
  assert.match(captured.system, /统一完成去重/)
  assert.match(captured.system, /【本课程方案的重点注入】/)
  assert.match(captured.system, /只在实际出现时保留思考题/)
})

test('progressive animation collapse keeps the complete frame and not a replacement slide', () => {
  const width = 160
  const height = 90
  const indexes = buildAnalysisMask(width, height, { layout: 'full' })
  const background = (value = 230) => Buffer.alloc(width * height, value)
  const paint = (frame, x0, y0, x1, y1, value) => {
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) frame[y * width + x] = value
  }
  const a = background()
  paint(a, 8, 8, 95, 20, 25) // title
  const b = Buffer.from(a)
  paint(b, 10, 40, 115, 53, 30) // bullet 2 added on former background
  const c = Buffer.from(b)
  paint(c, 10, 62, 130, 76, 30) // bullet 3 added, earlier content retained
  const replacement = background()
  paint(replacement, 8, 8, 95, 20, 25) // same header
  paint(replacement, 10, 40, 110, 70, 15) // replaces old body instead of adding
  assert.equal(isProgressiveAddition(a, b, indexes).progressive, true)
  assert.equal(isProgressiveAddition(b, c, indexes).progressive, true)
  assert.equal(isProgressiveAddition(c, replacement, indexes).progressive, false)
  const set = { width, height, frames: [a, b, c, replacement] }
  const runs = [{ firstSeenSeconds: 0, timeSeconds: 0, stableSamples: 2 }, { firstSeenSeconds: 8, timeSeconds: 1, stableSamples: 2 }, { firstSeenSeconds: 12, timeSeconds: 2, stableSamples: 2 }, { firstSeenSeconds: 24, timeSeconds: 3, stableSamples: 2 }]
  const collapsed = collapseProgressiveAdditions(runs, set, { layout: 'full' })
  assert.equal(collapsed.length, 2)
  assert.equal(collapsed[0].timeSeconds, 2)
  assert.equal(collapsed[0].firstSeenSeconds, 0)
  assert.equal(collapsed[0].supersededCount, 2)
  assert.equal(collapsed[1].timeSeconds, 3)
})

test('course-calibrated landmarks identify classroom views but not slide views', () => {
  const width = MARKER_GRID_WIDTH
  const height = MARKER_GRID_HEIGHT
  const classroom = Buffer.alloc(width * height, 128)
  const texture = (frame, rect, seed) => {
    for (let y = rect.y; y < rect.y + rect.h; y += 1) {
      for (let x = rect.x; x < rect.x + rect.w; x += 1) {
        frame[y * width + x] = Math.max(0, Math.min(255, Math.round(128 + 70 * Math.sin(x * 0.73 + y * 1.37 + seed) + 38 * Math.cos(x * 1.91 - y * 0.53 + seed * 0.4))))
      }
    }
  }
  const markers = [
    { id: 'clock', name: '电子时钟', rect: { x: 41, y: 0, w: 32, h: 15 }, threshold: 0.7 },
    { id: 'projector', name: '投影仪', rect: { x: 110, y: 0, w: 50, h: 27 }, threshold: 0.66 },
    { id: 'podium', name: '讲台', rect: { x: 0, y: 70, w: 40, h: 20 }, threshold: 0.64 },
  ]
  for (const marker of markers) texture(classroom, marker.rect, marker.id.length)
  const runtime = prepareMarkerRuntime(buildMarkerSet({ profileId: 'course-a', gray: classroom, markers }))
  assert.equal(runtime.markers.length, 3)
  assert.equal(runtime.rule.minMatches, 2)
  const hit = evaluateClassroomView(classroom, runtime)
  assert.equal(hit.classroom, true)
  assert.equal(hit.matchCount, 3)
  const slide = Buffer.alloc(width * height, 236)
  for (let y = 20; y < 80; y += 1) for (let x = 10; x < 140; x += 1) slide[y * width + x] = 210 - ((x * 3 + y) % 35)
  const miss = evaluateClassroomView(slide, runtime)
  assert.equal(miss.classroom, false)
  // Another course without its own template receives no marker filter.
  const noSet = evaluateClassroomView(classroom, null)
  assert.equal(noSet.classroom, false)
  assert.equal(noSet.reason, 'no-markers')
})

test('configuration, course profiles, model slots, and runtime/output workspaces persist independently', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-v2-'))
  const rootA = join(base, 'workspace-a')
  const rootB = join(base, 'workspace-b')
  const pluginDir = join(base, 'plugin-source')
  await mkdir(rootA, { recursive: true })
  await mkdir(rootB, { recursive: true })
  const workspaces = [{ id: 'wa', title: '工作区甲', path: rootA }, { id: 'wb', title: '工作区乙', path: rootB }]
  const ctx = fakeContext(workspaces)
  const engine = new NotesEngine(ctx, { rootDir: rootA, pluginDir, ffmpeg: null })
  try {
    await engine.ready
    const initial = await engine.state()
    assert.equal(initial.settings.runtimeWorkspace, rootA)
    assert.deepEqual(initial.profiles.map((profile) => profile.course), ['军事理论', '形势与政策'])
    const seededMilitary = initial.profiles.find((profile) => profile.id === 'profile-military-theory')
    assert.equal(seededMilitary.autoGenerate, true)
    assert.equal(seededMilitary.hasMarkers, true)
    assert.equal(seededMilitary.oneClickReady, true)
    assert.equal(seededMilitary.markerSummary.markers.length, 3)
    const seededPolicy = initial.profiles.find((profile) => profile.id === 'profile-situation-policy')
    assert.equal(seededPolicy.autoGenerate, false)
    assert.equal(seededPolicy.hasMarkers, false)
    assert.equal(initial.settings.lastCourseId, 'profile-military-theory')
    assert.equal(initial.settings.defaultVideoFolder, join(homedir(), 'Downloads'))
    assert.equal(initial.settings.suggestedVideoFolder, join(homedir(), 'Downloads'))
    // Editing a calibrated profile keeps its own marker set and one-click switch.
    const editedMilitary = await engine.saveProfile({ ...seededMilitary, instructions: `${seededMilitary.instructions}\n自定义重点：保留时间线。` })
    assert.equal(editedMilitary.profile.markerSetId, 'profile-military-theory')
    assert.equal(editedMilitary.profile.autoGenerate, true)
    assert.equal(editedMilitary.profile.oneClickReady, true)
    assert.equal(await engine.loadMarkerRuntime('profile-situation-policy'), null)
    assert.match(engine.findProfile('军事理论').instructions, /思考题/)
    assert.match(engine.findProfile('军事理论').instructions, /如果没有，绝不设置/)
    assert.equal(engine.findProfile('形式与政策').course, '形势与政策')
    assert.equal(engine.findProfile('不存在'), null)
    assert.equal(initial.models.text.source, 'dsh')
    assert.equal(initial.models.text.model, 'vision-fast')
    assert.equal(initial.models.text.reasoningEffort, 'low')
    assert.equal(initial.modelCatalog.groups[0].models[0].reasoning.efforts.length, 2)
    // Explicit slots are stored in the plugin directory, not in the runtime workspace.
    let state = await engine.updateSettings({ models: { text: { provider: 'qoder', model: 'text-fast' }, vision: { provider: 'qoder', model: 'vision-fast', reasoningEffort: 'high' } } })
    assert.equal(state.models.text.model, 'text-fast')
    assert.equal(state.models.text.source, 'plugin')
    assert.equal(state.models.vision.reasoningEffort, 'high')
    await assert.rejects(() => engine.updateSettings({ models: { vision: { provider: 'qoder', model: 'text-fast' } } }), /不支持图片/)
    // Default MP4 folder is independent of workspaces and validates that the directory exists.
    state = await engine.updateSettings({ defaultVideoFolder: rootB })
    assert.equal(state.settings.defaultVideoFolder, rootB)
    await assert.rejects(() => engine.updateSettings({ defaultVideoFolder: join(base, 'missing-folder') }), /找不到 MP4 文件夹/)
    state = await engine.updateSettings({ defaultVideoFolder: `"${join(homedir(), 'Downloads')}"` })
    assert.equal(state.settings.defaultVideoFolder, join(homedir(), 'Downloads'))
    // Output workspace/folder are independent from runtime data location.
    state = await engine.updateSettings({ defaultOutputWorkspace: rootB, outputDir: '我的笔记' })
    assert.equal(state.settings.defaultOutputWorkspace, rootB)
    assert.equal(state.settings.defaultOutputDirectory, join(rootB, '我的笔记'))
    let unmatched = engine.outputTarget({ course: '大学英语' }, null)
    assert.deepEqual(unmatched, { workspacePath: rootB, folder: '我的笔记/大学英语' })
    // Course profile CRUD and matching by alias.
    const saved = await engine.saveProfile({ course: '高等数学', aliases: ['高数'], workspacePath: rootB, folder: '课程/高数', visionPolicy: 'all', instructions: '重视定义、定理条件、公式推导与适用前提。' })
    assert.equal(saved.profile.course, '高等数学')
    assert.equal(saved.state.profiles.length, 3)
    assert.equal(engine.findProfile('高数').id, saved.profile.id)
    assert.deepEqual(engine.outputTarget({ course: '高等数学' }, engine.findProfile('高数')), { workspacePath: rootB, folder: '课程/高数' })
    const edited = await engine.saveProfile({ ...saved.profile, aliases: ['高数', '高等数学A'], folder: '课程/高等数学', visionPolicy: 'text', instructions: '重视公式的适用条件。' })
    assert.equal(edited.state.profiles.length, 3)
    assert.equal(engine.findProfile('高等数学A').folder, '课程/高等数学')
    assert.equal(engine.findProfile('高数').visionPolicy, 'text')
    assert.equal(engine.findProfile('高数').builtin, false)
    await assert.rejects(() => engine.saveProfile({ course: '高数', workspacePath: rootA, folder: 'x' }), /重复/)
    await assert.rejects(() => engine.saveProfile({ course: '化学', workspacePath: rootB, folder: '../escape' }), /不能使用/)
    const configOnDisk = JSON.parse(await readFile(join(pluginDir, 'data', 'config.json'), 'utf8'))
    assert.equal(configOnDisk.runtimeWorkspace, rootA)
    assert.equal(configOnDisk.defaultOutputWorkspace, rootB)
    assert.equal(configOnDisk.profiles.length, 3)
    assert.equal(configOnDisk.models.vision.reasoningEffort, 'high')
    // Switching runtime bound workspace moves only runtime state, keeping config in the plugin directory.
    state = await engine.updateSettings({ runtimeWorkspace: rootB })
    assert.equal(state.settings.runtimeWorkspace, rootB)
    assert.equal(engine.jobsDir, join(rootB, '.course-replay-notes', 'jobs'))
    assert.equal(JSON.parse(await readFile(join(pluginDir, 'data', 'config.json'), 'utf8')).runtimeWorkspace, rootB)
    const deleted = await engine.deleteProfile(saved.profile.id)
    assert.equal(deleted.state.profiles.length, 2)
  } finally {
    engine.dispose()
    await rm(base, { recursive: true, force: true })
  }
})

test('configured profiles and model choices survive a full engine restart', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-restart-'))
  const rootA = join(base, 'workspace-a')
  const rootB = join(base, 'workspace-b')
  const pluginDir = join(base, 'plugin-source')
  await mkdir(rootA, { recursive: true })
  await mkdir(rootB, { recursive: true })
  const ctx = fakeContext([{ id: 'wa', title: '工作区甲', path: rootA }, { id: 'wb', title: '工作区乙', path: rootB }])
  let engine = new NotesEngine(ctx, { rootDir: rootA, pluginDir, ffmpeg: null })
  try {
    await engine.ready
    await engine.updateSettings({ models: { text: { provider: 'qoder', model: 'text-fast' }, vision: { provider: 'qoder', model: 'vision-fast', reasoningEffort: 'high' } }, outputDir: '持久笔记' })
    await engine.saveProfile({ course: '大学物理', aliases: ['大物'], workspacePath: rootB, folder: '课程/大学物理', visionPolicy: 'all', instructions: '重视公式成立条件、单位与图像斜率。' })
    engine.dispose()
    // A fresh Host instance is what happens after DSH exits and starts again.
    engine = new NotesEngine(ctx, { rootDir: rootA, pluginDir, ffmpeg: null })
    await engine.ready
    const state = await engine.state()
    assert.equal(state.profiles.length, 3)
    const physics = state.profiles.find((profile) => profile.course === '大学物理')
    assert.equal(physics.workspacePath, rootB)
    assert.equal(physics.folder, '课程/大学物理')
    assert.equal(physics.visionPolicy, 'all')
    assert.match(physics.instructions, /公式成立条件/)
    assert.equal(state.settings.outputDir, '持久笔记')
    assert.equal(state.models.text.model, 'text-fast')
    assert.equal(state.models.text.source, 'plugin')
    assert.equal(state.models.vision.reasoningEffort, 'high')
    assert.equal(JSON.parse(await readFile(join(pluginDir, 'data', 'config.json'), 'utf8')).version, 5)
  } finally {
    engine.dispose()
    await rm(base, { recursive: true, force: true })
  }
})

test('cold-start fallback corruption is repaired and a damaged config recovers from last-good backup', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-recovery-'))
  const rootA = join(base, 'workspace-a')
  const rootB = join(base, 'workspace-b')
  const pluginDir = join(base, 'plugin-source')
  await mkdir(rootA, { recursive: true })
  await mkdir(rootB, { recursive: true })
  await mkdir(join(pluginDir, 'data'), { recursive: true })
  const ctx = fakeContext([{ id: 'wa', title: '工作区甲', path: rootA }, { id: 'wb', title: '工作区乙', path: rootB }])
  // Exact shape produced by the old cold-start bug.
  await writeFile(join(pluginDir, 'data', 'config.json'), JSON.stringify({
    version: 2,
    runtimeWorkspace: join(base, 'profile-fallback-not-a-workspace'),
    defaultOutputWorkspace: join(base, 'profile-fallback-not-a-workspace'),
    outputDir: '课程笔记',
    models: { text: { provider: 'qoder', model: 'fast' }, vision: null },
    profiles: [],
  }), 'utf8')
  let engine = new NotesEngine(ctx, { rootDir: rootA, pluginDir, ffmpeg: null })
  try {
    await engine.ready
    let state = await engine.state()
    assert.equal(state.settings.runtimeWorkspace, rootA)
    assert.equal(state.settings.defaultOutputWorkspace, rootA)
    assert.deepEqual(state.profiles.map((profile) => profile.course), ['军事理论', '形势与政策'])
    assert.equal(state.models.text.model, 'fast')
    const repaired = JSON.parse(await readFile(join(pluginDir, 'data', 'config.json'), 'utf8'))
    assert.equal(repaired.version, 5)
    assert.equal(repaired.runtimeWorkspace, rootA)
    const repairedBackup = JSON.parse(await readFile(join(pluginDir, 'data', 'config.backup.json'), 'utf8'))
    assert.equal(repairedBackup.version, 5)
    assert.deepEqual(repairedBackup.profiles.map((profile) => profile.course), ['军事理论', '形势与政策'])
    // Further saves keep a last-good backup; damage to the main file recovers it.
    await engine.saveProfile({ course: '线性代数', workspacePath: rootB, folder: '课程/线代', visionPolicy: 'text', instructions: '重视矩阵运算规则。' })
    await engine.updateSettings({ outputDir: '备份测试' })
    engine.dispose()
    await writeFile(join(pluginDir, 'data', 'config.json'), '{ damaged', 'utf8')
    engine = new NotesEngine(ctx, { rootDir: rootA, pluginDir, ffmpeg: null })
    await engine.ready
    state = await engine.state()
    assert.ok(state.profiles.some((profile) => profile.course === '线性代数'))
    assert.equal(state.settings.runtimeWorkspace, rootA)
    const healed = JSON.parse(await readFile(join(pluginDir, 'data', 'config.json'), 'utf8'))
    assert.equal(healed.version, 5)
    assert.ok(healed.profiles.some((profile) => profile.course === '线性代数'))
  } finally {
    engine.dispose()
    await rm(base, { recursive: true, force: true })
  }
})
