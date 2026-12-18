import { isAbsolute, join, resolve } from 'node:path'
import { homedir } from 'node:os'
import { randomBytes } from 'node:crypto'

export const DEFAULT_OUTPUT_DIR = '课程笔记'
export const CONFIG_VERSION = 5
export const SUGGESTED_VIDEO_FOLDER = join(homedir(), 'Downloads')
export const VISION_POLICIES = ['auto', 'all', 'text']

export function configError(message) {
  const error = new Error(message)
  error.status = 400
  return error
}

export function cleanInline(value, maxLength = 100) {
  return String(value ?? '')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

export function normalizeOutputDir(value, { allowDefault = true } = {}) {
  if (typeof value !== 'string') throw configError('保存文件夹格式不正确。')
  const raw = value.trim().replace(/\\/g, '/')
  if (!raw) {
    if (allowDefault) return DEFAULT_OUTPUT_DIR
    throw configError('请填写工作区内的保存文件夹。')
  }
  if (raw.includes('\u0000') || raw.length > 180) throw configError('保存文件夹名称过长或包含无效字符。')
  if (/^[a-zA-Z]:/.test(raw) || raw.startsWith('/') || isAbsolute(raw)) {
    throw configError('请填写工作区内的相对文件夹，例如“课程笔记/军事理论”。')
  }
  const parts = raw.split('/').filter((part) => part && part !== '.')
  if (parts.length === 0 || parts.some((part) => part === '..')) {
    throw configError('保存文件夹必须位于所选工作区内，不能使用“..”跳出工作区。')
  }
  if (
    parts.some(
      (part) =>
        /[<>:"|?*\u0000-\u001f]/.test(part) ||
        /[. ]$/.test(part) ||
        /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),
    )
  ) {
    throw configError('保存文件夹包含 Windows 不支持的字符、保留设备名，或以句点、空格结尾。')
  }
  if (parts[0].toLowerCase() === '.course-replay-notes') {
    throw configError('这个文件夹名由插件内部使用，请换一个保存文件夹。')
  }
  return parts.join('/')
}

export function sanitizeFileName(value, fallback = '课堂回放') {
  let name = cleanInline(value, 180)
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim()
  if (!name) name = fallback
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name)) name = `${name}-笔记`
  return name.slice(0, 110).trim() || fallback
}

export function normalizeModelPreference(input) {
  if (input === null || input === undefined || input === 'auto' || input === '') return null
  if (typeof input !== 'object' || Array.isArray(input)) throw configError('模型选择格式不正确。')
  const provider = cleanInline(input.provider, 100)
  const model = cleanInline(input.model, 160)
  if (!provider || !model) throw configError('模型选择缺少 provider 或 model。')
  const result = { provider, model }
  const effort = cleanInline(input.reasoningEffort, 80)
  if (effort) result.reasoningEffort = effort
  return result
}

export function normalizeCourseKey(value) {
  return cleanInline(value, 100).toLocaleLowerCase('zh-CN').replace(/[\s·・\-—_]+/g, '')
}

export function seededProfiles(workspacePath) {
  return [
    {
      id: 'profile-military-theory',
      course: '军事理论',
      aliases: [],
      workspacePath,
      folder: `${DEFAULT_OUTPUT_DIR}/军事理论`,
      visionPolicy: 'auto',
      instructions:
        '本课程优先保留课件画面上明确出现的思考题、复习题、讨论题或类似设问，尽量保留题目原文，并在确有这类题目时集中呈现。只有当提供的素材中确实出现此类可见题目时，才设置“思考题与复习题”相关栏目；如果没有，绝不设置该栏目，不写“无思考题”，也不要把普通陈述句改写成思考题。其余内容照常简洁整理。',
      enabled: true,
      builtin: true,
      autoGenerate: true,
      markerSetId: 'profile-military-theory',
    },
    {
      id: 'profile-situation-policy',
      course: '形势与政策',
      aliases: ['形式与政策'],
      workspacePath,
      folder: `${DEFAULT_OUTPUT_DIR}/形势与政策`,
      visionPolicy: 'auto',
      instructions: '按通用规则整理，不作额外重点倾斜，不设固定特殊栏目。',
      enabled: true,
      builtin: true,
      autoGenerate: false,
      markerSetId: null,
    },
  ]
}

export function defaultConfig(workspacePath) {
  return {
    version: CONFIG_VERSION,
    runtimeWorkspace: workspacePath,
    defaultOutputWorkspace: workspacePath,
    outputDir: DEFAULT_OUTPUT_DIR,
    models: { text: null, vision: null },
    profiles: seededProfiles(workspacePath),
    lastCourseId: 'profile-military-theory',
    defaultVideoFolder: SUGGESTED_VIDEO_FOLDER,
  }
}

function cleanAliases(value) {
  return [...new Set((Array.isArray(value) ? value : []).map((item) => cleanInline(item, 80)).filter(Boolean))].slice(0, 12)
}

/**
 * Validate one profile. `workspaces` is the live DSH registry and
 * `existingId` distinguishes an update from a new entry.
 */
export function normalizeProfileInput(input, { workspaces, existingId, profiles = [] }) {
  if (!input || typeof input !== 'object') throw configError('课程方案格式不正确。')
  const course = cleanInline(input.course, 80)
  if (!course) throw configError('请填写课程名称。')
  const workspacePath = resolve(String(input.workspacePath || ''))
  const workspace = workspaces.find((item) => item.path.toLowerCase() === workspacePath.toLowerCase())
  if (!workspace) throw configError('请为该课程选择 DSH 中已注册的工作区。')
  const folder = normalizeOutputDir(input.folder, { allowDefault: false })
  const visionPolicy = VISION_POLICIES.includes(input.visionPolicy) ? input.visionPolicy : 'auto'
  const instructions = String(input.instructions ?? '').replace(/\r\n?/g, '\n').trim().slice(0, 8000)
  const aliases = cleanAliases(input.aliases)
  const key = normalizeCourseKey(course)
  const aliasKeys = aliases.map(normalizeCourseKey)
  for (const other of profiles) {
    if (other.id === existingId) continue
    const otherKeys = [other.course, ...(other.aliases ?? [])].map(normalizeCourseKey)
    if (otherKeys.includes(key) || aliasKeys.some((alias) => otherKeys.includes(alias))) {
      throw configError(`课程名称或别名与已有方案「${other.course}」重复。`)
    }
  }
  const id = existingId || `profile-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`
  return {
    id,
    course,
    aliases,
    workspacePath: workspace.path,
    folder,
    visionPolicy,
    instructions,
    enabled: input.enabled !== false,
    builtin: false,
  }
}
