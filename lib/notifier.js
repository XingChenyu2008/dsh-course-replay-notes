/**
 * Windows taskbar attention reminder for the course replay notes plugin.
 *
 * The bundled helper is dsh-taskbar-dot 0.2.3 (MIT). It paints the blue dot
 * through ITaskbarList3 and synthesizes the short tone without adding a tool,
 * prompt text, or model tokens. Because the plugin source can live in a
 * Low-integrity DSH workspace, the helper is hash-deployed to LocalAppData
 * before it is spawned; a Low-IL child gets E_ACCESSDENIED from the taskbar.
 * The helper runs only while an alert is visible and exits when cleared or
 * focused.
 */
import { spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const NOTIFY_EVENTS = Object.freeze({
  CONFIRMATION: 'confirmation',
  OUTLINE: 'outline',
})

export const NOTIFY_SOUNDS = Object.freeze(['off', 'tick', 'blip', 'chime', 'pop', 'soft'])
export const DEFAULT_NOTIFY_SETTINGS = Object.freeze({
  enabled: true,
  size: 3,
  sound: 'chime',
  windowTitle: 'DeepSeek Harness',
})
export const TASKBAR_HELPER_PATH = fileURLToPath(new URL('../assets/taskbar-dot/TaskbarDot.exe', import.meta.url))

export function taskbarHelperBinDir(env = process.env) {
  const local = env?.LOCALAPPDATA
  return typeof local === 'string' && local.trim()
    ? join(local, 'DSH', 'course-replay-notes', 'bin')
    : null
}

/** Copy the helper out of the (possibly Low-IL) workspace into LocalAppData. */
export function deployTaskbarHelper({ sourcePath = TASKBAR_HELPER_PATH, env = process.env } = {}) {
  const dir = taskbarHelperBinDir(env)
  if (!dir) return sourcePath
  const content = readFileSync(sourcePath)
  const digest = createHash('sha256').update(content).digest('hex')
  mkdirSync(dir, { recursive: true })
  const target = join(dir, `TaskbarDot-${digest}.exe`)
  if (existsSync(target) && readFileSync(target).equals(content)) return target
  const temp = `${target}.${process.pid}.${randomUUID()}.tmp`
  try {
    writeFileSync(temp, content)
    rmSync(target, { force: true })
    renameSync(temp, target)
  } finally {
    rmSync(temp, { force: true })
  }
  return target
}

/** dsh-taskbar-dot stores its settings in %LOCALAPPDATA%\\DSH\\taskbar-dot. */
export function taskbarDotSettingsPath(env = process.env) {
  const local = env?.LOCALAPPDATA
  return typeof local === 'string' && local.trim()
    ? join(local, 'DSH', 'taskbar-dot', 'settings.json')
    : null
}

export function normalizeNotifySettings(raw, defaults = DEFAULT_NOTIFY_SETTINGS) {
  const input = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const size = typeof input.size === 'number' || (typeof input.size === 'string' && input.size.trim())
    ? Number(input.size)
    : NaN
  return {
    enabled: typeof input.enabled === 'boolean' ? input.enabled : defaults.enabled,
    size: Number.isFinite(size) ? Math.max(1, Math.min(5, Math.round(size))) : defaults.size,
    sound: NOTIFY_SOUNDS.includes(input.sound) ? input.sound : defaults.sound,
    windowTitle: typeof input.windowTitle === 'string' && input.windowTitle.trim() ? input.windowTitle.trim() : defaults.windowTitle,
  }
}

/** Missing or malformed optional taskbar-dot settings fall back to its defaults. */
export function readNotifySettings(settingsPath = null) {
  if (!settingsPath) return { ...DEFAULT_NOTIFY_SETTINGS }
  try {
    return normalizeNotifySettings(JSON.parse(readFileSync(settingsPath, 'utf8')))
  } catch (error) {
    if (error?.code === 'ENOENT' || error instanceof SyntaxError) return { ...DEFAULT_NOTIFY_SETTINGS }
    throw error
  }
}

export class TaskbarNotifier {
  constructor(options = {}) {
    this.platform = options.platform ?? process.platform
    this.env = options.env ?? process.env
    this.helperPath = options.helperPath ?? null
    this.helperSourcePath = options.helperSourcePath ?? TASKBAR_HELPER_PATH
    this.helperExists = options.helperExists ?? ((helperPath) => existsSync(helperPath))
    this.settingsPath = options.settingsPath ?? taskbarDotSettingsPath(this.env)
    this.spawn = options.spawn ?? spawn
    this.ownerPath = options.ownerPath ?? process.execPath
    this.preferredPid = options.preferredPid ?? process.ppid
    this.log = options.log ?? ((message, error) => {
      if (error == null) console.warn(message)
      else console.warn(message, error?.message ?? String(error))
    })
    this.active = null
    this.pending = Promise.resolve()
    this.disposed = false
    this.missingLogged = false
  }

  warn(message, error) {
    try {
      this.log(`[course-replay-notes] ${message}`, error)
    } catch {
      // A logging failure must never block extraction or generation.
    }
  }

  enqueue(task) {
    const result = this.pending.then(task).catch((error) => {
      this.warn('任务栏提醒发送失败：', error)
    })
    this.pending = result
    return result
  }

  async clear() {
    const run = this.active
    if (!run) return
    this.active = null
    try {
      run.proc.stdin?.end?.()
    } catch (error) {
      this.warn('无法结束旧的提醒进程：', error)
    }
    await run.done
  }

  startHelper(settings, kind, helperPath) {
    let proc
    try {
      proc = this.spawn(helperPath, [
        'managed',
        `title=${settings.windowTitle}`,
        `size=${settings.size}`,
        `sound=${settings.sound}`,
        `owner=${this.ownerPath}`,
        `preferredpid=${this.preferredPid}`,
      ], { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] })
    } catch (error) {
      this.warn('无法启动任务栏提醒：', error)
      return null
    }
    if (!proc || typeof proc.once !== 'function') {
      this.warn('任务栏提醒进程没有正常启动。')
      return null
    }
    const run = { proc, kind, done: null }
    run.done = new Promise((resolve) => {
      let settled = false
      const finish = (error) => {
        if (settled) return
        settled = true
        resolve(error)
      }
      proc.once('error', (error) => finish(error))
      proc.once('close', (code, signal) => {
        finish(code === 0 ? null : new Error(`任务栏提醒 helper 退出（${signal || code}）`))
      })
    })
    proc.stdin?.on?.('error', (error) => {
      if (error?.code !== 'EPIPE') this.warn('任务栏提醒 helper 输入失败：', error)
    })
    proc.unref?.()
    void run.done.then((error) => {
      if (this.active === run) this.active = null
      if (error) this.warn('任务栏提醒未完成：', error)
    })
    return run
  }

  /** Show the same background dot/tone as dsh-taskbar-dot; failures never reach the job. */
  notify(kind = NOTIFY_EVENTS.OUTLINE) {
    return this.enqueue(async () => {
      if (this.disposed || this.platform !== 'win32') return
      let settings
      try {
        settings = readNotifySettings(this.settingsPath)
      } catch (error) {
        this.warn('无法读取 dsh-taskbar-dot 设置，改用默认值：', error)
        settings = { ...DEFAULT_NOTIFY_SETTINGS }
      }
      if (!settings.enabled) {
        await this.clear()
        return
      }
      if (!this.helperPath) {
        try {
          this.helperPath = deployTaskbarHelper({ sourcePath: this.helperSourcePath, env: this.env })
        } catch (error) {
          this.warn('无法将任务栏提醒 helper 部署到 LocalAppData，改用包内副本：', error)
          this.helperPath = this.helperSourcePath
        }
      }
      if (!this.helperExists(this.helperPath)) {
        await this.clear()
        if (!this.missingLogged) {
          this.missingLogged = true
          this.warn(`未找到任务栏提醒 helper：${this.helperPath}`)
        }
        return
      }
      await this.clear()
      if (this.disposed) return
      this.active = this.startHelper(settings, kind, this.helperPath)
    })
  }

  dispose() {
    if (this.disposed) return this.pending
    this.disposed = true
    return this.enqueue(() => this.clear())
  }
}
