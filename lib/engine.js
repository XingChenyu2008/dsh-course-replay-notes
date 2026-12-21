import { createHash, randomBytes } from 'node:crypto'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { VISION_PROMPT_VERSION, analyzeSlide, resolveModel, synthesizeOutline, usageLabel } from './ai.js'
import {
  CONFIG_VERSION,
  DEFAULT_OUTPUT_DIR,
  SUGGESTED_VIDEO_FOLDER,
  VISION_POLICIES,
  cleanInline,
  configError,
  defaultConfig,
  normalizeCourseKey,
  normalizeModelPreference,
  normalizeOutputDir,
  normalizeProfileInput,
  sanitizeFileName,
} from './config.js'
import { LocalOcr, chooseReviewMode } from './ocr.js'
import { CLASSROOM_MARKER_PRESETS, buildMarkerSet, decodeMarkerReference, evaluateClassroomView, markerSummary, prepareMarkerRuntime } from './markers.js'
import {
  SPLIT_LAYOUT_RIGHT_EDGE,
  buildAnalysisMask,
  collapseProgressiveAdditions,
  detectLectureLayout,
  detectSlideCandidates,
  frameTone,
  mergeIdenticalAdjacentRuns,
} from './slides.js'
import { extractFrame, formatTimestamp, probeVideo, readSignatures } from './ffmpeg.js'
import { NOTIFY_EVENTS, TaskbarNotifier } from './notifier.js'

export const API_BASE = '/api/course-replay-notes'
export const STATE_DIRNAME = '.course-replay-notes'
export { DEFAULT_OUTPUT_DIR }

const OCR_CACHE_VERSION = 'ocr-fast-v1'
const LOW_INFORMATION_BRIGHTNESS = 0.2

/**
 * One-click mode keeps every slide left after the classroom-marker filter.
 * Low-information triage remains the default only for manual confirmation.
 */
export function defaultSlideSelection(slides, autoMode = false) {
  return slides.filter((slide) => autoMode || slide.suggested).map((slide) => slide.id)
}

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function nowIso() {
  return new Date().toISOString()
}

function abortError() {
  return Object.assign(new Error('处理已取消。'), { name: 'AbortError' })
}

function isAbort(error, signal) {
  return Boolean(signal?.aborted) || error?.name === 'AbortError'
}

async function readJsonFile(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return fallback
  }
}

async function writeJsonAtomic(path, value) {
  await mkdir(join(path, '..'), { recursive: true })
  const temp = `${path}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`
  await writeFile(temp, JSON.stringify(value, null, 2), 'utf8')
  await rename(temp, path)
}

function serializeError(error) {
  const message = cleanInline(error?.message || String(error), 1000) || '发生未知错误。'
  return { message }
}

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

function samePath(left, right) {
  return resolve(String(left)).toLowerCase() === resolve(String(right)).toLowerCase()
}

function goalFromMode(job, ocrModeSummary) {
  return {
    ...ocrModeSummary,
    ocr: 'Tesseract.js（chi_sim + eng，本地）',
    policy: job.visionPolicy,
  }
}

export class NotesEngine {
  constructor(ctx, { rootDir, pluginDir, ffmpeg, notifier }) {
    this.ctx = ctx
    this.fallbackRoot = resolve(rootDir)
    this.pluginDir = resolve(pluginDir)
    this.configDir = join(this.pluginDir, 'data')
    this.configPath = join(this.configDir, 'config.json')
    this.configBackupPath = join(this.configDir, 'config.backup.json')
    this.markersDir = join(this.configDir, 'markers')
    const packagedSeeds = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'seed-markers')
    this.markerSeedsDir = existsSync(join(this.pluginDir, 'assets', 'seed-markers')) ? join(this.pluginDir, 'assets', 'seed-markers') : packagedSeeds
    this.markerCache = new Map()
    this.ffmpeg = ffmpeg
    this.notifier = notifier ?? new TaskbarNotifier()
    this.config = null
    this.jobs = new Map()
    this.active = new Map()
    this.ocr = null
    this.runtimeRootDir = this.fallbackRoot
    this.stateDir = join(this.runtimeRootDir, STATE_DIRNAME)
    this.jobsDir = join(this.stateDir, 'jobs')
    this.catalogCache = null
    this.capabilityCache = new Map()
    this.disposed = false
    this.ready = this.init()
  }

  workspaces() {
    try {
      const list = this.ctx.get('workspaceRegistry')?.list?.() ?? []
      const clean = list
        .filter((item) => item?.path)
        .map((item) => ({ id: String(item.id ?? item.path), title: String(item.title ?? basename(item.path)), path: resolve(item.path) }))
      if (clean.length) return clean
    } catch {
      // Unit tests or a minimal runtime may not provide the registry.
    }
    return [{ id: 'default', title: basename(this.fallbackRoot), path: this.fallbackRoot }]
  }

  workspaceOrFallback(path, fallback) {
    if (path) {
      const found = this.workspaces().find((item) => samePath(item.path, path))
      if (found) return found.path
    }
    return fallback
  }

  async init() {
    await mkdir(this.configDir, { recursive: true })
    await mkdir(this.markersDir, { recursive: true })
    let stored = await readJsonFile(this.configPath, null)
    let recoveredFromBackup = false
    if (stored === null && existsSync(this.configPath)) {
      const backup = await readJsonFile(this.configBackupPath, null)
      if (backup && typeof backup === 'object') {
        stored = backup
        recoveredFromBackup = true
      }
    }
    if (!stored || (Number(stored.version) || 0) < 4) await this.ensureMarkerSeeds()
    const defaults = defaultConfig(this.fallbackRoot)
    if (!stored) {
      const legacy = await readJsonFile(join(this.fallbackRoot, STATE_DIRNAME, 'settings.json'), {})
      try {
        defaults.outputDir = normalizeOutputDir(legacy?.outputDir ?? DEFAULT_OUTPUT_DIR)
        defaults.profiles = defaults.profiles.map((profile) => ({ ...profile, folder: `${defaults.outputDir}/${profile.course}` }))
      } catch {
        // Keep the seeded default folder.
      }
      this.config = defaults
      await this.saveConfig()
    } else {
      this.config = {
        version: CONFIG_VERSION,
        runtimeWorkspace: this.workspaceOrFallback(stored.runtimeWorkspace, this.fallbackRoot),
        defaultOutputWorkspace: this.workspaceOrFallback(stored.defaultOutputWorkspace ?? stored.runtimeWorkspace, this.fallbackRoot),
        outputDir: DEFAULT_OUTPUT_DIR,
        models: { text: null, vision: null },
        profiles: [],
        lastCourseId: '',
        defaultVideoFolder: SUGGESTED_VIDEO_FOLDER,
      }
      const rawVideoFolder = typeof stored.defaultVideoFolder === 'string' && stored.defaultVideoFolder.trim()
        ? stored.defaultVideoFolder.trim().replace(/^"(.*)"$/, '$1')
        : SUGGESTED_VIDEO_FOLDER
      this.config.defaultVideoFolder = isAbsolute(rawVideoFolder) ? resolve(rawVideoFolder) : resolve(this.fallbackRoot, rawVideoFolder)
      try {
        this.config.outputDir = normalizeOutputDir(stored.outputDir ?? DEFAULT_OUTPUT_DIR)
      } catch {
        this.config.outputDir = DEFAULT_OUTPUT_DIR
      }
      for (const slot of ['text', 'vision']) {
        try {
          this.config.models[slot] = normalizeModelPreference(stored.models?.[slot])
        } catch {
          this.config.models[slot] = null
        }
      }
      const liveWorkspaces = this.workspaces()
      const livePaths = new Set(liveWorkspaces.map((workspace) => resolve(workspace.path).toLowerCase()))
      const storedRuntimeWasRegistered = typeof stored.runtimeWorkspace === 'string' && livePaths.has(resolve(stored.runtimeWorkspace).toLowerCase())
      const storedProfiles = Array.isArray(stored.profiles) ? stored.profiles : []
      // Repair the v0.2.0 cold-start bug: before workspaceRegistry was ready,
      // the old code mistook the profile directory for the only workspace,
      // rejected every course profile and persisted that empty list.
      const wasClobberedByColdStart = stored.version === 2 && !storedRuntimeWasRegistered && storedProfiles.length === 0
      const profilesToLoad = wasClobberedByColdStart ? defaultConfig(this.config.defaultOutputWorkspace).profiles : storedProfiles
      // Keep a saved profile whose workspace is only temporarily unavailable.
      // It remains editable and is checked again when the user generates notes.
      const validationWorkspaces = [...liveWorkspaces]
      for (const profile of profilesToLoad) {
        if (typeof profile?.workspacePath === 'string' && !livePaths.has(resolve(profile.workspacePath).toLowerCase())) {
          const placeholder = resolve(profile.workspacePath)
          if (!validationWorkspaces.some((workspace) => samePath(workspace.path, placeholder))) {
            validationWorkspaces.push({ id: `saved:${placeholder}`, title: basename(placeholder), path: placeholder })
          }
        }
      }
      for (const profile of profilesToLoad) {
        try {
          const normalized = normalizeProfileInput(profile, {
            workspaces: validationWorkspaces,
            existingId: typeof profile.id === 'string' && profile.id ? profile.id : `profile-restored-${randomBytes(3).toString('hex')}`,
            profiles: this.config.profiles,
          })
          const migratedMilitary = stored.version === 3 && normalized.id === 'profile-military-theory' && existsSync(this.markerPath(normalized.id))
          const markerSetId = typeof profile.markerSetId === 'string' && existsSync(this.markerPath(profile.markerSetId)) ? profile.markerSetId : migratedMilitary ? normalized.id : null
          const autoGenerate = profile.autoGenerate === undefined ? migratedMilitary : profile.autoGenerate === true
          this.config.profiles.push({ ...normalized, builtin: profile.builtin === true, enabled: profile.enabled !== false, autoGenerate, markerSetId })
        } catch {
          // Invalid or orphaned workspace profiles stay out of the active list.
        }
      }
      const storedLast = typeof stored.lastCourseId === 'string' ? stored.lastCourseId : ''
      const previousLast = this.config.lastCourseId
      this.config.lastCourseId = this.config.profiles.some((profile) => profile.id === storedLast && profile.enabled !== false)
        ? storedLast
        : this.config.profiles.find((profile) => profile.enabled !== false)?.id || ''
      if (wasClobberedByColdStart || recoveredFromBackup || stored.version !== CONFIG_VERSION || previousLast !== this.config.lastCourseId) {
        await this.saveConfig()
        if (wasClobberedByColdStart) {
          // The previous on-disk generation was our corrupted cold-start
          // output, not a good backup. Seed the backup with the repair.
          await writeFile(this.configBackupPath, JSON.stringify(this.config, null, 2), 'utf8')
        }
      }
    }
    await this.mountRuntime(this.config.runtimeWorkspace)
  }

  async saveConfig() {
    // Keep the last valid generation. A crash or bad cold start can then fall
    // back to real user preferences instead of silently seeding defaults.
    try {
      const previous = await readFile(this.configPath, 'utf8')
      JSON.parse(previous)
      await writeFile(this.configBackupPath, previous, 'utf8')
    } catch {
      // No previous valid generation (first install or an unreadable file).
    }
    return writeJsonAtomic(this.configPath, this.config)
  }

  markerPath(profileId) {
    if (typeof profileId !== 'string' || !/^[a-z0-9-]+$/i.test(profileId)) return null
    return join(this.markersDir, `${profileId}.json`)
  }

  async ensureMarkerSeeds() {
    let names = []
    try {
      names = await readdir(this.markerSeedsDir)
    } catch {
      return
    }
    for (const name of names) {
      if (!name.endsWith('.json')) continue
      const target = join(this.markersDir, name)
      if (!existsSync(target)) await copyFile(join(this.markerSeedsDir, name), target)
    }
  }

  /** Load one course's calibrated templates; caches are isolated by profile id. */
  async loadMarkerRuntime(profileId) {
    if (!profileId) return null
    if (this.markerCache.has(profileId)) return this.markerCache.get(profileId)
    const file = this.markerPath(profileId)
    if (!file || !existsSync(file)) {
      this.markerCache.set(profileId, null)
      return null
    }
    const runtime = prepareMarkerRuntime(await readJsonFile(file, null))
    this.markerCache.set(profileId, runtime)
    return runtime
  }

  async profileWithMarkers(profile) {
    const runtime = profile.markerSetId ? await this.loadMarkerRuntime(profile.markerSetId) : null
    return { ...profile, hasMarkers: Boolean(runtime), markerSummary: markerSummary(runtime), oneClickReady: Boolean(profile.autoGenerate && runtime) }
  }

  async mountRuntime(workspacePath) {
    if (this.ocr) {
      try {
        await this.ocr.dispose()
      } catch {
        // Worker may already be stopped.
      }
    }
    this.runtimeRootDir = resolve(workspacePath)
    this.stateDir = join(this.runtimeRootDir, STATE_DIRNAME)
    this.jobsDir = join(this.stateDir, 'jobs')
    await mkdir(this.jobsDir, { recursive: true })
    this.ocr = new LocalOcr({
      cacheDir: join(this.stateDir, 'ocr-cache'),
      workDir: join(this.stateDir, 'ocr-tmp'),
      ffmpeg: this.ffmpeg,
    })
    this.jobs = new Map()
    let names = []
    try {
      names = await readdir(this.jobsDir, { withFileTypes: true })
    } catch {
      names = []
    }
    for (const entry of names) {
      if (!entry.isDirectory()) continue
      const job = await readJsonFile(join(this.jobsDir, entry.name, 'job.json'), null)
      if (!job || typeof job.id !== 'string' || job.id !== entry.name) continue
      if (job.status === 'extracting' || job.status === 'generating') {
        job.status = 'failed'
        job.stage = job.stage === 'extract' ? 'extract' : 'generate'
        job.phase = 'failed'
        job.progress = null
        job.error = { message: '上次处理被中断（DSH 已重新加载或退出）。缓存已保留，可以重试。' }
        await this.persist(job)
      }
      this.jobs.set(job.id, job)
    }
  }

  dispose() {
    this.disposed = true
    for (const controller of this.active.values()) controller.abort()
    this.active.clear()
    void this.ocr?.dispose()
    try {
      void this.notifier?.dispose?.()
    } catch (error) {
      console.warn('[course-replay-notes] 清理任务栏提醒失败：', error?.message || error)
    }
  }

  /** Fire-and-forget Windows attention reminder; it must never affect the job. */
  notifyAttention(kind) {
    if (this.disposed || !this.notifier?.notify) return
    try {
      const pending = this.notifier.notify(kind)
      if (pending && typeof pending.catch === 'function') {
        void pending.catch((error) => {
          console.warn('[course-replay-notes] 任务栏提醒发送失败：', error?.message || error)
        })
      }
    } catch (error) {
      console.warn('[course-replay-notes] 任务栏提醒发送失败：', error?.message || error)
    }
  }

  async markAwaitingConfirmation(job, { notify = true } = {}) {
    job.status = 'awaiting_confirmation'
    job.stage = 'confirm'
    job.phase = 'awaiting_confirmation'
    job.label = '画面已提取，等待确认'
    job.progress = null
    job.error = null
    await this.persist(job)
    if (notify && !job.autoMode && !this.disposed) this.notifyAttention(NOTIFY_EVENTS.CONFIRMATION)
  }

  persist(job) {
    job.updatedAt = nowIso()
    return writeJsonAtomic(join(this.jobsDir, job.id, 'job.json'), job)
  }

  getJobOrThrow(id) {
    const job = this.jobs.get(id)
    if (!job) throw new HttpError(404, '没有找到这个任务，它可能已被删除。')
    return job
  }

  summary(job) {
    return {
      id: job.id,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      status: job.status,
      stage: job.stage,
      phase: job.phase,
      label: job.label,
      progress: job.progress ? { ...job.progress } : null,
      error: job.error ?? null,
      video: job.video ? { name: job.video.name, durationSeconds: job.video.durationSeconds, size: job.video.size } : null,
      slideCount: Array.isArray(job.slides) ? job.slides.length : 0,
      selectedCount: Array.isArray(job.selection) ? job.selection.length : 0,
      model: job.models?.vision ?? job.models?.text ?? job.model ?? null,
      models: job.models ?? null,
      profileId: job.profileId ?? null,
      profileName: job.profileName ?? null,
      autoMode: job.autoMode === true,
      modeSummary: job.modeSummary ?? null,
      outputPath: job.outputPath ?? null,
      outputRelative: job.outputRelative ?? null,
      outputWorkspacePath: job.outputWorkspacePath ?? null,
      usage: job.usage ?? '',
    }
  }

  async detail(job) {
    let note = null
    if (job.status === 'done') note = await readFile(join(this.jobsDir, job.id, 'note.md'), 'utf8').catch(() => null)
    return {
      ...this.summary(job),
      video: { ...job.video },
      slides: (job.slides ?? []).map((slide) => ({ ...slide })),
      selection: [...(job.selection ?? [])],
      course: job.course ?? '',
      lecture: job.lecture ?? '',
      defaultCourse: job.defaultCourse ?? '',
      defaultLecture: job.defaultLecture ?? '',
      draftSaved: job.draftSaved === true,
      detection: job.detection ?? null,
      note,
      completedAt: job.completedAt ?? null,
    }
  }

  async getCatalog(force = false) {
    const now = Date.now()
    if (!force && this.catalogCache && this.catalogCache.expires > now) return this.catalogCache.value
    const controller = this.ctx.get('modelController')
    const llm = this.ctx.get('llm')
    if (!controller?.catalog) throw new Error('DSH 模型目录服务当前不可用。')
    const catalog = await controller.catalog()
    const groups = []
    for (const group of catalog.groups ?? []) {
      const models = []
      for (const model of group.models ?? []) {
        let info = null
        try {
          info = await llm?.resolveModelInfo?.(group.id, model.id)
        } catch {
          info = null
        }
        models.push({
          id: model.id,
          name: model.name || model.id,
          description: model.description ?? '',
          reasoning: model.reasoning ?? info?.reasoning ?? null,
          inputModalities: info?.inputModalities ?? model.inputModalities ?? null,
        })
      }
      groups.push({ id: group.id, name: group.name || group.id, models })
    }
    const value = {
      default: catalog.default ?? null,
      groups,
      failures: (catalog.failures ?? []).map((failure) => ({ id: failure.id, name: failure.name, message: failure.message })),
    }
    this.catalogCache = { expires: now + 15000, value }
    return value
  }

  async supportsImage(selection) {
    if (!selection?.provider || !selection?.model) return true
    const llm = this.ctx.get('llm')
    if (!llm?.resolveModelInfo) return true
    const key = `${selection.provider}\u0000${selection.model}`
    if (this.capabilityCache.has(key)) return this.capabilityCache.get(key)
    let answer = true
    try {
      const info = await llm.resolveModelInfo(selection.provider, selection.model)
      if (Array.isArray(info.inputModalities)) answer = info.inputModalities.includes('image')
    } catch {
      answer = true
    }
    this.capabilityCache.set(key, answer)
    return answer
  }

  async resolveSlot(slot) {
    const preference = this.config.models?.[slot]
    if (preference) return { ...preference, source: 'plugin' }
    try {
      return { ...(await resolveModel(this.ctx)), source: 'dsh' }
    } catch (error) {
      return { error: String(error?.message ?? error), source: 'dsh' }
    }
  }

  findProfile(course) {
    const key = normalizeCourseKey(course)
    if (!key) return null
    return (
      this.config.profiles.find(
        (profile) => profile.enabled !== false && [profile.course, ...(profile.aliases ?? [])].map(normalizeCourseKey).includes(key),
      ) ?? null
    )
  }

  async state() {
    let modelCatalog
    try {
      modelCatalog = await this.getCatalog()
    } catch (error) {
      modelCatalog = { default: null, groups: [], failures: [{ id: 'catalog', name: '模型目录', message: String(error?.message ?? error) }], error: String(error?.message ?? error) }
    }
    const [text, vision] = await Promise.all([this.resolveSlot('text'), this.resolveSlot('vision')])
    const workspaces = this.workspaces()
    const defaultWs = workspaces.find((item) => samePath(item.path, this.config.defaultOutputWorkspace)) ?? workspaces[0]
    const jobs = [...this.jobs.values()].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map((job) => this.summary(job))
    return {
      ok: true,
      workspaceRoot: this.runtimeRootDir,
      workspaces,
      settings: {
        outputDir: this.config.outputDir,
        defaultOutputWorkspace: defaultWs.path,
        defaultOutputDirectory: resolve(defaultWs.path, ...this.config.outputDir.split('/')),
        runtimeWorkspace: this.runtimeRootDir,
        models: { text: this.config.models.text, vision: this.config.models.vision },
        lastCourseId: this.config.lastCourseId || '',
        defaultVideoFolder: this.config.defaultVideoFolder || SUGGESTED_VIDEO_FOLDER,
        suggestedVideoFolder: SUGGESTED_VIDEO_FOLDER,
      },
      models: { text, vision },
      modelCatalog,
      profiles: await Promise.all(this.config.profiles.map((profile) => this.profileWithMarkers(profile))),
      ffmpegReady: Boolean(this.ffmpeg),
      ocrReady: Boolean(this.ffmpeg),
      activeJobId: [...this.active.keys()][0] ?? null,
      jobs,
    }
  }

  async updateSettings(input) {
    if (!input || typeof input !== 'object') throw new HttpError(400, '设置格式不正确。')
    if (this.active.size > 0 && (typeof input.runtimeWorkspace === 'string' || typeof input.models === 'object')) {
      throw new HttpError(409, '任务正在运行，请等它完成或取消后再切换运行工作区或模型。')
    }
    const next = { ...this.config, models: { ...this.config.models } }
    if (typeof input.defaultVideoFolder === 'string') {
      const entered = input.defaultVideoFolder.trim().replace(/^"(.*)"$/, '$1') || SUGGESTED_VIDEO_FOLDER
      const candidate = isAbsolute(entered) ? resolve(entered) : resolve(this.runtimeRootDir, entered)
      const info = await stat(candidate).catch(() => null)
      if (!info?.isDirectory()) throw new HttpError(400, `找不到 MP4 文件夹：${candidate}`)
      next.defaultVideoFolder = candidate
    }
    if (typeof input.lastCourseId === 'string') {
      if (input.lastCourseId && !this.config.profiles.some((profile) => profile.id === input.lastCourseId && profile.enabled !== false)) {
        throw new HttpError(400, '所选课程方案不存在或已停用。')
      }
      next.lastCourseId = input.lastCourseId
    }
    if (typeof input.outputDir === 'string') next.outputDir = normalizeOutputDir(input.outputDir)
    if (typeof input.defaultOutputWorkspace === 'string') {
      const found = this.workspaces().find((item) => samePath(item.path, input.defaultOutputWorkspace))
      if (!found) throw new HttpError(400, '请选择一个 DSH 已注册的保存工作区。')
      next.defaultOutputWorkspace = found.path
    }
    let runtimeChanged = false
    if (typeof input.runtimeWorkspace === 'string') {
      const found = this.workspaces().find((item) => samePath(item.path, input.runtimeWorkspace))
      if (!found) throw new HttpError(400, '请选择一个 DSH 已注册的运行数据工作区。')
      runtimeChanged = !samePath(found.path, this.config.runtimeWorkspace)
      next.runtimeWorkspace = found.path
    }
    if (input.models && typeof input.models === 'object') {
      for (const slot of ['text', 'vision']) {
        if (!Object.prototype.hasOwnProperty.call(input.models, slot)) continue
        const preference = normalizeModelPreference(input.models[slot])
        if (slot === 'vision' && preference && !(await this.supportsImage(preference))) {
          throw new HttpError(400, '所选图表公式复核模型不支持图片输入，请换用多模态模型或跟随 DSH 当前模型。')
        }
        next.models[slot] = preference
      }
    }
    const previous = this.config
    this.config = next
    try {
      await this.saveConfig()
      if (runtimeChanged) await this.mountRuntime(next.runtimeWorkspace)
    } catch (error) {
      this.config = previous
      throw error
    }
    return await this.state()
  }

  async saveProfile(input) {
    if (this.active.size > 0) throw new HttpError(409, '任务正在运行，请完成或取消后再修改课程方案。')
    const id = typeof input?.id === 'string' && input.id ? input.id : undefined
    if (id && !this.config.profiles.some((profile) => profile.id === id)) throw new HttpError(404, '没有找到要修改的课程方案。')
    const normalized = normalizeProfileInput(input, { workspaces: this.workspaces(), existingId: id, profiles: this.config.profiles })
    const existing = id ? this.config.profiles.find((profile) => profile.id === id) : null
    normalized.autoGenerate = input.autoGenerate === undefined ? existing?.autoGenerate === true : input.autoGenerate === true
    normalized.markerSetId = existing?.markerSetId ?? null
    normalized.builtin = existing?.builtin === true
    const previous = this.config.profiles
    const previousLast = this.config.lastCourseId
    this.config.profiles = id ? previous.map((profile) => (profile.id === id ? normalized : profile)) : [...previous, normalized]
    this.config.lastCourseId = normalized.id
    try {
      await this.saveConfig()
    } catch (error) {
      this.config.profiles = previous
      this.config.lastCourseId = previousLast
      throw error
    }
    return { ok: true, profile: await this.profileWithMarkers(normalized), state: await this.state() }
  }

  async deleteProfile(id) {
    if (this.active.size > 0) throw new HttpError(409, '任务正在运行，请完成或取消后再删除课程方案。')
    const previous = this.config.profiles
    if (!previous.some((profile) => profile.id === id)) throw new HttpError(404, '没有找到要删除的课程方案。')
    this.config.profiles = previous.filter((profile) => profile.id !== id)
    if (this.config.lastCourseId === id) this.config.lastCourseId = this.config.profiles.find((profile) => profile.enabled !== false)?.id || ''
    try {
      await this.saveConfig()
      const removed = previous.find((profile) => profile.id === id)
      if (removed?.markerSetId) {
        const file = this.markerPath(removed.markerSetId)
        if (file) await rm(file, { force: true })
        this.markerCache.delete(removed.markerSetId)
      }
    } catch (error) {
      this.config.profiles = previous
      throw error
    }
    return { ok: true, state: await this.state() }
  }

  /**
   * Calibrate one course's fixed classroom markers from a clean classroom-only
   * screenshot. Other course profiles never read or inherit this file.
   */
  async calibrateMarkers(profileId, input = {}) {
    if (this.active.size > 0) throw new HttpError(409, '任务正在运行，请完成或取消后再校准标志物。')
    const profile = this.config.profiles.find((item) => item.id === profileId)
    if (!profile) throw new HttpError(404, '没有找到要校准的课程方案。')
    let imagePath
    let source = {}
    if (typeof input.imagePath === 'string' && input.imagePath.trim()) {
      imagePath = isAbsolute(input.imagePath.trim()) ? resolve(input.imagePath.trim()) : resolve(this.runtimeRootDir, input.imagePath.trim())
      const info = await stat(imagePath).catch(() => null)
      if (!info?.isFile()) throw new HttpError(404, '找不到课堂实拍参考截图，请填写本机 JPG/PNG 的完整路径。')
      if (!['.jpg', '.jpeg', '.png', '.webp', '.bmp'].includes(extname(imagePath).toLowerCase())) throw new HttpError(400, '参考截图仅支持 JPG、PNG、WebP 或 BMP。')
      source = { imageName: basename(imagePath) }
    } else if (input.jobId && input.slideId) {
      const job = this.jobs.get(String(input.jobId))
      const slide = job?.slides?.find((item) => item.id === input.slideId)
      if (!slide) throw new HttpError(404, '找不到所选的参考画面。')
      imagePath = join(this.jobsDir, job.id, 'frames', slide.file)
      source = { jobId: job.id, slideId: slide.id, videoName: job.video.name, timeSeconds: slide.timeSeconds }
    } else {
      throw new HttpError(400, '请提供一张清晰的课堂实拍参考截图路径。')
    }
    let markers = CLASSROOM_MARKER_PRESETS
    if (Array.isArray(input.markers) && input.markers.length) {
      markers = input.markers.map((marker) => ({ id: cleanInline(marker?.id, 30), name: cleanInline(marker?.name, 40), rect: marker?.rect, threshold: marker?.threshold }))
    }
    const gray = await decodeMarkerReference(this.ffmpeg, imagePath)
    const set = buildMarkerSet({ profileId, gray, markers, source })
    await mkdir(this.markersDir, { recursive: true })
    await writeJsonAtomic(this.markerPath(profileId), set)
    const runtime = prepareMarkerRuntime(set)
    this.markerCache.set(profileId, runtime)
    profile.markerSetId = profileId
    if (input.enableAuto !== false) profile.autoGenerate = true
    await this.saveConfig()
    return { ok: true, markers: markerSummary(runtime), state: await this.state() }
  }

  async clearMarkers(profileId) {
    if (this.active.size > 0) throw new HttpError(409, '任务正在运行，请完成或取消后再清除标志物。')
    const profile = this.config.profiles.find((item) => item.id === profileId)
    if (!profile) throw new HttpError(404, '没有找到这个课程方案。')
    const markerId = profile.markerSetId || profileId
    await rm(this.markerPath(markerId), { force: true })
    this.markerCache.delete(markerId)
    profile.markerSetId = null
    profile.autoGenerate = false
    await this.saveConfig()
    return { ok: true, state: await this.state() }
  }

  async scanDirectory(inputPath) {
    if (typeof inputPath !== 'string' || !inputPath.trim()) throw new HttpError(400, '没有选择文件夹。')
    const directory = isAbsolute(inputPath) ? resolve(inputPath) : resolve(this.runtimeRootDir, inputPath)
    let info
    try {
      info = await stat(directory)
    } catch {
      throw new HttpError(404, '找不到所选文件夹，请重新选择。')
    }
    if (!info.isDirectory()) throw new HttpError(400, '所选路径不是文件夹。')
    let entries
    try {
      entries = await readdir(directory, { withFileTypes: true })
    } catch (error) {
      throw new HttpError(403, `无法读取所选文件夹：${error.message}`)
    }
    const files = []
    for (const entry of entries) {
      if (!entry.isFile() || extname(entry.name).toLowerCase() !== '.mp4') continue
      try {
        const fileInfo = await stat(join(directory, entry.name))
        if (fileInfo.size <= 0) continue
        files.push({ path: join(directory, entry.name), name: entry.name, size: fileInfo.size, modifiedAt: fileInfo.mtime.toISOString() })
      } catch {
        // Omit files that vanish during scanning.
      }
    }
    files.sort((a, b) => String(b.modifiedAt).localeCompare(String(a.modifiedAt)))
    return { ok: true, directory, files, truncated: files.length > 200 }
  }

  async createJob(input) {
    if (this.active.size > 0) throw new HttpError(409, '已有任务正在提取或生成，请等它完成或先取消。')
    if (typeof input?.videoPath !== 'string' || !input.videoPath.trim()) throw new HttpError(400, '请指定一个 MP4 视频文件。')
    const raw = input.videoPath.trim()
    const videoPath = isAbsolute(raw) ? resolve(raw) : resolve(this.runtimeRootDir, raw)
    if (extname(videoPath).toLowerCase() !== '.mp4') throw new HttpError(400, '目前只支持本地的单个 MP4 文件。')
    let info
    try {
      info = await stat(videoPath)
    } catch {
      throw new HttpError(404, '找不到所选视频，请确认它没有被移动或删除。')
    }
    if (!info.isFile()) throw new HttpError(400, '所选路径不是文件。')
    let autoProfile = null
    if (input.auto === true) {
      autoProfile = this.config.profiles.find((profile) => profile.id === input.courseProfileId && profile.enabled !== false)
      if (!autoProfile) throw new HttpError(400, '请选择一个已启用的课程方案再一键生成。')
      if (!autoProfile.autoGenerate) throw new HttpError(400, '该课程尚未启用一键生成，请先在课程方案中开启或使用“先提取并确认”。')
      const markerRuntime = await this.loadMarkerRuntime(autoProfile.markerSetId)
      if (!markerRuntime) throw new HttpError(400, '该课程尚未校准教室标志物，请先在课程方案中完成校准，再使用一键生成。')
      if (!samePath(this.config.lastCourseId || '', autoProfile.id)) {
        this.config.lastCourseId = autoProfile.id
        await this.saveConfig()
      }
    }
    const videoName = basename(videoPath)
    const base = cleanInline(videoName.slice(0, -extname(videoName).length), 80) || '课堂回放'
    const id = `job-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
    const jobDir = join(this.jobsDir, id)
    await mkdir(join(jobDir, 'frames'), { recursive: true })
    const job = {
      id,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      status: 'extracting',
      stage: 'extract',
      phase: 'probing',
      label: '正在读取视频信息',
      progress: null,
      error: null,
      video: { path: videoPath, name: videoName, size: info.size, durationSeconds: null, width: null, height: null, layout: null },
      slides: [],
      selection: [],
      defaultCourse: '',
      defaultLecture: base,
      course: '',
      lecture: base,
      models: null,
      model: null,
      profileId: null,
      profileName: '',
      profileInstructions: '',
      visionPolicy: 'auto',
      autoMode: Boolean(autoProfile),
      requestedProfileId: autoProfile?.id ?? input.courseProfileId ?? null,
      detection: null,
      modeSummary: null,
      outputWorkspacePath: null,
      outputDir: null,
      outputPath: null,
      outputRelative: null,
      usage: '',
      draftSaved: false,
    }
    if (autoProfile) {
      job.course = autoProfile.course
      job.defaultCourse = autoProfile.course
      job.profileId = autoProfile.id
      job.profileName = autoProfile.course
      job.profileInstructions = autoProfile.instructions || ''
      job.visionPolicy = VISION_POLICIES.includes(autoProfile.visionPolicy) ? autoProfile.visionPolicy : 'auto'
    }
    this.jobs.set(id, job)
    await this.persist(job)
    const controller = new AbortController()
    this.active.set(id, controller)
    void this.runExtraction(job, controller.signal)
    return await this.detail(job)
  }

  async runExtraction(job, signal) {
    const jobDir = join(this.jobsDir, job.id)
    let autoStart = false
    try {
      if (!this.ffmpeg) throw new Error('没有找到内置的 FFmpeg，组件未正确安装。')
      const info = await probeVideo(this.ffmpeg, job.video.path, { signal })
      if (signal.aborted) throw abortError()
      job.video.durationSeconds = info.durationSeconds
      job.video.width = info.width
      job.video.height = info.height
      job.phase = 'scanning'
      job.label = '正在逐秒分析 PPT 画面'
      job.progress = { mode: 'determinate', percent: 0, current: 0, total: Math.ceil(info.durationSeconds), unit: '秒', detail: `已检查约 0 / ${formatTimestamp(info.durationSeconds)}` }
      const frameSet = await readSignatures(this.ffmpeg, job.video.path, info.durationSeconds, {
        signal,
        onProgress: (current, expected) => {
          const total = Math.max(expected, current)
          job.progress = { mode: 'determinate', percent: Math.min(70, Math.round((current / Math.max(1, total)) * 70)), current, total, unit: '秒', detail: `已检查约 ${formatTimestamp(current)} / ${formatTimestamp(total)}` }
        },
      })
      const layout = detectLectureLayout(frameSet, [])
      job.video.layout = layout
      const detectionOptions = layout === 'split' ? { ignoreRegions: [{ x0: SPLIT_LAYOUT_RIGHT_EDGE, y0: 0, x1: 1, y1: 1 }] } : {}
      job.phase = 'filtering'
      job.label = '正在识别稳定画面并归并分步动画'
      job.progress = { mode: 'indeterminate', percent: 72, current: 0, total: 1, unit: '步', detail: '正在本机过滤短暂过渡、动画旧状态和疑似实拍画面' }
      const rawRuns = detectSlideCandidates(frameSet, detectionOptions)
      const mergedRuns = mergeIdenticalAdjacentRuns(rawRuns, frameSet, detectionOptions)
      const collapsed = collapseProgressiveAdditions(mergedRuns, frameSet, { layout })
      if (collapsed.length === 0) throw new Error('没有找到稳定停留的 PPT 画面。请确认视频中确实有可见的课件内容。')
      const markerRuntime = job.autoMode ? await this.loadMarkerRuntime(job.requestedProfileId || job.profileId) : null
      if (job.autoMode && !markerRuntime) throw new Error('该课程的一键生成缺少已校准的教室标志物，请重新校准课程方案。')
      const markerRejected = []
      const candidates = []
      for (const candidate of collapsed) {
        if (markerRuntime) {
          const evaluation = evaluateClassroomView(frameSet.frames[candidate.timeSeconds], markerRuntime)
          candidate.markerEvaluation = evaluation
          if (evaluation.classroom) {
            markerRejected.push({
              timeSeconds: candidate.timeSeconds,
              firstSeenSeconds: candidate.firstSeenSeconds,
              matchCount: evaluation.matchCount,
              matches: evaluation.matches.filter((item) => item.matched).map((item) => ({ name: item.name, score: item.score })),
            })
            continue
          }
        }
        candidates.push(candidate)
      }
      if (job.autoMode && candidates.length === 0) throw new Error('课程标志物过滤后没有剩余可用的 PPT 画面，请检查该课程的教室标志物校准是否正确。')
      if (candidates.length === 0) throw new Error('没有找到稳定停留的 PPT 画面。请确认视频中确实有可见的课件内容。')
      const indexes = buildAnalysisMask(frameSet.width, frameSet.height, { layout })
      for (const candidate of candidates) {
        candidate.tone = frameTone(frameSet.frames[candidate.timeSeconds], indexes)
      }
      job.phase = 'capturing'
      job.label = '正在保存清晰的 PPT 画面'
      job.progress = { mode: 'determinate', percent: 74, current: 0, total: candidates.length, unit: '张', detail: `正在保存第 0 / ${candidates.length} 张` }
      const slides = []
      for (let i = 0; i < candidates.length; i += 1) {
        if (signal.aborted) throw abortError()
        const index = i + 1
        const id = `slide-${String(index).padStart(3, '0')}`
        const fileName = `${id}.jpg`
        const timeSeconds = Math.max(0, Math.min(candidates[i].timeSeconds, Math.max(0, info.durationSeconds - 0.08)))
        await extractFrame(this.ffmpeg, job.video.path, timeSeconds, join(jobDir, 'frames', fileName), { signal })
        const lowInformation = candidates[i].tone.brightFraction < LOW_INFORMATION_BRIGHTNESS
        slides.push({
          id,
          index,
          timeSeconds,
          firstSeenSeconds: candidates[i].firstSeenSeconds,
          stableSamples: candidates[i].stableSamples,
          supersededCount: candidates[i].supersededCount ?? 0,
          file: fileName,
          suggested: !lowInformation,
          flags: lowInformation ? ['low-information'] : [],
          tone: { brightFraction: Number(candidates[i].tone.brightFraction.toFixed(3)), std: Number(candidates[i].tone.std.toFixed(1)) },
        })
        job.progress = { mode: 'determinate', percent: 74 + Math.round(((i + 1) / candidates.length) * 26), current: i + 1, total: candidates.length, unit: '张', detail: `正在保存第 ${i + 1} / ${candidates.length} 张` }
      }
      if (signal.aborted) throw abortError()
      job.slides = slides
      job.selection = defaultSlideSelection(slides, job.autoMode)
      job.detection = {
        rawStates: rawRuns.length,
        identicalMerged: rawRuns.length - mergedRuns.length,
        progressiveMerged: mergedRuns.length - collapsed.length,
        markerFiltered: markerRejected.length,
        markerRejected,
        lowInformation: slides.filter((slide) => !slide.suggested).length,
        layout,
      }
      await this.markAwaitingConfirmation(job, { notify: !signal.aborted })
      if (job.autoMode) autoStart = true
    } catch (error) {
      job.status = 'failed'
      job.stage = 'extract'
      job.phase = 'failed'
      job.label = signal.aborted ? '提取已取消' : '提取画面失败'
      job.progress = null
      job.error = serializeError(isAbort(error, signal) ? new Error('已取消本次提取。') : error)
      await this.persist(job).catch(() => {})
    } finally {
      if (this.active.get(job.id)?.signal === signal) this.active.delete(job.id)
    }
    if (autoStart && !signal.aborted && !this.disposed) {
      void this.generate(job.id, { slideIds: [...job.selection], course: job.course, lecture: job.lecture, auto: true }).catch(async (error) => {
        job.status = 'failed'
        job.stage = 'generate'
        job.phase = 'failed'
        job.label = '一键生成未开始'
        job.progress = null
        job.error = serializeError(error)
        await this.persist(job).catch(() => {})
        if (!signal.aborted && !this.disposed) this.notifyAttention(NOTIFY_EVENTS.OUTLINE)
      })
    }
  }

  outputTarget(job, profile) {
    const workspacePath = profile ? profile.workspacePath : this.config.defaultOutputWorkspace
    const workspace = this.workspaces().find((item) => samePath(item.path, workspacePath))
    if (!workspace) throw new Error('所选保存工作区已不在 DSH 工作区列表中，请更新默认保存工作区或课程方案。')
    let folder
    if (profile) folder = normalizeOutputDir(profile.folder, { allowDefault: false })
    else {
      folder = normalizeOutputDir(this.config.outputDir)
      const courseFolder = sanitizeFileName(job.course, '')
      if (job.course && courseFolder) folder = normalizeOutputDir(`${folder}/${courseFolder}`)
    }
    return { workspacePath: workspace.path, folder }
  }

  async generate(jobId, input) {
    const job = this.getJobOrThrow(jobId)
    if (this.active.size > 0) throw new HttpError(409, '已有任务正在处理，请等它完成或先取消。')
    if (job.status !== 'awaiting_confirmation' && !(job.status === 'failed' && job.stage === 'generate')) throw new HttpError(409, '这个任务当前不能生成提纲，请返回确认画面。')
    if (!Array.isArray(job.slides) || job.slides.length === 0) throw new HttpError(409, '这个任务没有可用的 PPT 画面。')
    const requested = new Set(Array.isArray(input?.slideIds) ? input.slideIds.filter((id) => typeof id === 'string') : [])
    const chosen = job.slides.filter((slide) => requested.has(slide.id))
    if (chosen.length === 0) throw new HttpError(400, '请至少保留一张 PPT 画面再生成提纲。')
    job.selection = chosen.map((slide) => slide.id)
    job.course = cleanInline(input?.course ?? job.course ?? '', 100)
    job.lecture = cleanInline(input?.lecture ?? job.lecture ?? '', 100) || job.defaultLecture || '课堂回放'
    const profile = this.findProfile(job.course)
    const target = this.outputTarget(job, profile)
    const policy = profile && VISION_POLICIES.includes(profile.visionPolicy) ? profile.visionPolicy : 'auto'
    const textModel = await this.resolveSlot('text')
    const visionModel = await this.resolveSlot('vision')
    if (!textModel.provider || !textModel.model) throw new HttpError(400, `文字整理模型不可用：${textModel.error || '请检查 DSH 模型配置或插件模型选择。'}`)
    if (policy !== 'text') {
      if (!visionModel.provider || !visionModel.model) throw new HttpError(400, `图表公式复核模型不可用：${visionModel.error || '请检查 DSH 模型配置或插件模型选择。'}`)
      if (!(await this.supportsImage(visionModel))) throw new HttpError(400, '图表公式复核模型不支持图片输入，请在面板顶部更换为多模态模型。')
    }
    const publicModel = (model) => {
      const value = { provider: model.provider, model: model.model }
      if (model.reasoningEffort) value.reasoningEffort = model.reasoningEffort
      return value
    }
    job.models = {
      text: publicModel(textModel),
      vision: visionModel.provider && visionModel.model ? publicModel(visionModel) : null,
    }
    job.model = job.models.vision ?? job.models.text
    job.profileId = profile?.id ?? null
    job.profileName = profile?.course ?? ''
    job.profileInstructions = profile?.instructions ?? ''
    job.visionPolicy = policy
    job.outputWorkspacePath = target.workspacePath
    job.outputDir = target.folder
    job.status = 'generating'
    job.stage = 'generate'
    job.phase = 'ocr'
    job.label = '正在准备本地 OCR'
    job.error = null
    job.usage = ''
    job.modeSummary = null
    job.draftSaved = true
    job.progress = { mode: 'determinate', percent: 0, current: 0, total: chosen.length, unit: '张', detail: `共 ${chosen.length} 张画面，先进行本地文字识别` }
    await this.persist(job)
    const controller = new AbortController()
    this.active.set(job.id, controller)
    void this.runGeneration(job, chosen, controller.signal)
    return await this.detail(job)
  }

  async runGeneration(job, slides, signal) {
    const jobDir = join(this.jobsDir, job.id)
    try {
      const modelKey = (model) => ({
        provider: model.provider,
        model: model.model,
        ...(model.reasoningEffort ? { reasoningEffort: model.reasoningEffort } : {}),
      })
      const textModel = job.models.text
      const visionModel = job.models.vision
      const ocrDir = join(jobDir, 'ocr')
      const analysisDir = join(jobDir, 'analysis')
      await mkdir(ocrDir, { recursive: true })
      await mkdir(analysisDir, { recursive: true })
      const ocrMap = {}
      const routes = {}
      let ocrCacheHits = 0
      let textCount = 0
      let visualCount = 0
      for (let i = 0; i < slides.length; i += 1) {
        if (signal.aborted) throw abortError()
        const slide = slides[i]
        job.phase = 'ocr'
        job.label = `本地 OCR 识别文字（${i + 1} / ${slides.length}）`
        job.progress = { mode: 'determinate', percent: Math.round((i / slides.length) * 55), current: i, total: slides.length, unit: '张', detail: `正在本地识别第 ${i + 1} / ${slides.length} 张 · ${formatTimestamp(slide.timeSeconds)}` }
        const framePath = join(jobDir, 'frames', slide.file)
        const bytes = await readFile(framePath)
        const frameHash = sha256(bytes)
        const cachePath = join(ocrDir, `${slide.id}.json`)
        const cached = await readJsonFile(cachePath, null)
        let result
        if (cached && cached.version === OCR_CACHE_VERSION && cached.frameHash === frameHash && cached.result?.stats) {
          result = cached.result
          ocrCacheHits += 1
        } else {
          result = await this.ocr.recognize(framePath, { signal, width: job.video.width, height: job.video.height, layout: job.video.layout || 'full' })
          await writeJsonAtomic(cachePath, { version: OCR_CACHE_VERSION, frameHash, result, savedAt: nowIso() })
        }
        ocrMap[slide.id] = result
        routes[slide.id] = chooseReviewMode(result, { policy: job.visionPolicy })
        if (routes[slide.id].mode === 'visual') visualCount += 1
        else textCount += 1
        job.progress = {
          mode: 'determinate',
          percent: Math.round(((i + 1) / slides.length) * 55),
          current: i + 1,
          total: slides.length,
          unit: '张',
          detail: `已识别 ${i + 1} / ${slides.length} 张${ocrCacheHits ? `（复用 ${ocrCacheHits} 张缓存）` : ''} · 文字模式 ${textCount} 张，待看图复核 ${visualCount} 张`,
        }
      }
      if (signal.aborted) throw abortError()
      job.modeSummary = { ...goalFromMode(job, { textSlides: textCount, visualSlides: visualCount, ocr: 'Tesseract.js（chi_sim + eng，本地）', ocrCacheHits }) }
      const textFrames = slides.filter((slide) => routes[slide.id]?.mode === 'text').map((slide) => ({ ...slide, ocr: ocrMap[slide.id] }))
      const visualSlides = slides.filter((slide) => routes[slide.id]?.mode === 'visual')
      console.info(`[course-replay-notes] ${job.id}: OCR ${slides.length}, text ${textFrames.length}, visual ${visualSlides.length}, policy ${job.visionPolicy}`)
      await this.persist(job)
      if (signal.aborted) throw abortError()
      const visualReviews = {}
      let visualCacheHits = 0
      if (visualSlides.length) {
        if (!visionModel) throw new Error('没有可用的图表公式复核模型。')
        const attachments = this.ctx.get('attachments')
        if (!attachments?.saveImage) throw new Error('DSH 附件服务当前不可用，无法把需要复核的画面交给视觉模型。')
        for (let i = 0; i < visualSlides.length; i += 1) {
          if (signal.aborted) throw abortError()
          const slide = visualSlides[i]
          job.phase = 'reviewing'
          job.label = `图表公式复核模型正在看图（${i + 1} / ${visualSlides.length}）`
          job.progress = { mode: 'determinate', percent: 55 + Math.round((i / visualSlides.length) * 35), current: i, total: visualSlides.length, unit: '张', detail: `正在复核第 ${i + 1} / ${visualSlides.length} 张 · ${formatTimestamp(slide.timeSeconds)} · ${routes[slide.id]?.reason || ''}` }
          const framePath = join(jobDir, 'frames', slide.file)
          const bytes = await readFile(framePath)
          const frameHash = sha256(bytes)
          const ocr = ocrMap[slide.id]
          const ocrHash = sha256(ocr.rawText)
          const cachePath = join(analysisDir, `${slide.id}.json`)
          const cached = await readJsonFile(cachePath, null)
          if (
            cached &&
            cached.promptVersion === VISION_PROMPT_VERSION &&
            cached.frameHash === frameHash &&
            cached.ocrHash === ocrHash &&
            JSON.stringify(cached.model) === JSON.stringify(modelKey(visionModel)) &&
            cached.data &&
            typeof cached.data === 'object'
          ) {
            visualReviews[slide.id] = cached.data
            visualCacheHits += 1
          } else {
            let image
            try {
              image = await attachments.saveImage({ data: bytes, mediaType: 'image/jpeg', name: `${slide.id}.jpg` })
              visualReviews[slide.id] = await analyzeSlide(this.ctx, {
                ...modelKey(visionModel),
                image,
                slide,
                ocrText: ocr.rawText,
                signal,
                onRetry: () => {
                  job.label = `视觉模型响应较慢，正在重试第 ${slide.index} 张`
                },
              })
            } catch (error) {
              if (isAbort(error, signal)) throw abortError()
              const message = String(error?.message ?? error)
              throw new Error(message.startsWith(`第 ${slide.index} 张`) ? message : `第 ${slide.index} 张画面理解失败：${message}`)
            }
            await writeJsonAtomic(cachePath, { version: 2, promptVersion: VISION_PROMPT_VERSION, frameHash, ocrHash, model: modelKey(visionModel), data: visualReviews[slide.id], savedAt: nowIso() })
          }
          job.progress = { mode: 'determinate', percent: 55 + Math.round(((i + 1) / visualSlides.length) * 35), current: i + 1, total: visualSlides.length, unit: '张', detail: `已复核 ${i + 1} / ${visualSlides.length} 张${visualCacheHits ? `（复用 ${visualCacheHits} 张缓存）` : ''}` }
          await this.persist(job)
        }
      }
      if (signal.aborted) throw abortError()
      job.phase = 'synthesizing'
      job.label = '文字模型正在清理 OCR 输出、去重并生成提纲'
      job.progress = { mode: 'indeterminate', percent: 92, current: slides.length, total: slides.length, unit: '张', detail: `本地 OCR ${slides.length} 张 · 文字模式 ${textFrames.length} 张 · 视觉复核 ${visualSlides.length} 张` }
      const result = await synthesizeOutline(this.ctx, {
        ...modelKey(textModel),
        course: job.course,
        lecture: job.lecture,
        slides,
        ocrFrames: textFrames,
        visualReviews,
        courseInstructions: job.profileInstructions || '',
        profileName: job.profileName || '',
        signal,
        onRetry: (_attempt, error) => {
          job.label = `提纲合成暂时失败，正在重试：${cleanInline(error?.message ?? error, 100)}`
        },
      })
      if (signal.aborted) throw abortError()
      job.phase = 'saving'
      job.label = '正在保存 Markdown'
      job.progress = { mode: 'determinate', percent: 98, current: slides.length, total: slides.length, unit: '张', detail: '正在写入所选工作区的保存文件夹' }
      job.modeSummary = { ...job.modeSummary, textSlides: textFrames.length, visualSlides: Object.keys(visualReviews).length, ocrCacheHits, visualCacheHits, ocrHandoff: 'direct-to-text-model' }
      const markdown = this.buildMarkdown(job, slides, result.markdown)
      await writeFile(join(jobDir, 'note.md'), markdown, 'utf8')
      const outputPath = await this.writeOutput(job, markdown)
      job.outputPath = outputPath
      job.outputRelative = relative(job.outputWorkspacePath, outputPath).replace(/\\/g, '/')
      job.usage = usageLabel(result.usage)
      job.status = 'done'
      job.stage = 'done'
      job.phase = 'done'
      job.label = '提纲已生成'
      job.progress = { mode: 'determinate', percent: 100, current: slides.length, total: slides.length, unit: '张', detail: '已保存 Markdown' }
      job.error = null
      job.completedAt = nowIso()
      await this.persist(job)
      this.notifyAttention(NOTIFY_EVENTS.OUTLINE)
      console.info(`[course-replay-notes] ${job.id}: done, text ${textFrames.length}, visual reviewed ${Object.keys(visualReviews).length}`)
    } catch (error) {
      job.status = 'failed'
      job.stage = 'generate'
      job.phase = 'failed'
      job.label = signal.aborted ? '生成已取消' : '生成未完成'
      job.progress = null
      job.error = serializeError(isAbort(error, signal) ? new Error('已取消生成。可以重新确认画面后再试。') : error)
      await this.persist(job).catch(() => {})
      if (!isAbort(error, signal)) console.error('[course-replay-notes] generation failed:', error?.message || error)
      if (!isAbort(error, signal) && !this.disposed) this.notifyAttention(NOTIFY_EVENTS.OUTLINE)
    } finally {
      if (this.active.get(job.id)?.signal === signal) this.active.delete(job.id)
    }
  }

  buildMarkdown(job, slides, body) {
    const title = job.course && job.lecture ? `${job.course} · ${job.lecture}` : job.course || job.lecture || '课堂回放复习提纲'
    const duration = formatTimestamp(job.video.durationSeconds)
    const generatedAt = nowIso()
    const header = [
      '---',
      `title: ${JSON.stringify(title)}`,
      `course: ${JSON.stringify(job.course || '')}`,
      `lecture: ${JSON.stringify(job.lecture || '')}`,
      `source_video: ${JSON.stringify(job.video.name)}`,
      `duration: ${JSON.stringify(duration)}`,
      `slides_analyzed: ${slides.length}`,
      `course_profile: ${JSON.stringify(job.profileName || '默认通用规则')}`,
      `text_model: ${JSON.stringify(job.models?.text ? `${job.models.text.provider} / ${job.models.text.model}` : '')}`,
      `vision_model: ${JSON.stringify(job.models?.vision ? `${job.models.vision.provider} / ${job.models.vision.model}` : '')}`,
      `ocr_text_slides: ${job.modeSummary?.textSlides ?? 0}`,
      `vision_reviewed_slides: ${job.modeSummary?.visualSlides ?? 0}`,
      ...(job.autoMode ? [`one_click_generated: true`, `classroom_marker_filtered: ${job.detection?.markerFiltered ?? 0}`] : []),
      'scope: "仅依据 PPT 画面，未处理声音"',
      `generated_at: ${JSON.stringify(generatedAt)}`,
      '---',
      '',
      `# ${title}`,
      '',
      '> 仅依据 PPT 画面整理，不包含老师口头讲述。本地 OCR 对文字页的原始输出直接交给文字模型统一清理、去重并汇总，中间不设单独的 OCR 去重调用；图表、公式或图片页由视觉模型复核。来源标记中的编号对应确认页的课件画面，时间为视频时间点。',
      '',
      body.trim(),
      '',
    ].join('\n')
    return header
  }

  async writeOutput(job, markdown) {
    const base = resolve(job.outputWorkspacePath || this.runtimeRootDir)
    const directory = resolve(base, ...String(job.outputDir || this.config.outputDir).split('/'))
    if (directory === base || !directory.startsWith(base + sep)) throw new Error('保存文件夹必须位于所选工作区内。')
    await mkdir(directory, { recursive: true })
    const label = job.course && job.lecture ? `${job.course} ${job.lecture}` : job.course || job.lecture || job.video.name
    const stem = sanitizeFileName(label, '课堂回放')
    const old = job.outputPath && isAbsolute(job.outputPath) ? resolve(job.outputPath) : null
    const oldName = old ? basename(old) : ''
    const sameStem =
      oldName.toLowerCase() === `${stem}-复习提纲.md`.toLowerCase() ||
      new RegExp(`^${stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\(\\d+\\)-复习提纲\\.md$`, 'i').test(oldName)
    const canReuseOld = Boolean(old && old.startsWith(directory + sep) && sameStem)
    let target
    if (canReuseOld) target = old
    else {
      let found = false
      for (let n = 1; n < 1000; n += 1) {
        target = join(directory, `${stem}${n === 1 ? '' : ` (${n})`}-复习提纲.md`)
        if (!existsSync(target)) {
          found = true
          break
        }
      }
      if (!found) throw new Error('保存文件夹里同名笔记过多，请整理后重试或修改讲次名称。')
    }
    const temp = `${target}.${process.pid}.${randomBytes(3).toString('hex')}.tmp`
    await writeFile(temp, markdown, 'utf8')
    await rm(target, { force: true })
    await rename(temp, target)
    return target
  }

  /** Persist the user's in-progress frame selection and naming in the bound runtime workspace. */
  async updateDraft(jobId, input) {
    const job = this.getJobOrThrow(jobId)
    if (job.status !== 'awaiting_confirmation') throw new HttpError(409, '这个任务当前不在画面确认阶段，不能修改草稿。')
    if (Array.isArray(input?.slideIds)) {
      const wanted = new Set(input.slideIds.filter((id) => typeof id === 'string'))
      const available = new Set((job.slides ?? []).map((slide) => slide.id))
      if ([...wanted].some((id) => !available.has(id))) throw new HttpError(400, '草稿中包含不属于这次任务的画面。')
      job.selection = (job.slides ?? []).filter((slide) => wanted.has(slide.id)).map((slide) => slide.id)
    }
    if (typeof input?.course === 'string') job.course = cleanInline(input.course, 100)
    if (typeof input?.lecture === 'string') job.lecture = cleanInline(input.lecture, 100)
    job.draftSaved = true
    await this.persist(job)
    return { ok: true, updatedAt: job.updatedAt }
  }

  async reopen(jobId) {
    const job = this.getJobOrThrow(jobId)
    if (this.active.size > 0) throw new HttpError(409, '已有任务正在处理，请先等待完成或取消。')
    const allowed = job.status === 'done' || (job.status === 'failed' && job.stage === 'generate')
    if (!allowed) throw new HttpError(409, '这个任务当前不能重新编辑。')
    if (!job.slides?.length) throw new HttpError(409, '没有可以重新确认的画面。')
    // Reopening is an explicit user action; only the async extraction needs an alert.
    await this.markAwaitingConfirmation(job, { notify: false })
    return await this.detail(job)
  }

  async retryExtraction(jobId) {
    const job = this.getJobOrThrow(jobId)
    if (this.active.size > 0) throw new HttpError(409, '已有任务正在处理，请先等待完成或取消。')
    if (!(job.status === 'failed' && job.stage === 'extract')) throw new HttpError(409, '这个任务当前不需要重新提取画面。')
    for (const name of ['frames', 'analysis', 'ocr', 'text-cache']) await rm(join(this.jobsDir, job.id, name), { recursive: true, force: true })
    await mkdir(join(this.jobsDir, job.id, 'frames'), { recursive: true })
    Object.assign(job, { status: 'extracting', stage: 'extract', phase: 'probing', label: '正在重新读取视频信息', progress: null, error: null, slides: [], selection: [], outputPath: null, outputRelative: null, models: null, model: null, usage: '', detection: null, modeSummary: null })
    await this.persist(job)
    const controller = new AbortController()
    this.active.set(job.id, controller)
    void this.runExtraction(job, controller.signal)
    return await this.detail(job)
  }

  async cancel(jobId) {
    const job = this.getJobOrThrow(jobId)
    this.active.get(job.id)?.abort()
    return await this.detail(job)
  }

  async deleteJob(jobId, { deleteOutput = false } = {}) {
    const job = this.getJobOrThrow(jobId)
    if (this.active.has(job.id)) throw new HttpError(409, '任务正在运行，请先取消它再删除。')
    this.jobs.delete(job.id)
    await rm(join(this.jobsDir, job.id), { recursive: true, force: true })
    if (deleteOutput && job.outputPath) {
      const out = resolve(job.outputPath)
      const root = resolve(job.outputWorkspacePath || this.runtimeRootDir)
      if (out.startsWith(root + sep) && out.endsWith('.md')) await rm(out, { force: true })
    }
    return { ok: true }
  }
}

async function readJsonBody(req) {
  let total = 0
  const chunks = []
  for await (const chunk of req) {
    total += chunk.length
    if (total > 1_500_000) throw new HttpError(413, '请求内容过大。')
    chunks.push(chunk)
  }
  if (chunks.length === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, '请求格式不是有效的 JSON。')
  }
}

function sendJson(res, status, value) {
  if (res.headersSent) return
  const body = JSON.stringify(value)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store' })
  res.end(body)
}

export function createApiHandler(engine) {
  return async function handle(req, res) {
    try {
      await engine.ready
      const method = String(req.method || 'GET').toUpperCase()
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      let pathname
      try {
        pathname = decodeURIComponent(url.pathname)
      } catch {
        throw new HttpError(400, '网址路径格式不正确。')
      }
      if (pathname === `${API_BASE}/state` && method === 'GET') {
        sendJson(res, 200, await engine.state())
        return
      }
      if (pathname === `${API_BASE}/scan` && method === 'POST') {
        sendJson(res, 200, await engine.scanDirectory((await readJsonBody(req))?.directory))
        return
      }
      if (pathname === `${API_BASE}/settings` && method === 'POST') {
        sendJson(res, 200, await engine.updateSettings(await readJsonBody(req)))
        return
      }
      if (pathname === `${API_BASE}/profiles` && method === 'POST') {
        sendJson(res, 200, await engine.saveProfile(await readJsonBody(req)))
        return
      }
      const profileMatch = pathname.match(/^\/api\/course-replay-notes\/profiles\/([a-z0-9-]+)\/delete$/i)
      if (profileMatch && method === 'POST') {
        await readJsonBody(req)
        sendJson(res, 200, await engine.deleteProfile(profileMatch[1]))
        return
      }
      const markerMatch = pathname.match(/^\/api\/course-replay-notes\/profiles\/([a-z0-9-]+)\/markers\/(calibrate|clear)$/i)
      if (markerMatch && method === 'POST') {
        const body = await readJsonBody(req)
        if (markerMatch[2] === 'calibrate') sendJson(res, 200, await engine.calibrateMarkers(markerMatch[1], body))
        else sendJson(res, 200, await engine.clearMarkers(markerMatch[1]))
        return
      }
      if (pathname === `${API_BASE}/jobs` && method === 'POST') {
        sendJson(res, 200, { ok: true, job: await engine.createJob(await readJsonBody(req)) })
        return
      }
      const mediaMatch = pathname.match(/^\/api\/course-replay-notes\/media\/([a-z0-9-]+)\/(slide-\d{3}\.jpg)$/i)
      if (mediaMatch && method === 'GET') {
        const job = engine.jobs.get(mediaMatch[1])
        const slide = job?.slides?.find((item) => item.file === mediaMatch[2])
        if (!slide) throw new HttpError(404, '画面不存在。')
        try {
          const bytes = await readFile(join(engine.jobsDir, job.id, 'frames', slide.file))
          res.writeHead(200, { 'content-type': 'image/jpeg', 'content-length': bytes.length, 'cache-control': 'private, max-age=3600' })
          res.end(bytes)
        } catch {
          throw new HttpError(404, '画面文件已被清理。')
        }
        return
      }
      const jobMatch = pathname.match(/^\/api\/course-replay-notes\/jobs\/([a-z0-9-]+)(?:\/(generate|reopen|retry|cancel|delete|draft))?$/i)
      if (jobMatch) {
        const id = jobMatch[1]
        const action = jobMatch[2] || ''
        if (!action && method === 'GET') {
          sendJson(res, 200, { ok: true, job: await engine.detail(engine.getJobOrThrow(id)) })
          return
        }
        if (method !== 'POST') throw new HttpError(405, '不支持这个请求方法。')
        const body = await readJsonBody(req)
        if (action === 'generate') return sendJson(res, 200, { ok: true, job: await engine.generate(id, body) })
        if (action === 'reopen') return sendJson(res, 200, { ok: true, job: await engine.reopen(id) })
        if (action === 'retry') return sendJson(res, 200, { ok: true, job: await engine.retryExtraction(id) })
        if (action === 'cancel') return sendJson(res, 200, { ok: true, job: await engine.cancel(id) })
        if (action === 'draft') return sendJson(res, 200, await engine.updateDraft(id, body))
        if (action === 'delete') return sendJson(res, 200, await engine.deleteJob(id, { deleteOutput: body?.deleteOutput === true }))
      }
      throw new HttpError(404, '接口不存在。')
    } catch (error) {
      const status = Number(error?.status) >= 400 && Number(error?.status) < 600 ? Number(error.status) : 500
      const message = status === 500 ? `处理失败：${cleanInline(error?.message ?? error, 900)}` : String(error.message)
      if (status === 500) console.error('[course-replay-notes]', error)
      try {
        sendJson(res, status, { ok: false, message })
      } catch {
        if (!res.headersSent) res.writeHead(500)
        res.end()
      }
    }
  }
}
