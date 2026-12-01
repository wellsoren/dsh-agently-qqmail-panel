/**
 * New-mail watcher: one long-lived `message +watch --msg-format event` process.
 *
 * Only ids cross this channel. The event mode emits `{dir, message_id,
 * occurred_at}` and no mail content at all, so the push path never bypasses the
 * `/message` sanitizing route; opening a message is still the only way a body
 * reaches the browser.
 *
 * The stream is best-effort by nature: sleep, network loss, or an expired grant
 * all break it. This module therefore owns reconnection, and reports its state
 * so the panel can say "not listening" instead of silently pretending.
 */

import { CliError } from './cli.js'

/** Folders the watcher reports on. */
const DIRS = new Set(['inbox', 'sent', 'trash', 'spam'])
/** Message id shape accepted from the stream. */
const MESSAGE_ID = /^msg_[A-Za-z0-9_-]{1,120}$/
/** A single NDJSON line is tiny; anything larger is discarded as junk. */
const MAX_LINE_BYTES = 64 * 1024
/** Restart delays, in milliseconds, tried in order before giving up. */
const BACKOFF = [1000, 2000, 5000, 15_000, 30_000, 60_000]

/**
 * Watches one mailbox for new-mail events and keeps a small ring buffer of what
 * it saw, so any number of panel tabs can read from one stream.
 */
export class MailWatcher {
  /**
   * @param {{ctx: object, config: object, cli: object, logger?: object, spawn?: Function}} options - collaborators.
   */
  constructor({ ctx, config, cli, logger, spawn }) {
    this.ctx = ctx
    this.config = config
    this.cli = cli
    this.logger = logger
    this.spawnImpl = spawn ?? ((spec) => ctx.subprocess.spawn(spec))
    this.seq = 0
    /** @type {Array<{seq: number, dir: string, id: string, at: string}>} */
    this.events = []
    /** @type {'stopped'|'starting'|'running'|'unauthorized'|'unavailable'|'failed'} */
    this.state = 'stopped'
    this.error = undefined
    this.restarts = 0
    this.lastEventAt = undefined
    this.startedAt = undefined
    this.handle = undefined
    this.controller = undefined
    this.timer = undefined
    this.disposed = false
    this.buffer = ''
  }

  /** Begin watching. Idempotent, and a no-op after {@link dispose}. */
  start() {
    if (this.disposed) return
    if (this.state === 'running' || this.state === 'starting') return
    if (this.config.watch === false) {
      this.state = 'stopped'
      return
    }
    this.#launch()
  }

  /** Stop watching and drop any pending restart. */
  stop() {
    this.#clearRestart()
    this.controller?.abort()
    this.controller = undefined
    try {
      this.handle?.terminate?.()
    } catch {
      // The range is already gone.
    }
    this.handle = undefined
    this.state = 'stopped'
  }

  /** Permanent shutdown, used when the plugin unloads. */
  dispose() {
    this.disposed = true
    this.stop()
    this.events = []
  }

  /**
   * Read the events that arrived after a sequence number.
   * @param {number} since - the last sequence the caller has seen.
   * @returns {{seq: number, events: Array<object>}} the delta and the current head.
   */
  since(since) {
    const events = this.events.filter((event) => event.seq > since)
    return { seq: this.seq, events }
  }

  /** @returns {object} a serializable status for `/doctor` and `/events`. */
  status() {
    return {
      state: this.state,
      lastEventAt: this.lastEventAt,
      restarts: this.restarts,
      ...(this.error === undefined ? {} : { error: this.error }),
    }
  }

  #clearRestart() {
    if (this.timer !== undefined) {
      clearTimeout(this.timer)
      this.timer = undefined
    }
  }

  #launch() {
    this.#clearRestart()
    let argv
    try {
      argv = this.cli.buildArgv(['message', '+watch', '--msg-format', 'event'])
    } catch (error) {
      this.state = error instanceof CliError && error.type === 'cli_missing' ? 'unavailable' : 'failed'
      this.error = error instanceof Error ? error.message : String(error)
      return
    }

    const controller = new AbortController()
    this.controller = controller
    this.state = 'starting'
    this.buffer = ''

    let handle
    try {
      handle = this.spawnImpl({
        argv,
        cwd: this.config.runtimeDir,
        graceMs: 5000,
        signal: controller.signal,
        stdio: {
          stdin: 'ignore',
          // A raw pipe, not collect mode: a long-lived stream would otherwise
          // grow a spill file for as long as the plugin runs.
          stdout: 'pipe',
          stderr: { maxBytes: 1 << 20 },
        },
      })
    } catch (error) {
      this.state = 'failed'
      this.error = error instanceof Error ? error.message : String(error)
      this.#scheduleRestart(undefined)
      return
    }

    this.handle = handle
    this.startedAt = Date.now()
    // The process is up: the stream is a long poll, so there is no "connected"
    // event to wait for. Idle with no events is the normal steady state.
    this.state = 'running'
    if (typeof handle.stdout?.setEncoding === 'function') handle.stdout.setEncoding('utf8')
    handle.stdout?.on('data', (chunk) => this.#onChunk(chunk))
    handle.stdout?.on('error', () => {})

    void handle.done
      .then((outcome) => this.#onExit(outcome?.exitCode ?? null))
      .catch((error) => {
        this.error = error instanceof Error ? error.message : String(error)
        this.#onExit(null)
      })
  }

  #onChunk(chunk) {
    this.buffer += typeof chunk === 'string' ? chunk : String(chunk)
    if (this.buffer.length > MAX_LINE_BYTES && !this.buffer.includes('\n')) {
      // A stream without newlines is not our protocol; drop it rather than
      // accumulating without bound.
      this.buffer = ''
      return
    }
    let index = this.buffer.indexOf('\n')
    while (index >= 0) {
      const line = this.buffer.slice(0, index).trim()
      this.buffer = this.buffer.slice(index + 1)
      if (line.length > 0) this.#onLine(line)
      index = this.buffer.indexOf('\n')
    }
    if (this.buffer.length > MAX_LINE_BYTES) this.buffer = ''
  }

  #onLine(line) {
    let parsed
    try {
      parsed = JSON.parse(line)
    } catch {
      return
    }
    if (parsed === null || typeof parsed !== 'object') return
    // An unknown folder is dropped rather than relabelled: a future folder must
    // not silently count as inbox and inflate its badge.
    const dir = typeof parsed.dir === 'string' && DIRS.has(parsed.dir) ? parsed.dir : undefined
    const id = typeof parsed.message_id === 'string' && MESSAGE_ID.test(parsed.message_id) ? parsed.message_id : undefined
    if (dir === undefined || id === undefined) return
    const at = typeof parsed.occurred_at === 'string' && parsed.occurred_at.length > 0 ? parsed.occurred_at : new Date().toISOString()
    this.seq += 1
    const event = { seq: this.seq, dir, id, at }
    this.events.push(event)
    const limit = this.config.watchBufferSize ?? 50
    while (this.events.length > limit) this.events.shift()
    this.lastEventAt = Date.now()
    this.restarts = 0
    this.error = undefined
    this.state = 'running'
    // Lets the Host drop whatever it cached for that folder: a 60-second list
    // cache must not hide the very mail that just arrived.
    this.onEvent?.(event)
  }

  #onExit(exitCode) {
    this.handle = undefined
    this.controller = undefined
    if (this.disposed || this.state === 'stopped' || this.state === 'unavailable') return
    if (exitCode === 3) {
      // The grant is gone; restarting would only burn quota against a 401.
      this.state = 'unauthorized'
      this.error = 'authorization expired'
      return
    }
    if (exitCode === 7) {
      // A rate-limited watch must not hammer the same exhausted account quota:
      // every retry is another request that delays recovery for the panel.
      this.error = 'rate limited'
      this.#scheduleRestart(exitCode, 60_000)
      return
    }
    this.#scheduleRestart(exitCode)
  }

  #scheduleRestart(exitCode, minimumDelayMs) {
    if (this.disposed) return
    const max = this.config.watchReconnectMax ?? BACKOFF.length
    if (this.restarts >= max) {
      this.state = 'failed'
      if (this.error === undefined) {
        this.error = exitCode === undefined ? 'watch could not start' : `watch exited with ${exitCode}`
      }
      this.logger?.warn?.(`agently-qqmail-panel: mail watcher gave up after ${this.restarts} restarts`)
      return
    }
    const backoff = BACKOFF[Math.min(this.restarts, BACKOFF.length - 1)]
    const delay = minimumDelayMs === undefined ? backoff : Math.max(minimumDelayMs, backoff)
    this.restarts += 1
    this.state = 'starting'
    this.timer = setTimeout(() => {
      this.timer = undefined
      if (this.disposed) return
      this.#launch()
    }, delay)
    this.timer.unref?.()
  }
}
