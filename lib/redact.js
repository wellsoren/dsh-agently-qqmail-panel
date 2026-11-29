/**
 * The single egress point for text that can leave the host half.
 *
 * Scope: logs and error channels only. User-facing mail data (subject, sender,
 * recipient, body) is delivered through explicit whitelisted fields and must
 * never pass through here, or the panel becomes unusable.
 */

import { homedir } from 'node:os'

/** Values registered at runtime (host confirm tokens, CLI confirmation tokens). */
const secrets = new Set()

/** Register a literal secret so later redactions mask it verbatim. */
export function registerSecret(value) {
  if (typeof value === 'string' && value.length >= 8) secrets.add(value)
}

/** Forget a registered secret once it can no longer appear. */
export function forgetSecret(value) {
  secrets.delete(value)
}

const TOKEN_PATTERNS = [
  // CLI confirmation tokens and anything else in the ctk_ namespace.
  /\bctk_[A-Za-z0-9_-]{6,}\b/g,
  // Authorization headers echoed by a proxy or an error page.
  /\bBearer\s+[A-Za-z0-9._~+/=-]{8,}/gi,
  // Named OAuth tokens in JSON-ish or key=value text.
  /\b(?:access_token|refresh_token|id_token|bootstrap_token)["'\s:=]+([A-Za-z0-9._~+/=-]{8,})/gi,
  // Compact JWTs.
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\b/g,
  // The CLI's long-lived app ids are not secrets, but the full key material is
  // never printed by the CLI; nothing to add here.
]

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@([A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+)/g
const DEVICE_CODE_PATTERN = /\b([A-Z0-9]{4}-[A-Z0-9]{4})\b/g

function maskDeviceCodesInContext(text) {
  if (!/\bcode\b/i.test(text)) return text
  return text.replace(DEVICE_CODE_PATTERN, '****-****')
}

function maskHomePaths(text) {
  let out = text
  const homes = new Set([homedir()])
  // Platform home roots, masked even when this process runs as another user.
  for (const match of out.matchAll(/\/(?:home|Users)\/[A-Za-z0-9._-]+/g)) homes.add(match[0])
  homes.add('/root')
  // Longest first so /home/a is not shadowed by /home.
  for (const home of [...homes].sort((a, b) => b.length - a.length)) {
    if (home.length < 4) continue
    out = out.split(home).join('~')
  }
  return out
}

/**
 * Mask secrets, credentials, mailbox local parts, and home paths.
 * @param {unknown} input - any value; non-strings are coerced.
 * @returns {string} a redacted string safe for a log line or an error field.
 */
export function redact(input) {
  if (input === undefined || input === null) return ''
  let text = typeof input === 'string' ? input : String(input)

  for (const pattern of TOKEN_PATTERNS) {
    pattern.lastIndex = 0
    text = text.replace(pattern, (match, captured) => {
      if (typeof captured === 'string' && captured.length > 0) {
        return match.replace(captured, '***')
      }
      return '***'
    })
  }

  for (const secret of secrets) {
    if (secret.length < 8) continue
    text = text.split(secret).join('***')
  }

  text = text.replace(EMAIL_PATTERN, (match, domain) => `***@${domain}`)
  text = maskHomePaths(text)
  text = maskDeviceCodesInContext(text)
  return text
}

/**
 * Redact every string reachable from a JSON-shaped value.
 * @param {unknown} value - the value to walk.
 * @param {number} [depth] - recursion guard.
 * @returns {unknown} a structurally identical value with strings redacted.
 */
export function redactDeep(value, depth = 0) {
  if (depth > 8 || value === undefined || value === null) return value
  if (typeof value === 'string') return redact(value)
  if (typeof value !== 'object') return value
  if (Array.isArray(value)) return value.map((entry) => redactDeep(entry, depth + 1))
  const out = {}
  for (const [key, entry] of Object.entries(value)) out[key] = redactDeep(entry, depth + 1)
  return out
}

/** Keep only the tail of a captured stream, already redacted and length-capped. */
export function redactTail(text, maxLines = 200) {
  if (typeof text !== 'string' || text.length === 0) return ''
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0)
  const tail = lines.slice(-maxLines)
  return redact(tail.join('\n'))
}
