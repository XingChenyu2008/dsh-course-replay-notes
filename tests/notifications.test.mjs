import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { NotesEngine } from '../lib/engine.js'
import {
  DEFAULT_NOTIFY_SETTINGS,
  NOTIFY_EVENTS,
  TaskbarNotifier,
  deployTaskbarHelper,
  normalizeNotifySettings,
  readNotifySettings,
  taskbarDotSettingsPath,
  taskbarHelperBinDir,
} from '../lib/notifier.js'

class FakeChild extends EventEmitter {
  constructor(file, args, options) {
    super()
    this.file = file
    this.args = args
    this.options = options
    this.stdin = new EventEmitter()
    this.stdin.ended = false
    this.stdin.end = () => {
      if (this.stdin.ended) return
      this.stdin.ended = true
      queueMicrotask(() => this.emit('close', 0, null))
    }
    this.unrefCalled = false
  }

  unref() {
    this.unrefCalled = true
  }
}

function fakeSpawn(calls) {
  return (file, args, options) => {
    const child = new FakeChild(file, args, options)
    calls.push(child)
    return child
  }
}

test('taskbar notification settings mirror dsh-taskbar-dot and tolerate missing or malformed files', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-notify-settings-'))
  try {
    const settingsPath = join(base, 'settings.json')
    assert.equal(taskbarDotSettingsPath({ LOCALAPPDATA: 'C:\\Local' }), join('C:\\Local', 'DSH', 'taskbar-dot', 'settings.json'))
    assert.equal(taskbarDotSettingsPath({}), null)
    assert.deepEqual(readNotifySettings(join(base, 'missing.json')), DEFAULT_NOTIFY_SETTINGS)
    await writeFile(settingsPath, '{ broken', 'utf8')
    assert.deepEqual(readNotifySettings(settingsPath), DEFAULT_NOTIFY_SETTINGS)
    await writeFile(settingsPath, JSON.stringify({ enabled: false, size: 5, sound: 'pop', windowTitle: '  My DSH  ' }), 'utf8')
    assert.deepEqual(readNotifySettings(settingsPath), { enabled: false, size: 5, sound: 'pop', windowTitle: 'My DSH' })
    assert.deepEqual(normalizeNotifySettings({ size: 99, sound: 'unknown', enabled: 'yes' }), {
      enabled: true,
      size: 5,
      sound: 'chime',
      windowTitle: 'DeepSeek Harness',
    })
    assert.equal(normalizeNotifySettings({ size: 0 }).size, 1)
    assert.equal(normalizeNotifySettings({ size: '4' }).size, 4)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('taskbar helper is hash-deployed to LocalAppData before spawning', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-notify-deploy-'))
  try {
    const env = { LOCALAPPDATA: base }
    const source = join(base, 'source-helper.exe')
    const firstBytes = Buffer.from('helper-binary')
    await writeFile(source, firstBytes)
    assert.equal(taskbarHelperBinDir(env), join(base, 'DSH', 'course-replay-notes', 'bin'))
    assert.equal(taskbarHelperBinDir({}), null)

    const digest = createHash('sha256').update(firstBytes).digest('hex')
    const expected = join(base, 'DSH', 'course-replay-notes', 'bin', `TaskbarDot-${digest}.exe`)
    assert.equal(deployTaskbarHelper({ sourcePath: source, env }), expected)
    assert.equal(deployTaskbarHelper({ sourcePath: source, env }), expected)
    assert.deepEqual(await readFile(expected), firstBytes)

    await writeFile(source, 'updated-helper')
    const updated = deployTaskbarHelper({ sourcePath: source, env })
    assert.notEqual(updated, expected)
    assert.equal(await readFile(updated, 'utf8'), 'updated-helper')

    const calls = []
    const notifier = new TaskbarNotifier({
      platform: 'win32',
      env,
      helperSourcePath: source,
      settingsPath: join(base, 'missing-settings.json'),
      spawn: fakeSpawn(calls),
      log: () => {},
    })
    await notifier.notify(NOTIFY_EVENTS.CONFIRMATION)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].file, updated)
    assert.equal(notifier.helperPath, updated)
    await notifier.dispose()
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('taskbar notifier uses shared shape/tone settings, replaces the old dot, and respects disabled', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-notify-'))
  try {
    const settingsPath = join(base, 'settings.json')
    await writeFile(settingsPath, JSON.stringify({ size: 4, sound: 'pop' }), 'utf8')
    const calls = []
    const notifier = new TaskbarNotifier({
      platform: 'win32',
      helperPath: 'TaskbarDot.exe',
      helperExists: () => true,
      settingsPath,
      spawn: fakeSpawn(calls),
      ownerPath: 'DeepSeek Harness.exe',
      preferredPid: 4321,
      log: () => {},
    })
    await notifier.notify(NOTIFY_EVENTS.CONFIRMATION)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].file, 'TaskbarDot.exe')
    assert.deepEqual(calls[0].args, [
      'managed',
      'title=DeepSeek Harness',
      'size=4',
      'sound=pop',
      'owner=DeepSeek Harness.exe',
      'preferredpid=4321',
    ])
    assert.deepEqual(calls[0].options, { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] })
    assert.equal(calls[0].unrefCalled, true)

    await writeFile(settingsPath, JSON.stringify({ size: 1, sound: 'off', windowTitle: 'Course DSH' }), 'utf8')
    await notifier.notify(NOTIFY_EVENTS.OUTLINE)
    assert.equal(calls.length, 2)
    assert.equal(calls[0].stdin.ended, true)
    assert.deepEqual(calls[1].args.slice(1, 4), ['title=Course DSH', 'size=1', 'sound=off'])

    await writeFile(settingsPath, JSON.stringify({ enabled: false }), 'utf8')
    await notifier.notify(NOTIFY_EVENTS.OUTLINE)
    assert.equal(calls.length, 2)
    assert.equal(calls[1].stdin.ended, true)
    assert.equal(notifier.active, null)
    await notifier.dispose()
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

test('taskbar notifier is inert off Windows or when disabled/missing and never throws into jobs', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-notify-fallback-'))
  try {
    const settingsPath = join(base, 'settings.json')
    const calls = []
    const make = (overrides = {}) => new TaskbarNotifier({
      platform: 'win32',
      helperPath: 'missing.exe',
      helperExists: () => true,
      settingsPath,
      spawn: fakeSpawn(calls),
      log: () => {},
      ...overrides,
    })

    const offWindows = make({ platform: 'linux' })
    await offWindows.notify(NOTIFY_EVENTS.OUTLINE)
    assert.equal(calls.length, 0)
    await offWindows.dispose()

    await writeFile(settingsPath, JSON.stringify({ enabled: false }), 'utf8')
    const disabled = make()
    await disabled.notify(NOTIFY_EVENTS.CONFIRMATION)
    assert.equal(calls.length, 0)
    await disabled.dispose()

    await writeFile(settingsPath, JSON.stringify({ enabled: true }), 'utf8')
    const warnings = []
    const missing = make({ helperExists: () => false, log: (message) => warnings.push(message) })
    await missing.notify(NOTIFY_EVENTS.CONFIRMATION)
    await missing.notify(NOTIFY_EVENTS.OUTLINE)
    assert.equal(calls.length, 0)
    assert.equal(warnings.length, 1)
    await missing.dispose()

    await writeFile(settingsPath, JSON.stringify({ enabled: true }), 'utf8')
    const warningsAfterThrow = []
    const broken = make({
      spawn: () => { throw new Error('spawn failed') },
      log: (message) => warningsAfterThrow.push(message),
    })
    await broken.notify(NOTIFY_EVENTS.OUTLINE)
    assert.equal(warningsAfterThrow.length, 1)
    await broken.dispose()
    await broken.notify(NOTIFY_EVENTS.OUTLINE)
    assert.equal(calls.length, 0)
  } finally {
    await rm(base, { recursive: true, force: true })
  }
})

function fakeContext(rootDir) {
  return {
    get(name) {
      if (name === 'workspaceRegistry') return { list: () => [{ id: 'workspace-a', title: '工作区甲', path: rootDir }] }
      if (name === 'workingDirectory') return { defaultDirectory: rootDir }
      if (name === 'llm') {
        return {
          stream() {
            return (async function* () {
              yield { type: 'text-delta', index: 0, text: '## 考前速览\n- 模拟要点一\n- 模拟要点二\n- 模拟要点三' }
              yield { type: 'finish', reason: { kind: 'stop' } }
            })()
          },
        }
      }
      return undefined
    },
  }
}

function makeGenerationJob(engine, id, overrides = {}) {
  return {
    id,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    status: 'generating',
    stage: 'generate',
    phase: 'ocr',
    label: '',
    progress: null,
    error: null,
    video: { path: 'lecture.mp4', name: 'lecture.mp4', size: 1, durationSeconds: 20, width: 160, height: 90, layout: 'full' },
    slides: [{
      id: 'slide-001',
      index: 1,
      timeSeconds: 1,
      firstSeenSeconds: 0,
      stableSamples: 2,
      file: 'slide-001.jpg',
      suggested: true,
      flags: [],
      tone: { brightFraction: 0.9, std: 10 },
    }],
    selection: ['slide-001'],
    defaultCourse: '',
    defaultLecture: 'lecture',
    course: '',
    lecture: 'lecture',
    models: { text: { provider: 'fake-provider', model: 'fake-text' }, vision: null },
    model: null,
    profileId: null,
    profileName: '',
    profileInstructions: '',
    visionPolicy: 'text',
    autoMode: false,
    requestedProfileId: null,
    detection: null,
    modeSummary: null,
    outputWorkspacePath: engine.runtimeRootDir,
    outputDir: 'notes',
    outputPath: null,
    outputRelative: null,
    usage: '',
    draftSaved: true,
    ...overrides,
  }
}

async function writeFrame(engine, job) {
  const dir = join(engine.jobsDir, job.id, 'frames')
  await mkdir(dir, { recursive: true })
  await writeFile(join(dir, job.slides[0].file), Buffer.from([1, 2, 3]))
}

test('manual confirmation entry notifies once, while auto mode and explicit reopening stay silent', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-notify-confirm-'))
  const rootDir = join(base, 'workspace')
  await mkdir(rootDir, { recursive: true })
  const alerts = []
  const notifier = { notify(kind) { alerts.push(kind) }, dispose() {} }
  const engine = new NotesEngine(fakeContext(rootDir), { rootDir, pluginDir: join(base, 'plugin'), ffmpeg: null, notifier })
  try {
    await engine.ready
    const manual = { id: 'manual-confirm', autoMode: false }
    await mkdir(join(engine.jobsDir, manual.id), { recursive: true })
    await engine.markAwaitingConfirmation(manual)
    assert.equal(manual.status, 'awaiting_confirmation')
    assert.equal(manual.phase, 'awaiting_confirmation')
    assert.deepEqual(alerts, [NOTIFY_EVENTS.CONFIRMATION])

    const automatic = { id: 'auto-confirm', autoMode: true }
    await mkdir(join(engine.jobsDir, automatic.id), { recursive: true })
    await engine.markAwaitingConfirmation(automatic)
    assert.deepEqual(alerts, [NOTIFY_EVENTS.CONFIRMATION])

    const reopened = { id: 'reopened', status: 'awaiting_confirmation' }
    await mkdir(join(engine.jobsDir, reopened.id), { recursive: true })
    await engine.markAwaitingConfirmation(reopened, { notify: false })
    assert.deepEqual(alerts, [NOTIFY_EVENTS.CONFIRMATION])
  } finally {
    engine.dispose()
    await rm(base, { recursive: true, force: true })
  }
})

test('outline completion notifies on success and failure, but not on user cancellation or disposal', async () => {
  const base = await mkdtemp(join(tmpdir(), 'course-notes-notify-outline-'))
  const rootDir = join(base, 'workspace')
  await mkdir(rootDir, { recursive: true })
  const alerts = []
  let disposed = false
  const notifier = {
    notify(kind) { alerts.push(kind) },
    dispose() { disposed = true },
  }
  const engine = new NotesEngine(fakeContext(rootDir), { rootDir, pluginDir: join(base, 'plugin'), ffmpeg: null, notifier })
  try {
    await engine.ready
    engine.ocr.recognize = async () => ({ rawText: '测试 OCR 内容', stats: { confidence: 95 } })

    const success = makeGenerationJob(engine, 'outline-ok')
    await writeFrame(engine, success)
    await engine.runGeneration(success, success.slides, new AbortController().signal)
    assert.equal(success.status, 'done')
    assert.equal(success.label, '提纲已生成')
    assert.ok(success.outputPath)
    assert.match(await readFile(success.outputPath, 'utf8'), /模拟要点一/)
    assert.deepEqual(alerts, [NOTIFY_EVENTS.OUTLINE])

    const failure = makeGenerationJob(engine, 'outline-fail', {
      slides: [{ ...makeGenerationJob(engine, 'template').slides[0], file: 'missing.jpg' }],
    })
    await mkdir(join(engine.jobsDir, failure.id, 'frames'), { recursive: true })
    const originalConsoleError = console.error
    console.error = () => {}
    try {
      await engine.runGeneration(failure, failure.slides, new AbortController().signal)
    } finally {
      console.error = originalConsoleError
    }
    assert.equal(failure.status, 'failed')
    assert.equal(failure.label, '生成未完成')
    assert.deepEqual(alerts, [NOTIFY_EVENTS.OUTLINE, NOTIFY_EVENTS.OUTLINE])

    const cancellation = new AbortController()
    cancellation.abort()
    const cancelled = makeGenerationJob(engine, 'outline-cancelled')
    await engine.runGeneration(cancelled, cancelled.slides, cancellation.signal)
    assert.equal(cancelled.status, 'failed')
    assert.equal(cancelled.label, '生成已取消')
    assert.deepEqual(alerts, [NOTIFY_EVENTS.OUTLINE, NOTIFY_EVENTS.OUTLINE])

    engine.dispose()
    assert.equal(disposed, true)
    engine.notifyAttention(NOTIFY_EVENTS.OUTLINE)
    assert.deepEqual(alerts, [NOTIFY_EVENTS.OUTLINE, NOTIFY_EVENTS.OUTLINE])
  } finally {
    engine.dispose()
    await rm(base, { recursive: true, force: true })
  }
})
