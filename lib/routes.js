/**
 * The `/api/agently-qqmail-panel/*` route table.
 *
 * Every handler answers "who may call this" before "what does it do": the routes
 * are registered through `ctx.connection.fetch`, so the host's Host/Origin fence
 * and authentication have already run and a non-owner peer is rejected before
 * this module is reached. Nothing from the browser is trusted — ids, folder
 * names, dates, formats, and file names are all re-validated here.
 */

import { createHash, randomUUID } from 'node:crypto'
import { createReadStream, statSync } from 'node:fs'
import { lstat, readFile, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { CliError, TIMEOUTS } from './cli.js'
import { ACTION_BODY_FORMATS, digestOf } from './confirm.js'
import { BodyRenderError, buildSrcDoc, renderMarkdownBody, renderPlainBody, sanitizeMessageHtml } from './sanitize.js'
import { FileStoreError, displayFileName, removeTempFile, sanitizeFileName } from './files.js'
import { redact, redactTail } from './redact.js'

/** URL prefix owned by this plugin; `path` must carry the `/api` prefix. */
export const ROUTE_PREFIX = '/api/agently-qqmail-panel'

/** Allowed folder identifiers. */
const DIRS = new Set(['inbox', 'sent', 'trash', 'spam'])
/** Allowed search scopes. */
const SEARCH_SCOPES = new Set(['SEARCH_IN_ALL', 'SEARCH_IN_SUBJECT', 'SEARCH_IN_CONTENT'])
/** The only accepted destructive-confirmation phrase. */
export const DELETE_ALL_PHRASE = 'DELETE ALL'
/** Body formats accepted on the wire for write payloads (upper case). */
const WIRE_FORMATS = new Set(['PLAIN', 'HTML', 'MARKDOWN'])
/** Identifier shape accepted for message and attachment ids. */
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/
/** Message id must keep its CLI prefix so a bare word cannot reach the CLI. */
const MESSAGE_ID_PATTERN = /^msg_[A-Za-z0-9_-]{1,120}$/
/** Attachment id must keep its CLI prefix when it is a normal attachment. */
const ATTACHMENT_ID_PATTERN = /^att_[A-Za-z0-9_-]{1,120}$/
/** Maximum recipients accepted in one write payload. */
const MAX_RECIPIENTS = 100
/** Package and pinned version installed by the optional global install. */
const CLI_PACKAGE = '@tencent-qqmail/agently-cli'
const CLI_PACKAGE_VERSION = '1.0.18'
/** Pinned version of the skills installer used by the optional skill install. */
const SKILLS_CLI_VERSION = '3.0.5'
/** Where the agent-side skill may live, lowest rank first. */
const SKILL_ROOT_DEFS = [
  { rank: 100, label: 'projectDsh' },
  { rank: 200, label: 'projectAgents' },
  { rank: 400, label: 'dshHome' },
  { rank: 500, label: 'agentsHome' },
]

const EMAIL_PATTERN = /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]{2,}$/

/** A failure with an HTTP shape. */
export class ApiError extends Error {
  constructor(status, code, message, options = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.detail = options.detail ?? ''
    this.retryAfter = options.retryAfter
  }
}

export function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...extraHeaders,
    },
  })
}

export function errorResponse(error) {
  const normalized = normalizeError(error)
  const headers = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
  if (normalized.retryAfter !== undefined) headers['retry-after'] = String(normalized.retryAfter)
  return jsonResponse(
    {
      ok: false,
      error: {
        code: normalized.code,
        message: redact(normalized.message),
        ...(normalized.detail.length > 0 ? { detail: redact(normalized.detail) } : {}),
        ...(normalized.retryable === true ? { retryable: true } : {}),
      },
    },
    normalized.status,
    headers,
  )
}

function normalizeError(error) {
  if (error instanceof ApiError) {
    return { status: error.status, code: error.code, message: error.message, detail: error.detail, retryAfter: error.retryAfter }
  }
  if (error instanceof CliError) {
    return {
      status: error.httpStatus,
      code: error.type,
      message: error.message,
      detail: error.detail,
      retryable: error.retryable,
      retryAfter: error.retryAfter,
    }
  }
  if (error instanceof FileStoreError) {
    return { status: error.status, code: error.code, message: error.message, detail: '' }
  }
  if (error instanceof BodyRenderError) {
    return {
      status: 413,
      code: error.code,
      message: 'the mail body could not be rendered safely',
      detail: '',
    }
  }
  return {
    status: 500,
    code: 'internal',
    message: error instanceof Error ? error.message : 'internal error',
    detail: error instanceof Error ? redact(String(error.stack ?? '')) : '',
  }
}

/** Fixed-window counters, per bucket, held in process memory. */
export class RateLimiter {
  constructor(now = Date.now) {
    this.now = now
    this.hits = new Map()
  }

  /**
   * @param {string} bucket - bucket name.
   * @param {number} limit - allowed hits per window.
   * @param {number} windowMs - window length.
   * @returns {{allowed: boolean, retryAfter?: number}} the decision.
   */
  hit(bucket, limit, windowMs) {
    const now = this.now()
    const windowStart = now - windowMs
    const entries = (this.hits.get(bucket) ?? []).filter((stamp) => stamp > windowStart)
    if (entries.length >= limit) {
      const oldest = entries[0] ?? now
      const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
      this.hits.set(bucket, entries)
      return { allowed: false, retryAfter }
    }
    entries.push(now)
    this.hits.set(bucket, entries)
    return { allowed: true }
  }
}

/** A small TTL cache with tag invalidation and single-flight loading. */
export class ReadCache {
  constructor(now = Date.now) {
    this.now = now
    this.entries = new Map()
    this.loading = new Map()
  }

  get(key) {
    const entry = this.entries.get(key)
    if (entry === undefined) return undefined
    if (entry.expiresAt <= this.now()) {
      this.entries.delete(key)
      return undefined
    }
    return entry.value
  }

  set(key, value, ttlMs, tag) {
    if (ttlMs > 0) this.entries.set(key, { value, expiresAt: this.now() + ttlMs, tag })
    return value
  }

  invalidateTag(tag) {
    for (const [key, entry] of this.entries) if (entry.tag === tag) this.entries.delete(key)
  }

  clear() {
    this.entries.clear()
  }

  async load(key, ttlMs, tag, loader) {
    const cached = this.get(key)
    if (cached !== undefined) return cached
    const pending = this.loading.get(key)
    if (pending !== undefined) return pending
    const promise = (async () => {
      try {
        return this.set(key, await loader(), ttlMs, tag)
      } finally {
        this.loading.delete(key)
      }
    })()
    this.loading.set(key, promise)
    return promise
  }
}

function validMessageId(value) {
  return typeof value === 'string' && MESSAGE_ID_PATTERN.test(value)
}

function validAttachmentId(value) {
  return typeof value === 'string' && (ATTACHMENT_ID_PATTERN.test(value) || ID_PATTERN.test(value))
}

function assertAddresses(list, field) {
  const normalized = Array.isArray(list) ? list : list === undefined || list === null ? [] : [list]
  const cleaned = []
  const seen = new Set()
  for (const entry of normalized) {
    if (typeof entry !== 'string') throw new ApiError(400, 'address_invalid', `${field} must contain strings`)
    const address = entry.trim().toLowerCase()
    if (address.length === 0) continue
    if (!EMAIL_PATTERN.test(address)) throw new ApiError(400, 'address_invalid', `${field} has an invalid address`)
    if (seen.has(address)) continue
    seen.add(address)
    cleaned.push(address)
  }
  if (cleaned.length === 0) throw new ApiError(400, 'address_required', `${field} needs at least one address`)
  if (cleaned.length > MAX_RECIPIENTS) throw new ApiError(400, 'address_too_many', `at most ${MAX_RECIPIENTS} addresses are accepted`)
  return cleaned
}

function assertOptionalAddresses(list, field) {
  if (list === undefined || list === null) return []
  const normalized = Array.isArray(list) ? list : [list]
  const cleaned = []
  const seen = new Set()
  for (const entry of normalized) {
    if (typeof entry !== 'string') throw new ApiError(400, 'address_invalid', `${field} must contain strings`)
    const address = entry.trim().toLowerCase()
    if (address.length === 0) continue
    if (!EMAIL_PATTERN.test(address)) throw new ApiError(400, 'address_invalid', `${field} has an invalid address`)
    if (seen.has(address)) continue
    seen.add(address)
    cleaned.push(address)
  }
  if (cleaned.length > MAX_RECIPIENTS) throw new ApiError(400, 'address_too_many', `at most ${MAX_RECIPIENTS} addresses are accepted`)
  return cleaned
}

/**
 * Validate an ISO 8601 timestamp and normalize it to UTC.
 * The CLI silently ignores a malformed `--after`, so this is the only thing
 * standing between the caller and an unfiltered listing.
 */
function assertIsoDate(value, field) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') throw new ApiError(400, 'date_invalid', `${field} must be an ISO 8601 string`)
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  if (match === null) throw new ApiError(400, 'date_invalid', `${field} must start with a calendar date`)
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const probe = new Date(Date.UTC(year, month - 1, day))
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    throw new ApiError(400, 'date_invalid', `${field} is not a real calendar date`)
  }
  const parsed = new Date(value)
  if (Number.isNaN(parsed.getTime())) throw new ApiError(400, 'date_invalid', `${field} is not a valid ISO 8601 date`)
  return parsed.toISOString()
}

function assertDir(value) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || !DIRS.has(value)) throw new ApiError(400, 'dir_invalid', 'unknown folder')
  return value
}

function assertLimit(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 50) {
    throw new ApiError(400, 'limit_invalid', 'limit must be an integer between 1 and 50')
  }
  return parsed
}

function assertCursor(value) {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string' || value.length > 2048 || /\s/.test(value)) {
    throw new ApiError(400, 'cursor_invalid', 'cursor is malformed')
  }
  return value
}

function assertBool(value) {
  if (value === undefined || value === null || value === '') return undefined
  if (value === 'true' || value === true || value === '1') return true
  if (value === 'false' || value === false || value === '0') return false
  throw new ApiError(400, 'flag_invalid', 'boolean parameter is malformed')
}

function wireToCliFormat(format) {
  switch (format) {
    case 'HTML':
      return 'html'
    case 'MARKDOWN':
      return 'markdown'
    default:
      return 'plain'
  }
}

function extensionForFormat(format) {
  switch (format) {
    case 'HTML':
      return 'html'
    case 'MARKDOWN':
      return 'md'
    default:
      return 'txt'
  }
}

function assertWireFormat(value, action) {
  const format = typeof value === 'string' && value.length > 0 ? value.toUpperCase() : 'PLAIN'
  if (!WIRE_FORMATS.has(format)) throw new ApiError(400, 'format_invalid', 'unknown body format')
  const allowed = ACTION_BODY_FORMATS[action] ?? ['plain']
  if (!allowed.includes(format.toLowerCase())) {
    throw new ApiError(400, 'format_invalid', `${action} does not accept ${format} bodies`)
  }
  return format
}

async function readJson(request, maxBytes) {
  const declared = request.headers.get('content-length')
  if (declared !== null && Number(declared) > maxBytes) {
    throw new ApiError(413, 'body_too_large', 'request body is too large')
  }
  let text
  try {
    text = await request.text()
  } catch {
    throw new ApiError(400, 'body_unreadable', 'request body could not be read')
  }
  if (Buffer.byteLength(text, 'utf8') > maxBytes) {
    throw new ApiError(413, 'body_too_large', 'request body is too large')
  }
  if (text.trim().length === 0) return {}
  try {
    const parsed = JSON.parse(text)
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('not an object')
    return parsed
  } catch {
    throw new ApiError(400, 'body_invalid', 'request body must be a JSON object')
  }
}

function sha256(value) {
  return createHash('sha256').update(value, 'utf8').digest('hex')
}

function bodyPreview(text, limit = 160) {
  const flat = String(text ?? '').replace(/\s+/g, ' ').trim()
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat
}

function parseVersionTuple(text) {
  const match = /(\d+)\.(\d+)\.(\d+)/.exec(String(text ?? ''))
  if (match === null) return undefined
  return [Number(match[1]), Number(match[2]), Number(match[3])]
}

function isNewer(latest, current) {
  const left = parseVersionTuple(latest)
  const right = parseVersionTuple(current)
  if (left === undefined || right === undefined) return false
  for (let index = 0; index < 3; index += 1) {
    if (left[index] > right[index]) return true
    if (left[index] < right[index]) return false
  }
  return false
}

function percentEncode(name) {
  return encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`)
}

export function confirmRejection(reason) {
  switch (reason) {
    case 'expired':
      return new ApiError(409, 'confirm_expired', 'the review expired; review the action again')
    case 'mismatch':
      return new ApiError(409, 'confirm_mismatch', 'the request no longer matches what was reviewed')
    case 'invalid':
      return new ApiError(409, 'confirm_invalid', 'the confirmation token is malformed')
    default:
      return new ApiError(409, 'confirm_unknown', 'the review is no longer valid; review the action again')
  }
}

/**
 * Build the plugin's route table.
 * @param {object} deps - resolved collaborators.
 * @returns {{routes: Array<object>, cache: ReadCache, subjects: Map<string,string>, loginState: object}} the table.
 */
export function createRouteTable(deps) {
  const { config, cli, files, confirm, logger, environment, watcher } = deps
  const cache = new ReadCache()
  const limiter = new RateLimiter()
  /** @type {Map<string, string>} message id to subject, from list and search responses. */
  const subjects = new Map()
  /** @type {Map<string, Promise<Response>>} digest to the in-flight execution. */
  const inflight = new Map()
  /** @type {Map<string, number>} cleanup token to the cutoff captured during review. */
  const cleanupCutoffs = new Map()
  const loginState = { phase: 'idle' }
  let uploadConcurrency = 0

  function guardRead() {
    const decision = limiter.hit('read', 60, 60_000)
    if (!decision.allowed) {
      throw new ApiError(429, 'rate_limited', 'too many read requests', { retryAfter: decision.retryAfter })
    }
  }

  function guardWrite() {
    const decision = limiter.hit('write', 20, 60_000)
    if (!decision.allowed) {
      throw new ApiError(429, 'rate_limited', 'too many write requests', { retryAfter: decision.retryAfter })
    }
  }

  function guardLogin() {
    // The panel polls POST /login once a second while a device flow runs, so
    // this bucket is deliberately looser than the write bucket.
    const decision = limiter.hit('login', 120, 60_000)
    if (!decision.allowed) {
      throw new ApiError(429, 'rate_limited', 'too many login polls', { retryAfter: decision.retryAfter })
    }
  }

  function guardUpload() {
    const decision = limiter.hit('upload', 5, 60_000)
    if (!decision.allowed) {
      throw new ApiError(429, 'rate_limited', 'too many uploads', { retryAfter: decision.retryAfter })
    }
    if (uploadConcurrency >= 2) throw new ApiError(429, 'rate_limited', 'too many concurrent uploads', { retryAfter: 5 })
  }

  /** Account facts, cached for five minutes; used for attachment ceilings. */
  async function account() {
    return cache.load('account', 300_000, 'account', async () => {
      const data = await cli.me()
      const aliases = Array.isArray(data.aliases) ? data.aliases : []
      const primary = aliases.find((alias) => alias?.is_primary === true) ?? aliases[0]
      const constraints = data.constraints ?? {}
      return {
        email: typeof primary?.email === 'string' ? primary.email : null,
        aliases,
        scopes: Array.isArray(data.scopes) ? data.scopes : [],
        rateLimits: data.rate_limits ?? {},
        constraints: {
          maxAttachmentCount: Number(constraints.max_attachment_count ?? 50),
          maxAttachmentSizeBytes: Number(constraints.max_attachment_size_bytes ?? 20 * 1024 * 1024),
          maxTotalAttachmentsSizeBytes: Number(constraints.max_total_attachments_size_bytes ?? 20 * 1024 * 1024),
        },
      }
    })
  }

  async function constraintsOrNull() {
    try {
      return (await account()).constraints
    } catch {
      return null
    }
  }

  function rememberSubjects(items) {
    for (const item of items) {
      if (typeof item?.id === 'string' && typeof item?.subject === 'string') subjects.set(item.id, item.subject)
    }
    while (subjects.size > 500) {
      const first = subjects.keys().next()
      if (first.done === true) break
      subjects.delete(first.value)
    }
  }

  function skillRoots() {
    const roots = SKILL_ROOT_DEFS.map((entry) => ({
      rank: entry.rank,
      label: entry.label,
      path: {
        projectDsh: join(environment.projectRoot, '.dsh', 'skills'),
        projectAgents: join(environment.projectRoot, '.agents', 'skills'),
        dshHome: join(environment.dshHome, 'skills'),
        agentsHome: join(environment.agentsHome, 'skills'),
      }[entry.label],
    }))
    if (Array.isArray(config.customSkillDirs)) {
      let offset = 0
      for (const directory of config.customSkillDirs) {
        if (typeof directory !== 'string' || directory.length === 0) continue
        roots.splice(2 + offset, 0, { rank: 300, label: 'customSkillDirs', path: directory })
        offset += 1
      }
    }
    return roots
  }

  function probeSkill() {
    for (const root of skillRoots()) {
      for (const candidate of [join(root.path, 'agently-mail', 'SKILL.md'), join(root.path, 'agently-mail.md')]) {
        try {
          if (statSync(candidate).isFile()) return { present: true, rank: root.rank, label: root.label }
        } catch {
          // Keep probing; only a hit matters.
        }
      }
    }
    return { present: false, rank: null, label: null }
  }

  async function readUpdateState() {
    try {
      const raw = await readFile(join(homedir(), '.agently-cli', 'update-state.json'), 'utf8')
      const parsed = JSON.parse(raw)
      const current = typeof parsed.current === 'string' ? parsed.current : undefined
      const latest = typeof parsed.latest === 'string' ? parsed.latest : undefined
      if (current === undefined || latest === undefined) return { latestVersion: undefined, checkedAt: null }
      return { latestVersion: isNewer(latest, current) ? latest : undefined, checkedAt: Date.now() }
    } catch {
      return { latestVersion: undefined, checkedAt: null }
    }
  }

  function mapAuthState(status) {
    const tokenStatus = typeof status.token_status === 'string' ? status.token_status : undefined
    const storage = typeof status.storage === 'string' ? status.storage : undefined
    const expiresAt = typeof status.expires_at === 'string' ? status.expires_at : undefined
    if (status.logged_in === true) return { state: 'logged_in', tokenStatus, storage, expiresAt }
    return {
      state: tokenStatus === 'invalid' ? 'token_invalid' : 'not_logged_in',
      tokenStatus,
      storage,
      expiresAt,
    }
  }

  async function doctor() {
    const location = cli.location()
    const cliInfo = { ok: false, version: null, source: location.source }
    let auth = { state: 'unknown' }
    if (location.source !== 'missing') {
      // Both probes are local; running them together halves the wait.
      const [versionResult, authResult] = await Promise.allSettled([cli.version(), cli.authStatus()])
      if (versionResult.status === 'fulfilled') {
        cliInfo.ok = true
        cliInfo.version = versionResult.value
      } else {
        cliInfo.ok = false
        const reason = versionResult.reason
        cliInfo.error = redact(reason instanceof Error ? reason.message : String(reason))
      }
      if (authResult.status === 'fulfilled') {
        auth = mapAuthState(authResult.value)
      } else {
        const status = authResult.reason instanceof CliError ? authResult.reason.httpStatus : 0
        auth = { state: status === 401 ? 'token_invalid' : 'credential_unreadable' }
      }
    }

    return {
      cli: cliInfo,
      auth,
      skill: probeSkill(),
      update: await readUpdateState(),
      platform: process.platform,
      arch: process.arch,
      // Additive: the panel needs to know whether to spend quota on the unread dot.
      ui: {
        unreadBadge: config.unreadBadge,
        listPollMs: config.listPollMs,
        unreadPollMs: config.unreadPollMs,
      },
      // Additive: the panel reports whether the watcher is actually listening.
      watch: watcher === undefined ? { state: 'stopped' } : watcher.status(),
      // Additive: the panel must not offer an install button that would 403.
      features: {
        globalInstall: config.allowGlobalInstall === true,
        skillInstall: config.allowSkillInstall === true,
        unreadCounts: config.unreadCounts !== false,
        prefetchFolders: config.prefetchFolders === true,
      },
    }
  }

  function loginResponse() {
    const elapsed = loginState.startedAt === undefined ? 0 : Date.now() - loginState.startedAt
    const remaining = Math.max(0, Math.floor((TIMEOUTS.login - elapsed) / 1000))
    const payload = { phase: loginState.phase }
    if (loginState.url !== undefined && loginState.phase === 'awaiting_user') {
      payload.url = loginState.url
      payload.expiresIn = remaining
    }
    if (loginState.error !== undefined) payload.error = loginState.error
    return payload
  }

  async function ensureLogin() {
    const active = loginState.phase === 'starting' || loginState.phase === 'awaiting_user'
    if (active) return loginResponse()
    if (loginState.phase === 'authorized' && loginState.finishedAt !== undefined && Date.now() - loginState.finishedAt < 60_000) {
      return loginResponse()
    }

    loginState.phase = 'starting'
    loginState.url = undefined
    loginState.error = undefined
    loginState.startedAt = Date.now()
    loginState.finishedAt = undefined

    const controller = new AbortController()
    loginState.controller = controller
    const timeout = setTimeout(() => controller.abort(), TIMEOUTS.login)
    timeout.unref?.()

    void (async () => {
      try {
        const handle = deps.ctx.subprocess.spawn({
          argv: cli.buildArgv(['auth', 'login']),
          cwd: config.runtimeDir,
          graceMs: 5000,
          signal: controller.signal,
          stdio: {
            stdin: 'ignore',
            stdout: { maxBytes: 1 << 20, spill: { maxBytes: 8 << 20 } },
            stderr: { maxBytes: 1 << 20 },
          },
        })
        loginState.handle = handle
        let offset = 0
        const poll = setInterval(() => {
          const reader = handle.collected.stdout
          if (reader === undefined) return
          const read = reader.readFrom(offset)
          offset = read.nextOffset
          if (loginState.url === undefined) {
            const match = /https?:\/\/[^\s"'<>]+/.exec(read.text)
            if (match !== null) {
              loginState.url = match[0]
              loginState.phase = 'awaiting_user'
            }
          }
        }, 250)
        poll.unref?.()
        const outcome = await handle.done
        clearInterval(poll)
        const reader = handle.collected.stdout
        if (reader !== undefined && loginState.url === undefined) {
          const match = /https?:\/\/[^\s"'<>]+/.exec(reader.readFrom(offset).text)
          if (match !== null) loginState.url = match[0]
        }
        if (outcome.exitCode === 0) {
          try {
            const status = await cli.authStatus()
            if (status.logged_in === true) {
              loginState.phase = 'authorized'
              cache.invalidateTag('account')
              cache.invalidateTag('doctor')
            } else {
              loginState.phase = 'failed'
              loginState.error = 'authorization did not complete'
            }
          } catch (error) {
            loginState.phase = 'failed'
            loginState.error = redact(error instanceof Error ? error.message : String(error))
          }
        } else if (outcome.exitCode === null) {
          loginState.phase = 'failed'
          loginState.error = 'authorization was cancelled or timed out'
        } else {
          loginState.phase = 'failed'
          const stderrReader = handle.collected.stderr
          const text = stderrReader === undefined ? '' : stderrReader.readFrom(0).text
          loginState.error = redactTail(text, 5) || 'authorization failed'
        }
      } catch (error) {
        loginState.phase = 'failed'
        loginState.error = redact(error instanceof Error ? error.message : String(error))
      } finally {
        clearTimeout(timeout)
        loginState.finishedAt = Date.now()
        loginState.handle = undefined
        loginState.controller = undefined
      }
    })()

    return loginResponse()
  }

  function normalizeList(data) {
    const items = Array.isArray(data?.data) ? data.data : []
    const normalized = items.map((item) => ({
      id: typeof item?.message_id === 'string' ? item.message_id : '',
      subject: typeof item?.subject === 'string' ? item.subject : '',
      from: {
        name: typeof item?.from?.name === 'string' ? item.from.name : '',
        email: typeof item?.from?.email === 'string' ? item.from.email : '',
      },
      // The CLI may mark up its snippet; the panel renders it as text only.
      snippet: typeof item?.snippet === 'string' ? item.snippet.replace(/<[^>]*>/g, '').trim() : '',
      createdAt: typeof item?.created_at === 'string' ? item.created_at : '',
      isRead: item?.is_read === true,
      to: Array.isArray(item?.to)
        ? item.to.map((entry) => ({ name: String(entry?.name ?? ''), email: String(entry?.email ?? '') }))
        : [],
    }))
    rememberSubjects(normalized)
    const pagination = data?.pagination ?? {}
    return {
      items: normalized,
      pagination: {
        hasMore: pagination.has_more === true,
        nextCursor: typeof pagination.next_cursor === 'string' ? pagination.next_cursor : undefined,
        previousCursor: typeof pagination.previous_cursor === 'string' ? pagination.previous_cursor : undefined,
      },
    }
  }

  function normalizeMessage(data) {
    const attachments = Array.isArray(data?.attachments) ? data.attachments : []
    const rawFormat = typeof data?.body_format === 'string' ? data.body_format.toUpperCase() : 'PLAIN'
    const bodyFormat = WIRE_FORMATS.has(rawFormat) ? rawFormat : 'PLAIN'
    const body = typeof data?.body === 'string' ? data.body : ''
    let rendered
    if (bodyFormat === 'MARKDOWN') rendered = renderMarkdownBody(body)
    else if (bodyFormat === 'HTML') rendered = sanitizeMessageHtml(body)
    else rendered = { html: renderPlainBody(body), links: [] }

    const message = {
      id: typeof data?.message_id === 'string' ? data.message_id : '',
      subject: typeof data?.subject === 'string' ? data.subject : '',
      from: {
        name: typeof data?.from?.name === 'string' ? data.from.name : '',
        email: typeof data?.from?.email === 'string' ? data.from.email : '',
      },
      to: Array.isArray(data?.to)
        ? data.to.map((entry) => ({ name: String(entry?.name ?? ''), email: String(entry?.email ?? '') }))
        : [],
      createdAt: typeof data?.created_at === 'string' ? data.created_at : '',
      isRead: data?.is_read === true,
      rfcMessageId: typeof data?.rfc_message_id === 'string' ? data.rfc_message_id : undefined,
    }
    if (Array.isArray(data?.cc) && data.cc.length > 0) {
      message.cc = data.cc.map((entry) => ({ name: String(entry?.name ?? ''), email: String(entry?.email ?? '') }))
    }
    if (Array.isArray(data?.bcc) && data.bcc.length > 0) {
      message.bcc = data.bcc.map((entry) => ({ name: String(entry?.name ?? ''), email: String(entry?.email ?? '') }))
    }
    if (message.subject.length > 0) subjects.set(message.id, message.subject)

    return {
      message,
      bodyHtml: rendered.html,
      bodyFormat,
      links: rendered.links,
      attachments: attachments.map((entry) => {
        const downloadUrl = typeof entry?.download_url === 'string' ? entry.download_url : undefined
        const safeUrl = downloadUrl !== undefined && /^https:\/\//i.test(downloadUrl) ? downloadUrl : undefined
        return {
          id: typeof entry?.attachment_id === 'string' ? entry.attachment_id : undefined,
          name: typeof entry?.filename === 'string' ? displayFileName(entry.filename) : 'file',
          size: Number(entry?.size ?? 0),
          contentType: typeof entry?.content_type === 'string' ? entry.content_type : undefined,
          kind: typeof entry?.attachment_id === 'string' ? 'file' : safeUrl !== undefined ? 'link' : 'file',
          url: typeof entry?.attachment_id === 'string' ? undefined : safeUrl,
        }
      }),
    }
  }

  /** Reject an attachment set the account or the plugin would refuse anyway. */
  async function assertAttachmentBudget(uploads) {
    if (uploads.length === 0) return
    const constraints = await constraintsOrNull()
    if (constraints === null) return
    if (uploads.length > constraints.maxAttachmentCount) {
      throw new ApiError(400, 'attachments_too_many', `at most ${constraints.maxAttachmentCount} attachments are accepted`)
    }
    const total = uploads.reduce((sum, entry) => sum + Number(entry.size ?? 0), 0)
    if (total > constraints.maxTotalAttachmentsSizeBytes) {
      throw new ApiError(400, 'attachments_too_large', 'the attachments exceed the account total size limit')
    }
  }

  /** Map payload upload ids onto verified staging records. */
  function uploadReferences(payload) {
    const raw = Array.isArray(payload?.uploads) ? payload.uploads : []
    return raw.map((entry) => {
      const id = typeof entry === 'string' ? entry : entry?.id
      const record = files.record(id)
      if (record === undefined) throw new ApiError(409, 'upload_missing', 'a staged upload is no longer available')
      return { id, sha256: record.sha256, size: record.size }
    })
  }

  /** Relative `--attachment` values derived from host-side staging records. */
  function attachmentArgs(uploads) {
    return uploads.flatMap((entry) => {
      const record = files.record(entry.id)
      // Never silently drop an attachment: a vanished record must fail loudly,
      // or the message would send with fewer attachments than were reviewed.
      if (record === undefined) {
        throw new ApiError(409, 'upload_missing', 'a staged upload is no longer available')
      }
      return ['--attachment', `uploads/${entry.id}/${record.physical}`]
    })
  }

  /**
   * Run a write command, absorbing the CLI's own confirmation handshake inside
   * the same request. The CLI's skip-review flag is never used: its meaning is
   * "execute without approval".
   */
  async function runWriteCommand(args, options) {
    const first = await cli.run(args, options)
    const data = first?.data ?? {}
    if (data?.confirmation_required === true && typeof data?.confirmation_token === 'string') {
      const retry = await cli.run([...args, '--confirmation-token', data.confirmation_token], options)
      return retry?.data ?? {}
    }
    return data
  }

  /** Download into a fresh sandbox, verify the single product, then publish it. */
  async function downloadAttachment(msgId, attId) {
    const sandbox = files.createSandbox()
    await cli.run(['attachment', '+download', '--msg', msgId, '--att', attId, '--output', sandbox], {
      cwd: files.paths.attachmentDir,
      timeoutMs: TIMEOUTS.download,
      command: 'attachment +download',
    })
    const product = await files.takeDownload(sandbox)
    return files.publish(product, sandbox)
  }

  /** Coalesce concurrent duplicate confirmations onto one execution. */
  function withDigest(action, fields, build) {
    const digest = digestOf(action, fields)
    const pending = inflight.get(digest)
    if (pending !== undefined) return pending
    const promise = (async () => {
      try {
        return await build()
      } finally {
        inflight.delete(digest)
      }
    })()
    inflight.set(digest, promise)
    return promise
  }

  const routes = []

  function route(path, methods, requestBody, handler) {
    routes.push({
      path: `${ROUTE_PREFIX}${path}`,
      methods,
      requestBody,
      fetch: async (request) => {
        try {
          return await handler(request)
        } catch (error) {
          if (
            !(error instanceof ApiError) &&
            !(error instanceof CliError) &&
            !(error instanceof FileStoreError) &&
            !(error instanceof BodyRenderError)
          ) {
            logger?.warn?.(
              `agently-qqmail-panel: ${redact(error instanceof Error ? (error.stack ?? error.message) : String(error))}`,
            )
          }
          return errorResponse(error)
        }
      },
    })
  }

  // ---------------------------------------------------------------- doctor
  route('/doctor', ['GET'], 'buffered', async () => {
    guardRead()
    return jsonResponse(await cache.load('doctor', config.doctorCacheMs, 'doctor', doctor))
  })

  // --------------------------------------------------------------- account
  route('/account', ['GET'], 'buffered', async () => {
    guardRead()
    return jsonResponse(await account())
  })

  // ----------------------------------------------------------------- login
  route('/login', ['POST'], 'buffered', async () => {
    guardLogin()
    return jsonResponse(await ensureLogin())
  })

  // ---------------------------------------------------------------- logout
  route('/logout', ['POST'], 'buffered', async (request) => {
    guardWrite()
    const body = await readJson(request, config.maxRequestBytes)
    const fields = {}
    if (body.confirmToken === undefined) {
      const issued = confirm.issue('logout', fields)
      return jsonResponse(
        { status: 'pending', action: 'logout', summary: {}, confirmToken: issued.confirmToken, expiresIn: issued.expiresIn },
        202,
      )
    }
    return withDigest('logout', fields, async () => {
      const check = confirm.consume('logout', fields, body.confirmToken)
      if (!check.ok) throw confirmRejection(check.reason)
      await cli.run(['auth', 'logout'], {
        cwd: config.runtimeDir,
        timeoutMs: TIMEOUTS.readonly,
        command: 'auth logout',
        billable: false,
      })
      cache.clear()
      loginState.phase = 'idle'
      loginState.url = undefined
      loginState.finishedAt = undefined
      return jsonResponse({ ok: true })
    })
  })

  // ------------------------------------------------------------------ list
  route('/list', ['GET'], 'buffered', async (request) => {
    guardRead()
    const url = new URL(request.url)
    const dir = assertDir(url.searchParams.get('dir'))
    const limit = assertLimit(url.searchParams.get('limit'), 20)
    const cursor = assertCursor(url.searchParams.get('cursor'))
    const after = assertIsoDate(url.searchParams.get('after'), 'after')
    const before = assertIsoDate(url.searchParams.get('before'), 'before')
    const isUnread = assertBool(url.searchParams.get('isUnread'))

    const args = ['message', '+list', '--limit', String(limit)]
    if (dir !== undefined) args.push('--dir', dir)
    if (cursor !== undefined) args.push('--cursor', cursor)
    if (after !== undefined) args.push('--after', after)
    if (before !== undefined) args.push('--before', before)
    if (isUnread === true) args.push('--is-unread')

    const load = async () =>
      normalizeList(
        await cli.runData(args, { cwd: config.runtimeDir, timeoutMs: TIMEOUTS.readonly, command: 'message +list' }),
      )
    const cacheable = cursor === undefined && after === undefined && before === undefined && isUnread === undefined
    const value = cacheable
      ? await cache.load(`list:${dir ?? ''}:${limit}`, config.listCacheMs ?? 60_000, `dir:${dir ?? ''}`, load)
      : await load()
    return jsonResponse(value)
  })

  // ---------------------------------------------------------------- search
  route('/search', ['GET'], 'buffered', async (request) => {
    guardRead()
    const url = new URL(request.url)
    const q = url.searchParams.get('q')
    if (q === null || q.trim().length === 0) throw new ApiError(400, 'query_required', 'a search needs a query')
    if (q.length > 512) throw new ApiError(400, 'query_too_long', 'the search query is too long')
    const scope = url.searchParams.get('searchIn')
    if (scope !== null && !SEARCH_SCOPES.has(scope)) throw new ApiError(400, 'scope_invalid', 'unknown search scope')
    const dir = assertDir(url.searchParams.get('dir'))
    const limit = assertLimit(url.searchParams.get('limit'), 20)
    const cursor = assertCursor(url.searchParams.get('cursor'))
    const after = assertIsoDate(url.searchParams.get('after'), 'after')
    const before = assertIsoDate(url.searchParams.get('before'), 'before')
    const isUnread = assertBool(url.searchParams.get('isUnread'))
    const from = url.searchParams.get('from')
    const to = url.searchParams.get('to')
    if (from !== null && from.length > 0 && !EMAIL_PATTERN.test(from.toLowerCase())) {
      throw new ApiError(400, 'address_invalid', 'from must be an email address')
    }
    if (to !== null && to.length > 0 && !EMAIL_PATTERN.test(to.toLowerCase())) {
      throw new ApiError(400, 'address_invalid', 'to must be an email address')
    }

    const args = ['message', '+search', '--q', q, '--limit', String(limit)]
    if (scope !== null) args.push('--search-in', scope)
    if (dir !== undefined) args.push('--dir', dir)
    if (from !== null && from.length > 0) args.push('--from', from)
    if (to !== null && to.length > 0) args.push('--to', to)
    if (cursor !== undefined) args.push('--cursor', cursor)
    if (after !== undefined) args.push('--after', after)
    if (before !== undefined) args.push('--before', before)
    if (isUnread === true) args.push('--is-unread')

    const data = await cli.runData(args, {
      cwd: config.runtimeDir,
      timeoutMs: TIMEOUTS.readonly,
      command: 'message +search',
    })
    return jsonResponse(normalizeList(data))
  })

  // ---------------------------------------------------------------- events
  // Local only: reads the watcher's ring buffer. No CLI is spawned and no API
  // quota is spent, so the panel may poll this freely while it is visible.
  // It deliberately skips `guardRead`: a three-second local poll must never
  // consume the budget that protects the real mailbox routes.
  route('/events', ['GET'], 'buffered', async (request) => {
    const url = new URL(request.url)
    const raw = url.searchParams.get('since')
    const since = raw === null || raw === '' ? 0 : Number(raw)
    if (!Number.isFinite(since) || since < 0) {
      throw new ApiError(400, 'since_invalid', 'since must be a non-negative integer')
    }
    const snapshot = watcher === undefined ? { seq: 0, events: [] } : watcher.since(Math.floor(since))
    return jsonResponse({
      seq: snapshot.seq,
      events: snapshot.events,
      watch: watcher === undefined ? { state: 'stopped' } : watcher.status(),
    })
  })

  // --------------------------------------------------------------- unread
  // The CLI has no count endpoint, so each folder costs one `+list` call. Only
  // unread messages are counted: they are the only number worth showing, and a
  // folder with nothing unread shows no badge at all.
  //
  // Each folder is cached under its own key, so `?only=inbox` warms the same
  // entry a later full-screen request reuses. Failures are deliberately not
  // cached: a transient 429 must not blank the badges for ten minutes.
  route('/counts', ['GET'], 'buffered', async (request) => {
    guardRead()
    if (config.unreadCounts === false) return jsonResponse({ folders: {}, disabled: true })
    const url = new URL(request.url)
    if (url.searchParams.get('refresh') === '1') cache.invalidateTag('counts')
    // `only=inbox` exists for the unread dot: a page load should cost one call,
    // not four, when the full folder screen is never opened.
    const onlyInbox = url.searchParams.get('only') === 'inbox'
    const dirs = onlyInbox ? ['inbox'] : ['inbox', 'sent', 'trash', 'spam']
    const ttlMs = config.countsCacheMs ?? 600_000
    // Calls in parallel: one slow folder must not delay the whole screen.
    const results = await Promise.all(
      dirs.map(async (dir) => {
        try {
          const value = await cache.load(`counts:${dir}`, ttlMs, 'counts', async () => {
            const data = await cli.runData(['message', '+list', '--dir', dir, '--is-unread', '--limit', '50'], {
              cwd: config.runtimeDir,
              timeoutMs: TIMEOUTS.readonly,
              command: 'message +list',
            })
            const items = Array.isArray(data?.data) ? data.data : []
            return { unread: items.length, capped: data?.pagination?.has_more === true }
          })
          return [dir, value]
        } catch (error) {
          // One unreachable folder must not blank the whole screen.
          return [dir, { unread: null, capped: false, error: error instanceof CliError ? error.type : 'error' }]
        }
      }),
    )
    return jsonResponse({ folders: Object.fromEntries(results), checkedAt: new Date().toISOString() })
  })

  // --------------------------------------------------------------- message
  // Never cached: each read costs quota and can mark the message read.
  route('/message', ['GET'], 'buffered', async (request) => {
    guardRead()
    const url = new URL(request.url)
    const id = url.searchParams.get('id')
    if (!validMessageId(id)) throw new ApiError(400, 'id_invalid', 'message id is malformed')
    const data = await cli.runData(['message', '+read', '--id', id], {
      cwd: config.runtimeDir,
      timeoutMs: TIMEOUTS.readonly,
      command: 'message +read',
    })
    const payload = normalizeMessage(data)
    payload.srcDoc = buildSrcDoc(payload.bodyHtml)
    return jsonResponse(payload)
  })

  // --------------------------------------------------------------- uploads
  route('/attachments', ['POST'], 'streaming', async (request) => {
    guardUpload()
    const url = new URL(request.url)
    const name = url.searchParams.get('name') ?? 'file'
    if (name.length > 512) throw new ApiError(400, 'name_too_long', 'the file name is too long')
    const constraints = await constraintsOrNull()
    const limit = Math.min(config.maxUploadBytes, constraints?.maxAttachmentSizeBytes ?? config.maxUploadBytes)
    uploadConcurrency += 1
    try {
      const record = await files.saveUpload(request, name, limit)
      return jsonResponse({ uploads: [record] }, 201)
    } finally {
      uploadConcurrency -= 1
    }
  })

  route('/attachments/discard', ['POST'], 'buffered', async (request) => {
    guardWrite()
    const body = await readJson(request, config.maxRequestBytes)
    const removed = await files.discardUpload(body.uploadId)
    return jsonResponse({ ok: removed })
  })

  route('/attachments/cleanup', ['POST'], 'buffered', async (request) => {
    guardWrite()
    const body = await readJson(request, config.maxRequestBytes)
    if (body.confirmToken === undefined) {
      // Only entries older than both the staging TTL and the retention window are
      // eligible, so a pending confirmation can never be invalidated here.
      const retentionMs = config.attachmentRetentionDays * 86_400_000
      const cutoffMs = Date.now() - Math.min(retentionMs, Math.max(config.uploadTtlMs, 60_000))
      const cutoff = new Date(cutoffMs).toISOString()
      const plan = await files.planCleanup(cutoffMs)
      const issued = confirm.issue('cleanup', { cutoff })
      // The reviewed cutoff is host-side truth; the client never supplies it.
      for (const token of cleanupCutoffs.keys()) {
        if (confirm.peek('cleanup', { cutoff: new Date(cleanupCutoffs.get(token)).toISOString() }, token).ok !== true) {
          cleanupCutoffs.delete(token)
        }
      }
      cleanupCutoffs.set(issued.confirmToken, cutoffMs)
      return jsonResponse(
        {
          status: 'pending',
          action: 'cleanup',
          summary: { cutoff, removed: plan.removed, freed: plan.freed },
          confirmToken: issued.confirmToken,
          expiresIn: issued.expiresIn,
        },
        202,
      )
    }
    const reviewedCutoffMs = cleanupCutoffs.get(body.confirmToken)
    if (reviewedCutoffMs === undefined) throw confirmRejection('unknown')
    const cutoff = new Date(reviewedCutoffMs).toISOString()
    return withDigest('cleanup', { cutoff }, async () => {
      const check = confirm.consume('cleanup', { cutoff }, body.confirmToken)
      cleanupCutoffs.delete(body.confirmToken)
      if (!check.ok) throw confirmRejection(check.reason)
      // Recompute at the reviewed cutoff alone: entries that expired afterwards
      // are neither deleted nor able to turn this into a mismatch.
      const reviewed = await files.planCleanup(reviewedCutoffMs)
      return jsonResponse(await files.applyCleanup(reviewed))
    })
  })

  route('/attachment/file', ['POST'], 'buffered', async (request) => {
    guardWrite()
    const body = await readJson(request, config.maxRequestBytes)
    const msgId = body.msgId
    const attId = body.attId
    if (!validMessageId(msgId)) throw new ApiError(400, 'id_invalid', 'message id is malformed')
    if (!validAttachmentId(attId)) throw new ApiError(400, 'id_invalid', 'attachment id is malformed')
    const published = await downloadAttachment(msgId, attId)
    const { handle, size } = await files.openVerified(published.path)
    const nodeStream = createReadStream(published.path, { fd: handle.fd, autoClose: false })
    nodeStream.once('close', () => {
      void handle.close().catch(() => {})
    })
    const ascii = sanitizeFileName(published.displayName).replace(/["\\]/g, '_')
    return new Response(Readable.toWeb(nodeStream), {
      status: 200,
      headers: {
        'content-type': 'application/octet-stream',
        'x-content-type-options': 'nosniff',
        'content-length': String(size),
        'cache-control': 'no-store',
        'content-disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${percentEncode(published.displayName)}`,
      },
    })
  })

  // ---------------------------------------------------------------- writes
  function planSend(payload) {
    const to = assertAddresses(payload.to, 'to')
    const cc = assertOptionalAddresses(payload.cc, 'cc')
    const bcc = assertOptionalAddresses(payload.bcc, 'bcc')
    const subject = typeof payload.subject === 'string' ? payload.subject.trim() : ''
    if (subject.length === 0) throw new ApiError(400, 'subject_required', 'a message needs a subject')
    if (Buffer.byteLength(subject, 'utf8') > 4096) throw new ApiError(400, 'subject_too_long', 'the subject is too long')
    const bodyText = typeof payload.body === 'string' ? payload.body : ''
    if (Buffer.byteLength(bodyText, 'utf8') > 1 << 20) throw new ApiError(413, 'body_too_large', 'the body is over 1 MB')
    if (bodyText.trim().length === 0) throw new ApiError(400, 'body_required', 'a message needs a body')
    const format = assertWireFormat(payload.bodyFormat, 'send')
    const uploads = uploadReferences(payload)
    return {
      action: 'send',
      bodyText,
      format,
      uploads,
      fields: { to, cc, bcc, subject, bodySha256: sha256(bodyText), bodyFormat: format.toLowerCase(), uploads },
      summary: {
        to,
        cc,
        bcc,
        subject,
        bodyFormat: format,
        bodyLength: Buffer.byteLength(bodyText, 'utf8'),
        bodyPreview: bodyPreview(bodyText),
        attachments: uploads.map((entry) => ({
          name: files.record(entry.id)?.display ?? '',
          size: entry.size,
          sha256Prefix: entry.sha256.slice(0, 8),
        })),
      },
      buildArgs: (bodyFile) => [
        'message',
        '+send',
        ...to.flatMap((address) => ['--to', address]),
        ...cc.flatMap((address) => ['--cc', address]),
        ...bcc.flatMap((address) => ['--bcc', address]),
        '--subject',
        subject,
        '--body-file',
        bodyFile,
        '--body-format',
        wireToCliFormat(format),
        ...attachmentArgs(uploads),
      ],
    }
  }

  function planReply(payload) {
    if (!validMessageId(payload.id)) throw new ApiError(400, 'id_invalid', 'message id is malformed')
    const bodyText = typeof payload.body === 'string' ? payload.body : ''
    if (bodyText.trim().length === 0) throw new ApiError(400, 'body_required', 'a reply needs a body')
    if (Buffer.byteLength(bodyText, 'utf8') > 1 << 20) throw new ApiError(413, 'body_too_large', 'the body is over 1 MB')
    const format = assertWireFormat(payload.bodyFormat, 'reply')
    const replyAll = payload.replyAll === true
    const cc = assertOptionalAddresses(payload.cc, 'cc')
    const bcc = assertOptionalAddresses(payload.bcc, 'bcc')
    const uploads = uploadReferences(payload)
    return {
      action: 'reply',
      bodyText,
      format,
      uploads,
      fields: { id: payload.id, bodySha256: sha256(bodyText), bodyFormat: format.toLowerCase(), replyAll, cc, bcc, uploads },
      summary: {
        id: payload.id,
        subject: subjects.get(payload.id) ?? '',
        replyAll,
        cc,
        bcc,
        bodyFormat: format,
        bodyLength: Buffer.byteLength(bodyText, 'utf8'),
        bodyPreview: bodyPreview(bodyText),
        attachments: uploads.map((entry) => ({
          name: files.record(entry.id)?.display ?? '',
          size: entry.size,
          sha256Prefix: entry.sha256.slice(0, 8),
        })),
      },
      buildArgs: (bodyFile) => [
        'message',
        '+reply',
        '--id',
        payload.id,
        '--body-file',
        bodyFile,
        '--body-format',
        wireToCliFormat(format),
        ...(replyAll ? ['--reply-all'] : []),
        ...cc.flatMap((address) => ['--cc', address]),
        ...bcc.flatMap((address) => ['--bcc', address]),
        ...attachmentArgs(uploads),
      ],
    }
  }

  function planForward(payload) {
    if (!validMessageId(payload.id)) throw new ApiError(400, 'id_invalid', 'message id is malformed')
    const to = assertAddresses(payload.to, 'to')
    const cc = assertOptionalAddresses(payload.cc, 'cc')
    const bcc = assertOptionalAddresses(payload.bcc, 'bcc')
    const bodyText = typeof payload.body === 'string' ? payload.body : ''
    if (Buffer.byteLength(bodyText, 'utf8') > 1 << 20) throw new ApiError(413, 'body_too_large', 'the body is over 1 MB')
    const format = assertWireFormat(payload.bodyFormat, 'forward')
    const includeAttachments = payload.includeAttachments === true
    const uploads = uploadReferences(payload)
    return {
      action: 'forward',
      bodyText,
      format,
      uploads,
      fields: {
        id: payload.id,
        to,
        cc,
        bcc,
        bodySha256: sha256(bodyText),
        bodyFormat: format.toLowerCase(),
        includeAttachments,
        uploads,
      },
      summary: {
        id: payload.id,
        subject: subjects.get(payload.id) ?? '',
        to,
        cc,
        bcc,
        bodyFormat: format,
        includeAttachments,
        bodyLength: Buffer.byteLength(bodyText, 'utf8'),
        bodyPreview: bodyPreview(bodyText),
        attachments: uploads.map((entry) => ({
          name: files.record(entry.id)?.display ?? '',
          size: entry.size,
          sha256Prefix: entry.sha256.slice(0, 8),
        })),
      },
      buildArgs: (bodyFile) => [
        'message',
        '+forward',
        '--id',
        payload.id,
        ...to.flatMap((address) => ['--to', address]),
        ...cc.flatMap((address) => ['--cc', address]),
        ...bcc.flatMap((address) => ['--bcc', address]),
        ...(bodyFile === undefined ? [] : ['--body-file', bodyFile, '--body-format', wireToCliFormat(format)]),
        ...(includeAttachments ? ['--include-attachments'] : []),
        ...attachmentArgs(uploads),
      ],
    }
  }

  /**
   * Shared two-phase write route: preview, then execute under the digest.
   * The preview never spawns a command that could change anything.
   */
  function writeRoute(subPath, action, planner) {
    route(subPath, ['POST'], 'buffered', async (request) => {
      guardWrite()
      const body = await readJson(request, config.maxRequestBytes)
      const plan = planner(body.payload ?? body)
      await assertAttachmentBudget(plan.uploads)
      if (body.confirmToken === undefined) {
        const issued = confirm.issue(action, plan.fields)
        return jsonResponse(
          { status: 'pending', action, summary: plan.summary, confirmToken: issued.confirmToken, expiresIn: issued.expiresIn },
          202,
        )
      }
      return withDigest(action, plan.fields, async () => {
        const check = confirm.consume(action, plan.fields, body.confirmToken)
        if (!check.ok) throw confirmRejection(check.reason)
        // Re-hash every staged file: a swap after review must not be sent.
        if (plan.uploads.length > 0) await files.verifyUploads(plan.uploads)

        const needsBodyFile = plan.action !== 'forward' || plan.bodyText.length > 0
        let bodyFile
        let tempPath
        if (needsBodyFile) {
          const name = `body-${randomUUID()}.${extensionForFormat(plan.format)}`
          bodyFile = `tmp/${name}`
          tempPath = join(config.runtimeDir, 'tmp', name)
          await writeFile(tempPath, plan.bodyText, { mode: 0o600 })
        }
        try {
          const data = await runWriteCommand(plan.buildArgs(bodyFile), {
            cwd: config.runtimeDir,
            timeoutMs: TIMEOUTS.write,
            command: `message +${plan.action}`,
          })
          await files.releaseUploads(plan.uploads.map((entry) => entry.id))
          cache.clear()
          return jsonResponse({ status: 'done', action: plan.action, result: data })
        } finally {
          if (tempPath !== undefined) await removeTempFile(tempPath)
        }
      })
    })
  }

  writeRoute('/send', 'send', planSend)
  writeRoute('/reply', 'reply', planReply)
  writeRoute('/forward', 'forward', planForward)

  // ------------------------------------------------------------- deletions
  route('/trash', ['POST'], 'buffered', async (request) => {
    guardWrite()
    const body = await readJson(request, config.maxRequestBytes)
    if (!validMessageId(body.id)) throw new ApiError(400, 'id_invalid', 'message id is malformed')
    const fields = { id: body.id }
    if (body.confirmToken === undefined) {
      const issued = confirm.issue('trash', fields)
      return jsonResponse(
        {
          status: 'pending',
          action: 'trash',
          summary: { id: body.id, subject: subjects.get(body.id) ?? '' },
          confirmToken: issued.confirmToken,
          expiresIn: issued.expiresIn,
        },
        202,
      )
    }
    return withDigest('trash', fields, async () => {
      const check = confirm.consume('trash', fields, body.confirmToken)
      if (!check.ok) throw confirmRejection(check.reason)
      const data = await runWriteCommand(['message', '+trash', '--id', body.id], {
        cwd: config.runtimeDir,
        timeoutMs: TIMEOUTS.write,
        command: 'message +trash',
      })
      cache.clear()
      return jsonResponse({ status: 'done', action: 'trash', result: data })
    })
  })

  route('/delete', ['POST'], 'buffered', async (request) => {
    guardWrite()
    const body = await readJson(request, config.maxRequestBytes)
    if (!validMessageId(body.id)) throw new ApiError(400, 'id_invalid', 'message id is malformed')
    const fields = { id: body.id }
    if (body.confirmToken === undefined) {
      const issued = confirm.issue('delete', fields)
      return jsonResponse(
        {
          status: 'pending',
          action: 'delete',
          summary: { id: body.id, subject: subjects.get(body.id) ?? '' },
          confirmToken: issued.confirmToken,
          expiresIn: issued.expiresIn,
        },
        202,
      )
    }
    return withDigest('delete', fields, async () => {
      const check = confirm.consume('delete', fields, body.confirmToken)
      if (!check.ok) throw confirmRejection(check.reason)
      const data = await runWriteCommand(['message', '+delete', '--id', body.id], {
        cwd: config.runtimeDir,
        timeoutMs: TIMEOUTS.write,
        command: 'message +delete',
      })
      cache.clear()
      return jsonResponse({ status: 'done', action: 'delete', result: data })
    })
  })

  // A separate action and route on purpose: a single-message token must never be
  // replayable against an empty-the-trash operation.
  route('/delete-all', ['POST'], 'buffered', async (request) => {
    guardWrite()
    const body = await readJson(request, config.maxRequestBytes)
    const confirmString = typeof body.confirmString === 'string' ? body.confirmString : ''
    if (confirmString !== DELETE_ALL_PHRASE) {
      throw new ApiError(400, 'confirm_string_invalid', `type ${DELETE_ALL_PHRASE} exactly to empty the trash`)
    }
    const fields = { confirmString }
    if (body.confirmToken === undefined) {
      const issued = confirm.issue('delete-all', fields)
      return jsonResponse(
        {
          status: 'pending',
          action: 'delete-all',
          summary: { confirmString, note: 'every message in trash is removed permanently' },
          confirmToken: issued.confirmToken,
          expiresIn: issued.expiresIn,
        },
        202,
      )
    }
    return withDigest('delete-all', fields, async () => {
      const check = confirm.consume('delete-all', fields, body.confirmToken)
      if (!check.ok) throw confirmRejection(check.reason)
      const data = await runWriteCommand(['message', '+delete', '--all'], {
        cwd: config.runtimeDir,
        timeoutMs: TIMEOUTS.write,
        command: 'message +delete --all',
      })
      cache.clear()
      return jsonResponse({ status: 'done', action: 'delete-all', result: data })
    })
  })

  // -------------------------------------------------------------- installs
  function runInstall(argv, env) {
    let handle
    try {
      handle = deps.ctx.subprocess.spawn({
        argv,
        cwd: config.runtimeDir,
        graceMs: 5000,
        ...(env === undefined ? {} : { env }),
        stdio: {
          stdin: 'ignore',
          stdout: { maxBytes: 1 << 20 },
          stderr: { maxBytes: 1 << 20 },
        },
      })
    } catch (error) {
      throw new ApiError(500, 'install_failed', redact(error instanceof Error ? error.message : String(error)))
    }
    return handle
  }

  route('/install-cli-global', ['POST'], 'buffered', async (request) => {
    guardWrite()
    if (config.allowGlobalInstall !== true) {
      throw new ApiError(403, 'install_disabled', 'automatic installation is disabled by configuration')
    }
    const body = await readJson(request, config.maxRequestBytes)
    const fields = { packageVersion: CLI_PACKAGE_VERSION }
    if (body.confirmToken === undefined) {
      const issued = confirm.issue('install-cli-global', fields)
      return jsonResponse(
        {
          status: 'pending',
          action: 'install-cli-global',
          summary: {
            command: `npm install -g ${CLI_PACKAGE}@${CLI_PACKAGE_VERSION} --ignore-scripts --no-fund --no-audit`,
            packageVersion: CLI_PACKAGE_VERSION,
          },
          confirmToken: issued.confirmToken,
          expiresIn: issued.expiresIn,
        },
        202,
      )
    }
    return withDigest('install-cli-global', fields, async () => {
      const check = confirm.consume('install-cli-global', fields, body.confirmToken)
      if (!check.ok) throw confirmRejection(check.reason)
      const npmCli = environment.resolveNpm()
      if (npmCli === undefined) throw new ApiError(500, 'npm_missing', 'npm was not found next to the running Node.js')
      const handle = runInstall([
        process.execPath,
        npmCli,
        'install',
        '-g',
        `${CLI_PACKAGE}@${CLI_PACKAGE_VERSION}`,
        '--ignore-scripts',
        '--no-fund',
        '--no-audit',
        '--registry=https://registry.npmjs.org',
      ])
      const outcome = await handle.done
      const stdout = handle.collected.stdout?.readFrom(0).text ?? ''
      const stderr = handle.collected.stderr?.readFrom(0).text ?? ''
      cli.invalidate()
      cache.invalidateTag('doctor')
      return jsonResponse({
        ok: outcome.exitCode === 0,
        code: outcome.exitCode,
        tailRedacted: redactTail(`${stdout}\n${stderr}`, 40),
      })
    })
  })

  route('/install-skill', ['POST'], 'buffered', async (request) => {
    guardWrite()
    if (config.allowSkillInstall !== true) {
      throw new ApiError(403, 'install_disabled', 'skill installation is disabled by configuration')
    }
    const body = await readJson(request, config.maxRequestBytes)
    const targets = [join(environment.agentsHome, 'skills', 'agently-mail')]
    const fields = { targets }
    if (body.confirmToken === undefined) {
      const issued = confirm.issue('install-skill', fields)
      return jsonResponse(
        {
          status: 'pending',
          action: 'install-skill',
          summary: {
            command: `npx skills@${SKILLS_CLI_VERSION} add https://agent.qq.com --skill -g`,
            targets,
            note: 'the content arrives from a runtime URL with no integrity check; review the installed SKILL.md afterwards',
          },
          confirmToken: issued.confirmToken,
          expiresIn: issued.expiresIn,
        },
        202,
      )
    }
    return withDigest('install-skill', fields, async () => {
      const check = confirm.consume('install-skill', fields, body.confirmToken)
      if (!check.ok) throw confirmRejection(check.reason)
      const npxCli = environment.resolveNpx()
      if (npxCli === undefined) throw new ApiError(500, 'npm_missing', 'npm was not found next to the running Node.js')
      const handle = runInstall(
        [process.execPath, npxCli, `skills@${SKILLS_CLI_VERSION}`, 'add', 'https://agent.qq.com', '--skill', '-g'],
        { npm_config_ignore_scripts: '1' },
      )
      const outcome = await handle.done
      const stdout = handle.collected.stdout?.readFrom(0).text ?? ''
      const stderr = handle.collected.stderr?.readFrom(0).text ?? ''
      cache.invalidateTag('doctor')
      return jsonResponse({
        ok: outcome.exitCode === 0,
        code: outcome.exitCode,
        tailRedacted: redactTail(`${stdout}\n${stderr}`, 40),
      })
    })
  })

  return { routes, cache, subjects, loginState, limiter }
}

/** @returns {Promise<boolean>} whether a path is an existing regular file. */
export async function isRegularFile(path) {
  try {
    return (await lstat(path)).isFile()
  } catch {
    return false
  }
}
