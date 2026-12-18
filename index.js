import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { API_BASE, NotesEngine, createApiHandler } from './lib/engine.js'
import { resolveFfmpeg } from './lib/ffmpeg.js'

export const name = 'dsh-course-replay-notes'
// Workspace discovery must already be live when this plugin initializes.
// Without this dependency the registry can briefly be absent during a cold
// Desktop start, which previously made the profile directory look like the
// only workspace and caused saved course profiles to be discarded.
export const inject = ['webServer', 'workspaceRegistry']
const pluginDir = resolve(dirname(fileURLToPath(import.meta.url)))

/**
 * DSH is workspace-oriented: the durable registry is ordered with the active
 * workspace first. `workingDirectory.defaultDirectory` is the profile's
 * fallback directory, not the user's workspace, so never use it as the output
 * root when a registered workspace is available.
 */
function resolveWorkspaceRoot(ctx) {
  try {
    const workspaces = ctx.get('workspaceRegistry')?.list?.() ?? []
    if (Array.isArray(workspaces) && workspaces.length > 0) {
      const cwd = resolve(process.cwd()).toLowerCase()
      const current = workspaces.find((workspace) => workspace?.path && resolve(workspace.path).toLowerCase() === cwd)
      const chosen = current || workspaces.find((workspace) => workspace?.path)
      if (chosen?.path) return resolve(chosen.path)
    }
  } catch {
    // Fall through to the runtime's working-directory service.
  }
  return resolve(ctx.get('workingDirectory')?.defaultDirectory || process.cwd())
}

/**
 * Host half of the course replay notes bundle. It owns local video extraction,
 * OCR/text cleanup routing, the review queue, two-model calls through DSH, and
 * Markdown persistence. Configuration lives alongside this installed package;
 * job artifacts live in the selected runtime workspace.
 */
export function apply(ctx) {
  const server = ctx.get('webServer')
  if (!server?.register) return
  const rootDir = resolveWorkspaceRoot(ctx)
  const engine = new NotesEngine(ctx, { rootDir, pluginDir, ffmpeg: resolveFfmpeg() })
  const handler = createApiHandler(engine)
  ctx.effect(() => {
    let disposeRoute
    try {
      disposeRoute = server.register({ kind: 'prefix', path: API_BASE, handler })
    } catch (error) {
      console.error('[course-replay-notes] failed to register API route', error)
    }
    return () => {
      engine.dispose()
      try {
        disposeRoute?.()
      } catch {
        // Route may already have been removed by the web server teardown.
      }
    }
  }, 'dsh-course-replay-notes: local API and workers')
}
