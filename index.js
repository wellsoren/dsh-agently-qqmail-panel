/**
 * Agent Mail panel — Host half.
 *
 * `apply` owns nothing global: it freezes the writable bases, builds the CLI
 * runner, the confirmation store and the route table, registers the routes on
 * `ctx.connection.fetch` (which the plugin fiber disposes), and starts the sweep
 * timers inside `ctx.effect`.
 */

import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { CliRunner } from './lib/cli.js'
import { ConfirmStore } from './lib/confirm.js'
import { FileStore } from './lib/files.js'
import { createRouteTable } from './lib/routes.js'
import { MailWatcher } from './lib/watch.js'
import { redact } from './lib/redact.js'

export const name = 'agently-qqmail-panel'

/** Services this plugin needs before it can activate. */
export const inject = ['connection', 'subprocess']

const DEFAULT_RUNTIME_SEGMENT = 'agently-qqmail-panel'

function asPositiveInt(value, fallback, min = 1) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < min) return fallback
  return Math.floor(parsed)
}

function asString(value, fallback) {
  return typeof value === 'string' && value.length > 0 ? value : fallback
}

/**
 * Apply defaults and clamp every configuration field.
 * @param {object} ctx - owning Cordis context.
 * @param {object} raw - the row's `config`.
 * @returns {object} the resolved configuration.
 */
export function resolveConfig(ctx, raw = {}) {
  const dshHome = typeof ctx.dshHomePath === 'function' ? ctx.dshHomePath() : join(homedir(), '.dsh')
  const runtimeDir = asString(raw.runtimeDir, join(dshHome, DEFAULT_RUNTIME_SEGMENT))
  return {
    cliPath: asString(raw.cliPath, ''),
    bundledCli: raw.bundledCli !== false,
    runtimeDir: resolve(runtimeDir),
    uploadsRoot: asString(raw.uploadsRoot, join(resolve(runtimeDir), 'uploads')),
    attachmentDir: asString(raw.attachmentDir, join(resolve(runtimeDir), 'attachments')),
    attachmentQuotaBytes: asPositiveInt(raw.attachmentQuotaBytes, 1_073_741_824, 1024),
    uploadTtlMs: asPositiveInt(raw.uploadTtlMs, 600_000, 1000),
    attachmentRetentionDays: asPositiveInt(raw.attachmentRetentionDays, 7, 1),
    confirmTtlMs: asPositiveInt(raw.confirmTtlMs, 120_000, 5000),
    authTtlMs: asPositiveInt(raw.authTtlMs, 60_000, 5000),
    maxUploadBytes: asPositiveInt(raw.maxUploadBytes, 10_485_760, 1024),
    maxRequestBytes: asPositiveInt(raw.maxRequestBytes, 2_097_152, 1024),
    listPollMs: asPositiveInt(raw.listPollMs, 120_000, 5000),
    listCacheMs: asPositiveInt(raw.listCacheMs, 60_000, 0),
    upstreamRequestsPerMinute: asPositiveInt(raw.upstreamRequestsPerMinute, 8),
    upstreamRequestsPerHour: asPositiveInt(raw.upstreamRequestsPerHour, 80),
    upstreamMaxWaitMs: asPositiveInt(raw.upstreamMaxWaitMs, 15_000, 1000),
    doctorCacheMs: asPositiveInt(raw.doctorCacheMs, 30_000, 0),
    countsCacheMs: asPositiveInt(raw.countsCacheMs, 600_000, 0),
    unreadCounts: raw.unreadCounts !== false && raw.folderCounts !== false,
    // A `+watch` process keeps long-polling the mail service; measured at a
    // few requests per minute it can consume most of the 200/hour account
    // budget. Read mail first: the watcher is opt-in.
    watch: raw.watch === true,
    watchBufferSize: asPositiveInt(raw.watchBufferSize, 50, 1),
    watchReconnectMax: asPositiveInt(raw.watchReconnectMax, 6, 0),
    unreadPollMs: asPositiveInt(raw.unreadPollMs, 60_000, 5000),
    unreadBadge: raw.unreadBadge === true,
    allowGlobalInstall: raw.allowGlobalInstall === true,
    allowSkillInstall: raw.allowSkillInstall === true,
    customSkillDirs: Array.isArray(raw.customSkillDirs)
      ? raw.customSkillDirs.filter((entry) => typeof entry === 'string' && entry.length > 0)
      : [],
  }
}

/** Locate `npm-cli.js` inside the running Node installation. */
function resolveNpmCli(binName) {
  const execDir = dirname(process.execPath)
  const candidates = [
    resolve(execDir, '..', 'lib', 'node_modules', 'npm', 'bin', binName),
    resolve(execDir, '..', 'node_modules', 'npm', 'bin', binName),
    resolve(execDir, 'node_modules', 'npm', 'bin', binName),
    ...(typeof process.env.npm_config_prefix === 'string' && process.env.npm_config_prefix.length > 0
      ? [
          resolve(process.env.npm_config_prefix, 'lib', 'node_modules', 'npm', 'bin', binName),
          resolve(process.env.npm_config_prefix, 'node_modules', 'npm', 'bin', binName),
        ]
      : []),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return undefined
}

/**
 * Build the environment facts the routes need without handing them absolute
 * paths: only `doctor` sees a label, never a location.
 */
function buildEnvironment() {
  const agentsHome = asString(process.env.AGENTS_HOME, join(homedir(), '.agents'))
  return {
    projectRoot: process.cwd(),
    dshHome: join(homedir(), '.dsh'),
    agentsHome,
    resolveNpm: () => resolveNpmCli('npm-cli.js'),
    resolveNpx: () => resolveNpmCli('npx-cli.js'),
  }
}

/**
 * Host entry point.
 * @param {object} ctx - Cordis context.
 * @param {object} [rawConfig] - the row's configuration.
 * @returns {Promise<void>} resolves once routes and timers are registered.
 */
export async function apply(ctx, rawConfig) {
  const config = resolveConfig(ctx, rawConfig)
  const logger = ctx.logger ?? console

  const cli = new CliRunner({ ctx, config, logger })
  const files = new FileStore({ config, logger })
  const confirm = new ConfirmStore()
  // The store's TTLs follow the configured bounds.
  confirm.setTtls?.({ confirmTtlMs: config.confirmTtlMs, authTtlMs: config.authTtlMs })

  await files.init()

  const watcher = new MailWatcher({ ctx, config, cli, logger })
  const environment = buildEnvironment()
  environment.dshHome = typeof ctx.dshHomePath === 'function' ? ctx.dshHomePath() : environment.dshHome

  const table = createRouteTable({ ctx, config, cli, files, confirm, logger, environment, watcher })

  // A new message invalidates that folder's cached page and the unread counts:
  // a ten-minute counts cache would otherwise keep serving the old badge.
  watcher.onEvent = (event) => {
    table.cache.invalidateTag(`dir:${event.dir}`)
    table.cache.invalidateTag('counts')
  }

  for (const route of table.routes) {
    ctx.connection.fetch.register({
      path: route.path,
      methods: route.methods,
      requestBody: route.requestBody,
      fetch: route.fetch,
    })
  }

  // Always-on by default: a panel that only listens while open could not show an
  // unread dot, and the stream costs nothing while the mailbox is quiet.
  watcher.start()

  // Startup sweep: leftover staging directories and stale download sandboxes.
  void (async () => {
    try {
      const swept = await files.sweepOnStart()
      if (swept.uploads > 0 || swept.sandboxes > 0) {
        logger.info?.(`agently-qqmail-panel: swept ${swept.uploads} staging and ${swept.sandboxes} sandbox directories`)
      }
      await files.enforceQuota()
    } catch (error) {
      logger.warn?.(`agently-qqmail-panel: startup sweep failed: ${redact(error instanceof Error ? error.message : String(error))}`)
    }
  })()

  ctx.effect(() => {
    const timer = setInterval(() => {
      try {
        confirm.sweep()
        files.sweepUploads()
      } catch (error) {
        logger.warn?.(`agently-qqmail-panel: sweep failed: ${redact(error instanceof Error ? error.message : String(error))}`)
      }
    }, 60_000)
    timer.unref?.()
    return () => {
      clearInterval(timer)
      confirm.clear()
      watcher.dispose()
      const login = table.loginState
      if (login.controller !== undefined) login.controller.abort()
      login.handle?.terminate?.()
    }
  }, 'agently-qqmail-panel: sweeps and teardown')

  logger.info?.(
    `agently-qqmail-panel: ${table.routes.length} routes registered (cli source: ${cli.location().source})`,
  )
}

export default { apply, inject, name }
