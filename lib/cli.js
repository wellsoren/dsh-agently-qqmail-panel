/**
 * Locating, spawning, and interpreting `agently-cli`.
 *
 * Three facts drive the shape of this module:
 *  1. The host PATH does not contain user npm prefixes, so resolution is explicit
 *     and reported as a source rather than an absolute path.
 *  2. On Windows the CLI ships only a `.cmd` shim, which the spawner does not
 *     resolve, so execution always goes through `process.execPath` + `scripts/run.js`.
 *  3. `exit 0` does not mean "done": a send can return `confirmation_required`.
 */

import { createRequire } from 'node:module'
import { existsSync, readFileSync, statSync, unlinkSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { redact } from './redact.js'

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

/** Per-command timeout tiers, in milliseconds. */
export const TIMEOUTS = Object.freeze({
  readonly: 20_000,
  write: 60_000,
  download: 120_000,
  login: 300_000,
  install: 180_000,
})

/** Flags that take no value, used by the argument-shape assertion. */
const BOOLEAN_FLAGS = new Set([
  '--dry-run',
  '--help',
  '-h',
  '--version',
  '-v',
  '--print-output-schema',
  '--is-unread',
  '--has-attachments',
  '--reply-all',
  '--include-attachments',
  '--all',
  '--verbose',
])

/** Command vocabulary: the only positionals an argv may contain. */
const COMMAND_WORDS = new Set([
  'message',
  'attachment',
  'auth',
  'help',
  'login',
  'logout',
  'status',
  'refresh',
  '+me',
  '+list',
  '+read',
  '+search',
  '+watch',
  '+send',
  '+reply',
  '+forward',
  '+trash',
  '+delete',
  '+upload',
  '+download',
])

/** Phrases that mark exit 1 as a transport failure rather than a usage error. */
const NETWORK_HINTS = [
  'econnrefused',
  'econnreset',
  'etimedout',
  'enotfound',
  'eai_again',
  'socket hang up',
  'fetch failed',
  'network',
  'proxy',
  'tls',
  'certificate',
  'timeout',
]

/**
 * A normalized CLI failure.
 *
 * `httpStatus` is what the route returns; `detail` is already redacted and is a
 * technical description, never raw stderr.
 */
export class CliError extends Error {
  constructor(message, options = {}) {
    super(message)
    this.name = 'CliError'
    this.httpStatus = options.httpStatus ?? 500
    this.retryable = options.retryable === true
    this.cancelled = options.cancelled === true
    this.code = options.code
    this.type = options.type ?? 'cli'
    this.detail = options.detail ?? ''
    this.retryAfter = options.retryAfter
  }
}

/**
 * Reject an argv shape that would let an external string become a positional
 * argument. Every external value must be bound to a flag that takes a value.
 * @param {readonly string[]} args - the CLI arguments after the program.
 * @throws {Error} when a bare token appears outside a flag's value position.
 */
export function assertSafeArgs(args) {
  let expectValue = false
  for (const arg of args) {
    if (typeof arg !== 'string') throw new Error('cli argument must be a string')
    if (arg.includes('\0')) throw new Error('cli argument must not contain NUL')
    if (expectValue) {
      // The token after a value-taking flag is that flag's value verbatim; this
      // mirrors the CLI, which also accepts a value that starts with a dash.
      expectValue = false
      continue
    }
    if (arg.startsWith('-')) {
      if (arg.includes('=')) continue
      // A flag name must not carry whitespace; values arrive as their own token.
      if (/\s/.test(arg)) throw new Error(`cli flag must not contain whitespace: ${arg}`)
      expectValue = !BOOLEAN_FLAGS.has(arg)
      continue
    }
    // A bare token is acceptable only as fixed command vocabulary; external
    // strings (ids, addresses, paths, subjects) must ride behind a flag.
    if (COMMAND_WORDS.has(arg)) continue
    throw new Error(`cli value must be bound to a flag that takes a value: ${arg}`)
  }
  if (expectValue) throw new Error('cli flag is missing its value')
}

function tryResolvePackageJson(baseDir) {
  try {
    const require = createRequire(join(baseDir, 'noop.js'))
    return require.resolve('@tencent-qqmail/agently-cli/package.json')
  } catch {
    return undefined
  }
}

function tryResolveFromModule() {
  try {
    const require = createRequire(import.meta.url)
    return require.resolve('@tencent-qqmail/agently-cli/package.json')
  } catch {
    return undefined
  }
}

/** Global node_modules roots derived the way `npm prefix -g` would report them. */
function globalRoots() {
  const roots = new Set()
  const prefix = process.env.npm_config_prefix
  if (typeof prefix === 'string' && prefix.length > 0) {
    roots.add(resolve(prefix, 'lib', 'node_modules'))
    roots.add(resolve(prefix, 'node_modules'))
  }
  const execDir = dirname(process.execPath)
  roots.add(resolve(execDir, '..', 'lib', 'node_modules'))
  roots.add(resolve(execDir, '..', 'node_modules'))
  roots.add(join(homedir(), '.npm-global', 'lib', 'node_modules'))
  roots.add(join(homedir(), '.npm-global', 'node_modules'))
  roots.add('/usr/local/lib/node_modules')
  roots.add('/usr/lib/node_modules')
  return [...roots].filter((root) => {
    try {
      return statSync(root).isDirectory()
    } catch {
      return false
    }
  })
}

function scriptFromPackageJson(pkgJsonPath) {
  const runJs = join(dirname(pkgJsonPath), 'scripts', 'run.js')
  return existsSync(runJs) ? runJs : undefined
}

/** Resolve a configured `cliPath` into an executable argv head. */
function fromConfiguredPath(cliPath) {
  if (typeof cliPath !== 'string' || cliPath.length === 0) return undefined
  const trimmed = cliPath.trim()
  let stat
  try {
    stat = statSync(trimmed)
  } catch {
    return undefined
  }
  if (stat.isDirectory()) {
    const runJs = scriptFromPackageJson(join(trimmed, 'package.json'))
    if (runJs !== undefined) return { argv0: process.execPath, script: runJs, source: 'path' }
    return undefined
  }
  if (/\.(?:js|cjs|mjs)$/i.test(trimmed)) {
    return { argv0: process.execPath, script: trimmed, source: 'path' }
  }
  return { argv0: trimmed, script: undefined, source: 'path' }
}

/**
 * Resolve the CLI once. Order: configured path, bundled copy, npm global root.
 * @param {{cliPath?: string, bundledCli?: boolean}} config - plugin configuration.
 * @returns {{argv0: string, script?: string, source: 'path'|'bundled'|'global'|'missing', packageDir?: string}}
 */
export function resolveCli(config = {}) {
  const configured = fromConfiguredPath(config.cliPath)
  if (configured !== undefined) return configured

  if (config.bundledCli !== false) {
    const bases = []
    const profileDir = process.env.DSH_PROFILE_DIR
    if (typeof profileDir === 'string' && profileDir.length > 0) bases.push(profileDir)
    // The linked package's own directory: works for registry installs and for a
    // `link:` install after a local `pnpm install`.
    bases.push(PACKAGE_ROOT)
    for (const base of bases) {
      const pkgJsonPath = tryResolvePackageJson(base)
      if (pkgJsonPath === undefined) continue
      const runJs = scriptFromPackageJson(pkgJsonPath)
      if (runJs !== undefined) {
        return { argv0: process.execPath, script: runJs, source: 'bundled', packageDir: dirname(pkgJsonPath) }
      }
    }
    const fromModule = tryResolveFromModule()
    if (fromModule !== undefined) {
      const runJs = scriptFromPackageJson(fromModule)
      if (runJs !== undefined) {
        return { argv0: process.execPath, script: runJs, source: 'bundled', packageDir: dirname(fromModule) }
      }
    }
  }

  for (const root of globalRoots()) {
    const pkgJsonPath = tryResolvePackageJson(root)
    if (pkgJsonPath === undefined) continue
    const runJs = scriptFromPackageJson(pkgJsonPath)
    if (runJs !== undefined) {
      return { argv0: process.execPath, script: runJs, source: 'global', packageDir: dirname(pkgJsonPath) }
    }
  }

  return { argv0: process.execPath, script: undefined, source: 'missing' }
}

function parseJson(text) {
  const trimmed = text.trim()
  if (trimmed.length === 0) return undefined
  // Tolerate a leading tip line the CLI prints to stdout.
  const start = trimmed.indexOf('{')
  if (start < 0) return undefined
  try {
    return JSON.parse(trimmed.slice(start))
  } catch {
    return undefined
  }
}

function firstLine(text) {
  const line = String(text ?? '')
    .split(/\r?\n/)
    .map((entry) => entry.trim())
    .find((entry) => entry.length > 0)
  return line ?? ''
}

function looksLikeNetwork(stderr) {
  const lower = stderr.toLowerCase()
  return NETWORK_HINTS.some((hint) => lower.includes(hint))
}

function retryAfterFrom(stderr) {
  const match = /retry[- ]after["'\s:]+(\d{1,6})/i.exec(stderr)
  if (match === null) return undefined
  const seconds = Number(match[1])
  return Number.isFinite(seconds) && seconds > 0 ? seconds : undefined
}

/**
 * Interpret one CLI result according to the four output kinds.
 * @param {object} input - the raw result.
 * @returns {unknown} the payload of a successful call.
 * @throws {CliError} for every failure shape.
 */
export function interpretResult({ kind = 'envelope', stdout, stderr, exitCode, command = 'agently-cli' }) {
  const stderrText = typeof stderr === 'string' ? stderr : ''

  if (exitCode === null) {
    throw new CliError(`${command} was cancelled`, {
      httpStatus: 504,
      cancelled: true,
      type: 'cancelled',
      detail: redact(firstLine(stderrText)),
    })
  }

  const json = kind === 'version' ? undefined : parseJson(stdout)

  // A well-formed failure envelope wins over the exit code.
  if (json !== undefined && json !== null && typeof json === 'object' && json.ok === false) {
    const error = json.error ?? {}
    const code = typeof error.code === 'number' ? error.code : undefined
    const type = typeof error.type === 'string' ? error.type : 'business'
    const message = typeof error.message === 'string' && error.message.length > 0
      ? redact(error.message)
      : `${command} failed`
    if (type === 'rate_limited' || exitCode === 7 || code === 429) {
      throw new CliError(message, {
        httpStatus: 429,
        type: 'rate_limited',
        code,
        retryAfter: retryAfterFrom(stderrText),
        detail: redact(firstLine(stderrText)),
      })
    }
    if (type === 'unauthorized' || exitCode === 3 || code === 401) {
      throw new CliError(message, { httpStatus: 401, type: 'unauthorized', code, detail: redact(firstLine(stderrText)) })
    }
    const status = code !== undefined && code >= 400 && code < 500 ? code : 502
    throw new CliError(message, { httpStatus: status, type, code, detail: redact(firstLine(stderrText)) })
  }

  if (exitCode === 0) {
    if (kind === 'version') {
      return String(stdout ?? '').trim()
    }
    if (json !== undefined) return json
    // A flat payload that we could not parse still means "no envelope".
    throw new CliError(`${command} returned unparsable output`, {
      httpStatus: 502,
      retryable: true,
      type: 'protocol',
      detail: redact(firstLine(stdout) || firstLine(stderrText)),
    })
  }

  // Non-zero without a usable envelope: classify by exit code, then by hint.
  const line = redact(firstLine(stderrText))
  if (exitCode === 3) {
    throw new CliError('authorization expired', { httpStatus: 401, type: 'unauthorized', detail: line })
  }
  if (exitCode === 7) {
    throw new CliError('rate limited', {
      httpStatus: 429,
      type: 'rate_limited',
      retryAfter: retryAfterFrom(stderrText),
      detail: line,
    })
  }
  if (exitCode === 8) {
    throw new CliError('confirmation token required', { httpStatus: 409, type: 'confirmation', detail: line })
  }
  if (exitCode === 6) {
    const code = typeof json?.error?.code === 'number' ? json.error.code : undefined
    throw new CliError(redact(json?.error?.message) || 'request rejected', {
      httpStatus: code !== undefined && code >= 400 && code < 500 ? code : 400,
      type: 'business',
      code,
      detail: line,
    })
  }
  if (exitCode === 1) {
    const network = looksLikeNetwork(stderrText)
    throw new CliError(network ? 'mail service is unreachable' : line || 'invalid command arguments', {
      httpStatus: network ? 502 : 400,
      retryable: network,
      type: network ? 'network' : 'usage',
      detail: line,
    })
  }
  // Unknown exit code: echo the original text and never retry.
  throw new CliError(line || `${command} exited with ${exitCode}`, {
    httpStatus: 500,
    type: 'unknown',
    detail: line,
  })
}

function readCollected(reader) {
  if (reader === undefined) return { text: '', truncated: false }
  const first = reader.readFrom(0)
  let text = first.text
  let truncated = first.lossy
  if (first.lossy && typeof first.spillPath === 'string') {
    try {
      text = readFileSync(first.spillPath, 'utf8')
      truncated = false
    } catch {
      // Keep the retained tail; it is still the best answer available.
    }
  }
  if (typeof first.spillPath === 'string') {
    try {
      unlinkSync(first.spillPath)
    } catch {
      // The spill directory may already be gone; nothing to recover.
    }
  }
  return { text, truncated }
}

/**
 * The CLI runner: one instance per plugin activation.
 */
export class CliRunner {
  /**
   * @param {{ctx: object, config: object, logger?: object}} options - owning context and configuration.
   */
  constructor({ ctx, config, logger }) {
    this.ctx = ctx
    this.config = config
    this.logger = logger
    this.resolved = undefined
    this.installRoot = undefined
  }

  /** @returns {{argv0: string, script?: string, source: string, packageDir?: string}} */
  location() {
    if (this.resolved === undefined) this.resolved = resolveCli(this.config)
    return this.resolved
  }

  /** Drop the cached resolution after an install action. */
  invalidate() {
    this.resolved = undefined
    this.versionText = undefined
  }

  /** @returns {boolean} whether a runnable CLI was found. */
  available() {
    return this.location().source !== 'missing'
  }

  buildArgv(args) {
    assertSafeArgs(args)
    const location = this.location()
    if (location.source === 'missing') {
      throw new CliError('agently-cli is not installed', {
        httpStatus: 503,
        type: 'cli_missing',
        detail: 'No bundled copy and no global install were found.',
      })
    }
    const argv = location.script === undefined ? [location.argv0] : [location.argv0, location.script]
    return [...argv, ...args]
  }

  /**
   * Spawn one CLI command and collect its output.
   * @param {readonly string[]} args - arguments after the program name.
   * @param {{cwd: string, timeoutMs?: number, signal?: AbortSignal, kind?: string, command?: string}} options - execution options.
   * @returns {Promise<{stdout: string, stderr: string, exitCode: number|null}>} the raw result.
   */
  async runRaw(args, options) {
    const cwd = options.cwd
    const timeoutMs = options.timeoutMs ?? TIMEOUTS.readonly
    const controller = new AbortController()
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)
    timer.unref?.()
    const onAbort = () => controller.abort()
    if (options.signal !== undefined) {
      if (options.signal.aborted) controller.abort()
      else options.signal.addEventListener('abort', onAbort, { once: true })
    }

    const handle = this.ctx.subprocess.spawn({
      argv: this.buildArgv(args),
      cwd,
      graceMs: 5000,
      signal: controller.signal,
      stdio: {
        stdin: 'ignore',
        stdout: { maxBytes: 8 << 20, spill: { maxBytes: 32 << 20 } },
        stderr: { maxBytes: 1 << 20 },
      },
    })

    let outcome
    try {
      outcome = await handle.done
    } finally {
      clearTimeout(timer)
      options.signal?.removeEventListener('abort', onAbort)
    }

    const stdout = readCollected(handle.collected.stdout)
    const stderr = readCollected(handle.collected.stderr)
    if (timedOut) {
      throw new CliError(`${options.command ?? 'agently-cli'} timed out`, {
        httpStatus: 504,
        cancelled: true,
        type: 'timeout',
        detail: `no result within ${timeoutMs} ms`,
      })
    }
    return { stdout: stdout.text, stderr: stderr.text, exitCode: outcome.exitCode }
  }

  /**
   * Run one command and return its parsed payload.
   * @param {readonly string[]} args - CLI arguments.
   * @param {object} options - execution options plus `kind`.
   * @returns {Promise<unknown>} the parsed payload.
   * @throws {CliError} on any failure.
   */
  async run(args, options) {
    const raw = await this.runRaw(args, options)
    const command = options.command ?? args.filter((entry) => entry.startsWith('+') || !entry.startsWith('-'))[0] ?? 'agently-cli'
    return interpretResult({
      kind: options.kind ?? 'envelope',
      stdout: raw.stdout,
      stderr: raw.stderr,
      exitCode: raw.exitCode,
      command,
    })
  }

  /**
   * Run a command whose success payload is `{ok:true, data:…}` and return `data`.
   * @param {readonly string[]} args - CLI arguments.
   * @param {object} options - execution options.
   * @returns {Promise<unknown>} the envelope's `data`.
   */
  async runData(args, options) {
    const envelope = await this.run(args, options)
    if (envelope === null || typeof envelope !== 'object' || envelope.ok !== true) {
      throw new CliError('unexpected CLI output', {
        httpStatus: 502,
        retryable: true,
        type: 'protocol',
        detail: 'the response envelope had no ok:true',
      })
    }
    return envelope.data ?? {}
  }

  /** @returns {Promise<string>} the CLI version string, or a thrown CliError. */
  async version() {
    if (this.versionText !== undefined) return this.versionText
    const text = await this.run(['--version'], {
      cwd: this.config.runtimeDir,
      timeoutMs: TIMEOUTS.readonly,
      kind: 'version',
      command: 'agently-cli --version',
    })
    const match = /(\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?)/.exec(String(text))
    this.versionText = match === null ? String(text).trim() : match[1]
    return this.versionText
  }

  /** @returns {Promise<object>} the `auth status` data. */
  async authStatus() {
    return this.runData(['auth', 'status'], {
      cwd: this.config.runtimeDir,
      timeoutMs: TIMEOUTS.readonly,
      command: 'auth status',
    })
  }

  /** @returns {Promise<object>} the `+me` payload. */
  async me() {
    return this.runData(['+me'], {
      cwd: this.config.runtimeDir,
      timeoutMs: TIMEOUTS.readonly,
      command: '+me',
    })
  }

  /** @returns {string} the absolute directory of the resolved CLI package, when known. */
  packageDir() {
    return this.location().packageDir
  }

  /** @returns {string} the resolved runtime directory used as a general cwd. */
  static cwdFor(config) {
    return isAbsolute(config.runtimeDir) ? config.runtimeDir : resolve(config.runtimeDir)
  }
}
