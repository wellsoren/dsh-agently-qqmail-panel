/**
 * Review-then-execute: canonical parameter digests and one-shot host tokens.
 *
 * The token binds what the review card displayed to what will be executed. It
 * defends against misclicks and content swaps. It is NOT proof that a human is
 * present: an Agent running as the same uid holds the same credentials.
 */

import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { forgetSecret, registerSecret } from './redact.js'

/** Host-token lifetime for write actions, in milliseconds. */
export const CONFIRM_TTL_MS = 120_000
/** Host-token lifetime for sign-out and install actions, in milliseconds. */
export const AUTH_TTL_MS = 60_000

/** Allowed body formats, canonicalized to lower case for the digest. */
export const BODY_FORMATS = Object.freeze(['plain', 'html', 'markdown'])

/** Allowed body formats per write action; the CLI accepts no Markdown for reply/forward. */
export const ACTION_BODY_FORMATS = Object.freeze({
  send: ['plain', 'markdown', 'html'],
  reply: ['plain', 'html'],
  forward: ['plain', 'html'],
})

function canonicalString(value) {
  return `s${Buffer.byteLength(value, 'utf8')}:${value}`
}

/**
 * Deterministic encoding: sorted keys, type tags, length prefixes.
 * @param {unknown} value - JSON-shaped input.
 * @returns {string} a canonical byte string.
 */
export function canonicalize(value) {
  if (value === undefined || value === null) return 'z'
  const type = typeof value
  if (type === 'string') return canonicalString(value)
  if (type === 'boolean') return value ? 'b1' : 'b0'
  if (type === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('digest input must not contain a non-finite number')
    return `d${Object.is(value, -0) ? '0' : String(value)}`
  }
  if (Array.isArray(value)) return `a${value.length}[${value.map(canonicalize).join('')}]`
  if (type === 'object') {
    const keys = Object.keys(value).sort()
    return `o${keys.length}{${keys.map((key) => `${canonicalString(key)}${canonicalize(value[key])}`).join('')}}`
  }
  throw new TypeError(`digest input contains an unsupported value type: ${type}`)
}

/** @returns {string[]} a de-duplicated, lower-cased, trimmed address list. */
export function normalizeAddresses(input) {
  if (input === undefined || input === null) return []
  const list = Array.isArray(input) ? input : [input]
  const seen = new Set()
  const out = []
  for (const entry of list) {
    if (typeof entry !== 'string') continue
    const value = entry.trim().toLowerCase()
    if (value.length === 0 || seen.has(value)) continue
    seen.add(value)
    out.push(value)
  }
  return out
}

function normalizeFormat(value, action) {
  const allowed = ACTION_BODY_FORMATS[action] ?? BODY_FORMATS
  const candidate = typeof value === 'string' ? value.trim().toLowerCase() : ''
  if (candidate.length === 0) return 'plain'
  if (!BODY_FORMATS.includes(candidate)) throw new TypeError(`unsupported body format: ${value}`)
  if (!allowed.includes(candidate)) throw new TypeError(`body format ${candidate} is not accepted for ${action}`)
  return candidate
}

function normalizeUploads(input) {
  if (input === undefined || input === null) return []
  if (!Array.isArray(input)) throw new TypeError('uploads must be an array')
  return input.map((entry) => {
    const record = typeof entry === 'object' && entry !== null ? entry : {}
    return {
      id: typeof record.id === 'string' ? record.id : '',
      sha256: typeof record.sha256 === 'string' ? record.sha256.toLowerCase() : '',
      size: Number.isFinite(record.size) ? Number(record.size) : 0,
    }
  })
}

function normalizeString(value) {
  if (typeof value === 'string') return value
  if (value === undefined || value === null) return ''
  return String(value)
}

function normalizeBoolean(value) {
  return value === true
}

/**
 * Normalize one action's fields so that omitting a field and passing its default
 * produce the same digest.
 * @param {string} action - the review action name.
 * @param {object} fields - untrusted field bag.
 * @returns {object} the canonical field object participating in the digest.
 */
export function normalizeFields(action, fields) {
  const input = typeof fields === 'object' && fields !== null ? fields : {}
  switch (action) {
    case 'send':
      return {
        to: normalizeAddresses(input.to),
        cc: normalizeAddresses(input.cc),
        bcc: normalizeAddresses(input.bcc),
        subject: normalizeString(input.subject),
        bodySha256: normalizeString(input.bodySha256).toLowerCase(),
        bodyFormat: normalizeFormat(input.bodyFormat, action),
        uploads: normalizeUploads(input.uploads),
      }
    case 'reply':
      return {
        id: normalizeString(input.id),
        bodySha256: normalizeString(input.bodySha256).toLowerCase(),
        bodyFormat: normalizeFormat(input.bodyFormat, action),
        replyAll: normalizeBoolean(input.replyAll),
        cc: normalizeAddresses(input.cc),
        bcc: normalizeAddresses(input.bcc),
        uploads: normalizeUploads(input.uploads),
      }
    case 'forward':
      return {
        id: normalizeString(input.id),
        to: normalizeAddresses(input.to),
        cc: normalizeAddresses(input.cc),
        bcc: normalizeAddresses(input.bcc),
        bodySha256: normalizeString(input.bodySha256).toLowerCase(),
        bodyFormat: normalizeFormat(input.bodyFormat, action),
        includeAttachments: normalizeBoolean(input.includeAttachments),
        uploads: normalizeUploads(input.uploads),
      }
    case 'trash':
    case 'delete':
      return { id: normalizeString(input.id) }
    case 'delete-all':
      return { confirmString: normalizeString(input.confirmString) }
    case 'logout':
      return {}
    case 'install-cli-global':
      return { packageVersion: normalizeString(input.packageVersion) }
    case 'install-skill':
      return {
        targets: (Array.isArray(input.targets) ? input.targets : []).map((entry) => normalizeString(entry)),
      }
    case 'cleanup':
      return { cutoff: normalizeString(input.cutoff) }
    default:
      throw new TypeError(`unknown review action: ${action}`)
  }
}

/**
 * @param {string} action - the review action.
 * @param {object} fields - raw or already-normalized fields.
 * @returns {string} the SHA-256 hex digest binding the action to its fields.
 */
export function digestOf(action, fields) {
  const normalized = normalizeFields(action, fields)
  return createHash('sha256').update(canonicalize({ action, ...normalized })).digest('hex')
}

/** @returns {number} the token lifetime for an action class. */
export function ttlFor(action) {
  switch (action) {
    case 'logout':
    case 'install-cli-global':
    case 'install-skill':
      return AUTH_TTL_MS
    default:
      return CONFIRM_TTL_MS
  }
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  if (a.length !== 64 || b.length !== 64) return false
  let left
  let right
  try {
    left = Buffer.from(a, 'hex')
    right = Buffer.from(b, 'hex')
  } catch {
    return false
  }
  if (left.length !== right.length) return false
  return timingSafeEqual(left, right)
}

/**
 * One-shot host tokens keyed by digest.
 *
 * At most one unconsumed token exists per digest, so a second review invalidates
 * the first; that closes the multi-tab send-twice window.
 */
export class ConfirmStore {
  /** @param {{now?: () => number}} [options] - clock injection for tests. */
  constructor(options = {}) {
    this.now = options.now ?? Date.now
    /** @type {{confirmTtlMs: number, authTtlMs: number}} lifetimes, overridable by configuration. */
    this.ttls = { confirmTtlMs: CONFIRM_TTL_MS, authTtlMs: AUTH_TTL_MS }
    if (options.ttls !== undefined) this.setTtls(options.ttls)
    /** @type {Map<string, {action: string, digest: string, expiresAt: number}>} */
    this.entries = new Map()
    /** @type {Map<string, string>} */
    this.byDigest = new Map()
  }

  /**
   * Issue a token for a review preview.
   * @param {string} action - review action.
   * @param {object} fields - the fields the review card will display.
   * @returns {{confirmToken: string, digest: string, expiresIn: number, fields: object}} the issued token.
   */
  issue(action, fields) {
    const normalized = normalizeFields(action, fields)
    const digest = digestOf(action, normalized)
    const previous = this.byDigest.get(digest)
    if (previous !== undefined) {
      this.entries.delete(previous)
      forgetSecret(previous)
    }
    const token = randomBytes(32).toString('base64url')
    const ttl = this.ttlFor(action)
    this.entries.set(token, { action, digest, expiresAt: this.now() + ttl })
    this.byDigest.set(digest, token)
    registerSecret(token)
    return { confirmToken: token, digest, expiresIn: Math.floor(ttl / 1000), fields: normalized }
  }

  /**
   * Check a token without consuming it. Used to find the in-flight execution of
   * a concurrent duplicate request before claiming the token.
   * @param {string} action - review action.
   * @param {object} fields - the request's fields.
   * @param {unknown} token - the presented token.
   * @returns {{ok: true, digest: string} | {ok: false, reason: 'unknown'|'expired'|'mismatch'|'invalid'}}
   */
  peek(action, fields, token) {
    if (typeof token !== 'string' || token.length < 16) return { ok: false, reason: 'invalid' }
    const entry = this.entries.get(token)
    if (entry === undefined) return { ok: false, reason: 'unknown' }
    if (entry.expiresAt <= this.now()) {
      this.#remove(token)
      return { ok: false, reason: 'expired' }
    }
    if (entry.action !== action) return { ok: false, reason: 'mismatch' }
    let expected
    try {
      expected = digestOf(action, fields)
    } catch {
      return { ok: false, reason: 'invalid' }
    }
    if (!safeEqualHex(expected, entry.digest)) return { ok: false, reason: 'mismatch' }
    return { ok: true, digest: entry.digest }
  }

  /**
   * Validate and burn a token. Atomic: no other request can consume it after.
   * @param {string} action - review action.
   * @param {object} fields - the request's fields.
   * @param {unknown} token - the presented token.
   * @returns {{ok: true, digest: string} | {ok: false, reason: 'unknown'|'expired'|'mismatch'|'invalid'}}
   */
  consume(action, fields, token) {
    const result = this.peek(action, fields, token)
    if (result.ok) this.#remove(token)
    return result
  }

  /**
   * Override the default lifetimes from plugin configuration.
   * @param {{confirmTtlMs?: number, authTtlMs?: number}} ttls - configured bounds.
   * @returns {void}
   */
  setTtls(ttls) {
    if (Number.isFinite(ttls?.confirmTtlMs) && ttls.confirmTtlMs >= 1000) this.ttls.confirmTtlMs = Math.floor(ttls.confirmTtlMs)
    if (Number.isFinite(ttls?.authTtlMs) && ttls.authTtlMs >= 1000) this.ttls.authTtlMs = Math.floor(ttls.authTtlMs)
  }

  /**
   * @param {string} action - the review action.
   * @returns {number} the lifetime this store applies to the action.
   */
  ttlFor(action) {
    switch (action) {
      case 'logout':
      case 'install-cli-global':
      case 'install-skill':
        return this.ttls.authTtlMs
      default:
        return this.ttls.confirmTtlMs
    }
  }

  /** Remove every expired entry; called by the plugin's sweep timer. */
  sweep() {
    const now = this.now()
    for (const [token, entry] of this.entries) {
      if (entry.expiresAt <= now) this.#remove(token)
    }
  }

  /** Drop every token, used on unload. */
  clear() {
    for (const token of this.entries.keys()) forgetSecret(token)
    this.entries.clear()
    this.byDigest.clear()
  }

  /** @returns {number} the number of live tokens. */
  size() {
    return this.entries.size
  }

  #remove(token) {
    const entry = this.entries.get(token)
    if (entry === undefined) return
    this.entries.delete(token)
    if (this.byDigest.get(entry.digest) === token) this.byDigest.delete(entry.digest)
    forgetSecret(token)
  }
}
