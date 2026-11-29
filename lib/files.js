/**
 * Filesystem custody: upload staging, download verification, and cleanup.
 *
 * Remote file names are sender-controlled, so a name never reaches a path
 * directly. Download writes happen inside a fresh empty subdirectory created by
 * the CLI itself; this module only accepts a single regular, non-symlink product
 * from that directory before publishing it. A failure is quarantined, never
 * deleted in place: a write escape must not become a delete escape.
 */

import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { constants as fsConstants, createWriteStream } from 'node:fs'
import {
  lstat,
  mkdir,
  open,
  readFile,
  readdir,
  realpath,
  rename,
  rmdir,
  stat,
  unlink,
} from 'node:fs/promises'
import { once } from 'node:events'
import { basename, dirname, extname, join, sep } from 'node:path'
import { Readable } from 'node:stream'

/** Identifier shape for an upload staging directory. */
const UPLOAD_ID_PATTERN = /^up_[0-9a-f]{32}$/
/** Identifier shape for a download sandbox directory. */
const SANDBOX_PATTERN = /^\.dl-[0-9a-f-]{36}$/
/** Windows device names that cannot be used as a file stem. */
const RESERVED_STEMS = new Set([
  'CON',
  'PRN',
  'AUX',
  'NUL',
  ...Array.from({ length: 9 }, (_, index) => `COM${index + 1}`),
  ...Array.from({ length: 9 }, (_, index) => `LPT${index + 1}`),
])

/** A file operation that must surface as a specific HTTP failure. */
export class FileStoreError extends Error {
  constructor(message, options = {}) {
    super(message)
    this.name = 'FileStoreError'
    this.status = options.status ?? 500
    this.code = options.code ?? 'file_error'
  }
}

/**
 * Physical name: ASCII-safe, portable, and stable. Steps run in this order.
 * @param {string} input - a sender-controlled name.
 * @returns {string} a basename made of `[A-Za-z0-9._-]` only.
 */
export function sanitizeFileName(input) {
  const raw = typeof input === 'string' ? input : ''
  // 1. basename, NFC
  let name = basename(raw.replaceAll('\\', '/')).normalize('NFC')
  // 2. control characters, quotes, and separators out
  name = name.replace(/[\u0000-\u001f\u007f"'`<>|?*/:]/g, '')
  // 3. everything outside the ASCII set becomes `_`
  name = name.replace(/[^A-Za-z0-9._-]/g, '_')
  // 4. Windows device names are judged on the stem before the first dot
  const dot = name.indexOf('.')
  const stem = dot < 0 ? name : name.slice(0, dot)
  if (RESERVED_STEMS.has(stem.toUpperCase())) {
    name = dot < 0 ? `${stem}_` : `${stem}_${name.slice(dot)}`
  }
  // 5. trailing dots and spaces are silently truncated by Windows
  name = name.replace(/[. ]+$/g, '')
  // 6. no leading dot or dash
  name = name.replace(/^[.-]+/g, '')
  if (name.length === 0) name = 'file'
  // 7. at most 200 bytes, extension preserved
  if (Buffer.byteLength(name, 'utf8') > 200) {
    const extension = extname(name).slice(0, 32)
    const keep = 200 - Buffer.byteLength(extension, 'utf8')
    name = `${name.slice(0, Math.max(1, keep))}${extension}`
  }
  // 8. never empty
  return name.length === 0 ? 'file' : name
}

/**
 * Display name: keeps non-ASCII characters so a Chinese file name survives, but
 * strips anything that could break a header or a path.
 * @param {string} input - a sender-controlled name.
 * @returns {string} a human-facing name of at most 200 characters.
 */
export function displayFileName(input) {
  const raw = typeof input === 'string' ? input : ''
  let name = basename(raw.replaceAll('\\', '/')).normalize('NFC')
  name = name.replace(/[\u0000-\u001f\u007f"'`]/g, '').replace(/[\\/]/g, '_').trim()
  if (name.length > 200) {
    const extension = extname(name)
    name = `${name.slice(0, Math.max(1, 200 - extension.length))}${extension}`
  }
  return name.length === 0 ? 'file' : name
}

/** @returns {boolean} whether both paths resolve inside `parent`. */
function isInside(parent, child) {
  return child === parent || child.startsWith(parent.endsWith(sep) ? parent : `${parent}${sep}`)
}

/** Remove a directory only when it holds no entries; never recursive. */
async function removeEmptyDirectory(path) {
  try {
    await rmdir(path)
  } catch {
    // Not empty or already gone: leave it for the next sweep.
  }
}

/** Delete one regular file, refusing to follow a link. */
async function removeRegularFile(path) {
  try {
    const info = await lstat(path)
    if (!info.isFile()) return false
    await unlink(path)
    return true
  } catch {
    return false
  }
}

/**
 * Resolve and freeze the three writable bases.
 * @param {{runtimeDir: string, uploadsRoot?: string, attachmentDir?: string}} paths - requested bases.
 * @param {object} logger - context logger.
 * @returns {Promise<{runtimeDir: string, uploadsRoot: string, attachmentDir: string}>} real paths.
 */
export async function prepareBases(paths, logger) {
  const requested = {
    runtimeDir: paths.runtimeDir,
    uploadsRoot: paths.uploadsRoot ?? join(paths.runtimeDir, 'uploads'),
    attachmentDir: paths.attachmentDir ?? join(paths.runtimeDir, 'attachments'),
  }
  const resolved = {}
  for (const [key, value] of Object.entries(requested)) {
    await mkdir(value, { recursive: true, mode: 0o700 })
    const info = await lstat(value)
    if (info.isSymbolicLink()) {
      throw new FileStoreError(`${key} must not be a symbolic link`, { status: 500, code: 'base_is_symlink' })
    }
    if (!info.isDirectory()) {
      throw new FileStoreError(`${key} must be a directory`, { status: 500, code: 'base_not_directory' })
    }
    resolved[key] = await realpath(value)
  }
  if (!isInside(resolved.runtimeDir, resolved.uploadsRoot)) {
    throw new FileStoreError('uploadsRoot must live under runtimeDir', {
      status: 500,
      code: 'uploads_root_outside_runtime',
    })
  }
  logger?.info?.('agently-qqmail-panel: writable bases ready')
  return resolved
}

/**
 * Upload staging plus download custody for one activation.
 */
export class FileStore {
  /**
   * @param {{config: object, logger?: object}} options - resolved configuration.
   */
  constructor({ config, logger }) {
    this.config = config
    this.logger = logger
    /** @type {{runtimeDir: string, uploadsRoot: string, attachmentDir: string} | undefined} */
    this.bases = undefined
    /** @type {Map<string, {dir: string, physical: string, display: string, sha256: string, size: number, expiresAt: number}>} */
    this.uploads = new Map()
  }

  /** @returns {Promise<void>} resolves once the bases are frozen. */
  async init() {
    if (this.bases !== undefined) return
    this.bases = await prepareBases(
      {
        runtimeDir: this.config.runtimeDir,
        uploadsRoot: this.config.uploadsRoot,
        attachmentDir: this.config.attachmentDir,
      },
      this.logger,
    )
    await mkdir(join(this.bases.runtimeDir, 'tmp'), { recursive: true, mode: 0o700 })
  }

  /** @returns {{runtimeDir: string, uploadsRoot: string, attachmentDir: string}} the frozen bases. */
  get paths() {
    if (this.bases === undefined) throw new FileStoreError('file store is not initialized', { status: 500 })
    return this.bases
  }

  /**
   * Stream one upload to disk while hashing it.
   * @param {Request} request - the incoming streaming request.
   * @param {string} name - the client-supplied display name.
   * @param {number} maxBytes - the effective per-file cap.
   * @returns {Promise<{id: string, sha256: string, size: number, displayName: string}>} the staged record.
   */
  async saveUpload(request, name, maxBytes) {
    if (request.body === null) {
      throw new FileStoreError('upload has no body', { status: 400, code: 'upload_empty' })
    }
    const uploadId = `up_${randomBytes(16).toString('hex')}`
    const directory = join(this.paths.uploadsRoot, uploadId)
    const physical = sanitizeFileName(name)
    const display = displayFileName(name)
    await mkdir(directory, { mode: 0o700 })
    const filePath = join(directory, physical)
    const sink = createWriteStream(filePath, { flags: 'wx', mode: 0o600 })
    const hash = createHash('sha256')
    let size = 0
    const source = Readable.fromWeb(request.body)
    try {
      for await (const chunk of source) {
        size += chunk.byteLength
        if (size > maxBytes) {
          throw new FileStoreError('upload exceeds the size limit', { status: 413, code: 'upload_too_large' })
        }
        hash.update(chunk)
        if (!sink.write(chunk)) await once(sink, 'drain')
      }
      sink.end()
      await once(sink, 'finish')
    } catch (error) {
      sink.destroy()
      await removeRegularFile(filePath)
      await removeEmptyDirectory(directory)
      if (error instanceof FileStoreError) throw error
      throw new FileStoreError('upload could not be stored', { status: 500, code: 'upload_write_failed' })
    }
    const sha256 = hash.digest('hex')
    this.uploads.set(uploadId, {
      dir: directory,
      physical,
      display,
      sha256,
      size,
      expiresAt: Date.now() + this.config.uploadTtlMs,
    })
    return { id: uploadId, sha256, size, displayName: display }
  }

  /**
   * @param {unknown} uploadId - a client-supplied identifier.
   * @returns {{dir: string, physical: string, display: string, sha256: string, size: number, expiresAt: number} | undefined}
   */
  record(uploadId) {
    if (typeof uploadId !== 'string' || !UPLOAD_ID_PATTERN.test(uploadId)) return undefined
    return this.uploads.get(uploadId)
  }

  /**
   * Release a staged upload immediately.
   * @param {unknown} uploadId - a client-supplied identifier.
   * @returns {Promise<boolean>} whether anything was released.
   */
  async discardUpload(uploadId) {
    if (typeof uploadId !== 'string' || !UPLOAD_ID_PATTERN.test(uploadId)) {
      throw new FileStoreError('unknown upload id', { status: 400, code: 'upload_id_invalid' })
    }
    const record = this.uploads.get(uploadId)
    if (record === undefined) {
      throw new FileStoreError('unknown upload id', { status: 404, code: 'upload_not_found' })
    }
    this.uploads.delete(uploadId)
    // Never `recursive: true`: list, unlink the regular entries, then rmdir.
    await removeDirectoryContents(record.dir)
    return true
  }

  /**
   * Re-hash staged files so a file swapped after review cannot be sent.
   * @param {Array<{id: string}>} requested - uploads referenced by the payload.
   * @returns {Promise<Array<{id: string, sha256: string, size: number, displayName: string, relativePath: string, absolutePath: string}>>} verified records.
   */
  async verifyUploads(requested) {
    const out = []
    for (const entry of requested) {
      const record = this.record(entry.id)
      if (record === undefined) {
        throw new FileStoreError('a staged upload is no longer available', { status: 409, code: 'upload_missing' })
      }
      const path = join(record.dir, record.physical)
      const info = await lstat(path)
      if (!info.isFile() || info.isSymbolicLink()) {
        throw new FileStoreError('a staged upload is not a regular file', { status: 409, code: 'upload_replaced' })
      }
      const buffer = await readFile(path)
      const sha256 = createHash('sha256').update(buffer).digest('hex')
      if (sha256 !== record.sha256 || buffer.byteLength !== record.size) {
        throw new FileStoreError('a staged upload changed after review', {
          status: 409,
          code: 'upload_changed',
        })
      }
      out.push({
        id: entry.id,
        sha256,
        size: record.size,
        displayName: record.display,
        relativePath: join('uploads', entry.id, record.physical),
        absolutePath: path,
      })
    }
    return out
  }

  /**
   * @param {readonly string[]} uploadIds - ids to release after a terminal send.
   * @returns {Promise<void>} resolves once staging directories are gone.
   */
  async releaseUploads(uploadIds) {
    for (const id of uploadIds) {
      const record = this.record(id)
      if (record === undefined) continue
      this.uploads.delete(id)
      await removeDirectoryContents(record.dir)
    }
  }

  /** @returns {Array<{id: string, displayName: string, size: number, expiresAt: number}>} staged uploads. */
  stagedUploads() {
    return [...this.uploads.entries()].map(([id, record]) => ({
      id,
      displayName: record.display,
      size: record.size,
      expiresAt: record.expiresAt,
    }))
  }

  /**
   * Create the empty sandbox directory that becomes the CLI's `--output`.
   * @returns {string} the sandbox basename, relative to the attachment directory.
   */
  createSandbox() {
    return `.dl-${randomUUID()}`
  }

  /**
   * Accept or quarantine the single product of a download sandbox.
   * @param {string} sandboxName - the sandbox basename returned by {@link createSandbox}.
   * @returns {Promise<{path: string, name: string, size: number}>} the verified product.
   */
  async takeDownload(sandboxName) {
    if (!SANDBOX_PATTERN.test(sandboxName)) {
      throw new FileStoreError('invalid download sandbox', { status: 400, code: 'sandbox_invalid' })
    }
    const sandboxPath = join(this.paths.attachmentDir, sandboxName)
    const sandboxInfo = await lstat(sandboxPath).catch(() => undefined)
    if (sandboxInfo === undefined || !sandboxInfo.isDirectory() || sandboxInfo.isSymbolicLink()) {
      throw new FileStoreError('the download sandbox is missing or not a directory', {
        status: 502,
        code: 'download_missing',
      })
    }
    const realSandbox = await realpath(sandboxPath)
    if (!isInside(this.paths.attachmentDir, realSandbox)) {
      await this.quarantine(sandboxName)
      throw new FileStoreError('the download sandbox escaped the attachment directory', {
        status: 502,
        code: 'download_escape',
      })
    }
    const entries = (await readdir(realSandbox, { withFileTypes: true })).filter(
      (entry) => entry.name !== '.' && entry.name !== '..',
    )
    if (entries.length !== 1) {
      await this.quarantine(sandboxName)
      throw new FileStoreError('the download produced an unexpected number of files', {
        status: 502,
        code: 'download_shape',
      })
    }
    const productPath = join(realSandbox, entries[0].name)
    const productInfo = await lstat(productPath)
    if (productInfo.isSymbolicLink() || !productInfo.isFile()) {
      await this.quarantine(sandboxName)
      throw new FileStoreError('the downloaded product is not a regular file', {
        status: 502,
        code: 'download_not_file',
      })
    }
    const realProduct = await realpath(productPath)
    if (dirname(realProduct) !== realSandbox) {
      await this.quarantine(sandboxName)
      throw new FileStoreError('the downloaded product left its sandbox', {
        status: 502,
        code: 'download_escape',
      })
    }
    return { path: realProduct, name: entries[0].name, size: productInfo.size }
  }

  /**
   * Move a verified product into the attachment root under a portable name.
   * @param {{path: string, name: string, size: number}} product - the verified product.
   * @param {string} sandboxName - its sandbox, removed once empty.
   * @returns {Promise<{name: string, displayName: string, size: number, path: string}>} the published file.
   */
  async publish(product, sandboxName) {
    const display = displayFileName(product.name)
    const target = await this.#uniqueTarget(sanitizeFileName(product.name))
    await rename(product.path, target.path)
    await removeEmptyDirectory(join(this.paths.attachmentDir, sandboxName))
    return { name: target.name, displayName: display, size: product.size, path: target.path }
  }

  /**
   * Isolate a sandbox without deleting anything.
   * @param {string} sandboxName - the sandbox basename.
   * @returns {Promise<string>} the quarantine location.
   */
  async quarantine(sandboxName) {
    const source = join(this.paths.attachmentDir, sandboxName)
    const quarantineRoot = join(this.paths.attachmentDir, 'quarantine')
    await mkdir(quarantineRoot, { recursive: true, mode: 0o700 })
    const destination = join(quarantineRoot, sandboxName)
    try {
      await rename(source, destination)
    } catch {
      return destination
    }
    this.logger?.warn?.(`agently-qqmail-panel: quarantined a suspicious download as ${sandboxName}`)
    return destination
  }

  /**
   * Open a published file for streaming without following a final symlink.
   * @param {string} path - the file to open.
   * @returns {Promise<{handle: import('node:fs/promises').FileHandle, size: number}>} an open handle.
   */
  async openVerified(path) {
    const handle = await open(path, fsConstants.O_RDONLY | fsConstants.O_NOFOLLOW)
    const info = await handle.stat()
    if (!info.isFile()) {
      await handle.close()
      throw new FileStoreError('attachment is not a regular file', { status: 500, code: 'attachment_not_file' })
    }
    return { handle, size: info.size }
  }

  async #uniqueTarget(physical) {
    const extension = extname(physical)
    const stem = extension.length > 0 ? physical.slice(0, -extension.length) : physical
    for (let index = 0; index < 1000; index += 1) {
      const name = index === 0 ? physical : `${stem}-${index}${extension}`
      const path = join(this.paths.attachmentDir, name)
      try {
        await lstat(path)
        continue
      } catch {
        return { name, path }
      }
    }
    throw new FileStoreError('could not allocate a file name', { status: 500, code: 'name_exhausted' })
  }

  /**
   * Report the attachment footprint, including quarantine.
   * @returns {Promise<{files: number, bytes: number}>} usage totals.
   */
  async usage() {
    let files = 0
    let bytes = 0
    const entries = await readdir(this.paths.attachmentDir, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (entry.name === 'quarantine') {
        const inner = await readdir(join(this.paths.attachmentDir, 'quarantine'), { withFileTypes: true }).catch(() => [])
        for (const child of inner) {
          const info = await lstat(join(this.paths.attachmentDir, 'quarantine', child.name)).catch(() => undefined)
          if (info?.isFile()) {
            files += 1
            bytes += info.size
          }
        }
        continue
      }
      if (!entry.isFile()) continue
      const info = await lstat(join(this.paths.attachmentDir, entry.name)).catch(() => undefined)
      if (info?.isFile()) {
        files += 1
        bytes += info.size
      }
    }
    return { files, bytes }
  }

  /**
   * Describe what a cleanup at `cutoff` would remove, for the review card.
   * @param {number} cutoff - epoch milliseconds; only older entries count.
   * @returns {Promise<{uploads: Array<{id: string, displayName: string, size: number}>, files: Array<{name: string, size: number}>, removed: number, freed: number}>} the plan.
   */
  async planCleanup(cutoff) {
    const uploads = []
    for (const [id, record] of this.uploads) {
      if (record.expiresAt <= cutoff) uploads.push({ id, displayName: record.display, size: record.size })
    }
    const retentionCutoff = cutoff - this.config.attachmentRetentionDays * 86_400_000
    const files = []
    const entries = await readdir(this.paths.attachmentDir, { withFileTypes: true }).catch(() => [])
    for (const entry of entries) {
      if (!entry.isFile()) continue
      const path = join(this.paths.attachmentDir, entry.name)
      const info = await lstat(path).catch(() => undefined)
      if (info?.isFile() && info.mtimeMs <= retentionCutoff) files.push({ name: entry.name, size: info.size })
    }
    const removed = uploads.length + files.length
    const freed = [...uploads.map((entry) => entry.size), ...files.map((entry) => entry.size)].reduce((a, b) => a + b, 0)
    return { uploads, files, removed, freed }
  }

  /**
   * Delete the expired entries captured by a review plan.
   * @param {{uploads: Array<{id: string}>, files: Array<{name: string}>}} plan - the reviewed plan.
   * @returns {Promise<{removed: number, freed: number}>} what was actually deleted.
   */
  async applyCleanup(plan) {
    let removed = 0
    let freed = 0
    for (const entry of plan.uploads) {
      const record = this.record(entry.id)
      if (record === undefined) continue
      this.uploads.delete(entry.id)
      const path = join(record.dir, record.physical)
      if (await removeRegularFile(path)) {
        removed += 1
        freed += record.size
      }
      await removeEmptyDirectory(record.dir)
    }
    for (const entry of plan.files) {
      const path = join(this.paths.attachmentDir, entry.name)
      const info = await lstat(path).catch(() => undefined)
      if (info?.isFile() && dirname(path) === this.paths.attachmentDir) {
        const size = info.size
        if (await removeRegularFile(path)) {
          removed += 1
          freed += size
        }
      }
    }
    await this.enforceQuota()
    return { removed, freed }
  }

  /** Delete attachment files beyond the configured byte quota, oldest first. */
  async enforceQuota() {
    const quota = this.config.attachmentQuotaBytes
    let { bytes } = await this.usage()
    if (bytes <= quota) return
    const entries = await readdir(this.paths.attachmentDir, { withFileTypes: true }).catch(() => [])
    const candidates = []
    for (const entry of entries) {
      if (!entry.isFile()) continue
      const path = join(this.paths.attachmentDir, entry.name)
      const info = await lstat(path).catch(() => undefined)
      if (info?.isFile()) candidates.push({ path, size: info.size, mtimeMs: info.mtimeMs })
    }
    candidates.sort((a, b) => a.mtimeMs - b.mtimeMs)
    for (const candidate of candidates) {
      if (bytes <= quota) break
      if (dirname(candidate.path) !== this.paths.attachmentDir) continue
      if (await removeRegularFile(candidate.path)) bytes -= candidate.size
    }
  }

  /**
   * Remove expired staging directories and stale download sandboxes on start.
   * @returns {Promise<{uploads: number, sandboxes: number}>} how many were swept.
   */
  async sweepOnStart() {
    let uploads = 0
    let sandboxes = 0
    const staging = await readdir(this.paths.uploadsRoot, { withFileTypes: true }).catch(() => [])
    for (const entry of staging) {
      if (!entry.isDirectory() || !UPLOAD_ID_PATTERN.test(entry.name)) continue
      if (this.uploads.has(entry.name)) continue
      await removeDirectoryContents(join(this.paths.uploadsRoot, entry.name))
      uploads += 1
    }
    const attachmentEntries = await readdir(this.paths.attachmentDir, { withFileTypes: true }).catch(() => [])
    for (const entry of attachmentEntries) {
      if (!entry.isDirectory() || !SANDBOX_PATTERN.test(entry.name)) continue
      await removeDirectoryContents(join(this.paths.attachmentDir, entry.name))
      sandboxes += 1
    }
    return { uploads, sandboxes }
  }

  /** Drop expired staging records, leaving their files to the on-disk sweep. */
  sweepUploads() {
    const now = Date.now()
    for (const [id, record] of this.uploads) {
      if (record.expiresAt <= now) this.uploads.delete(id)
    }
  }
}

/** Remove every regular entry of a directory, then the directory itself. */
async function removeDirectoryContents(directory) {
  const entries = await readdir(directory, { withFileTypes: true }).catch(() => [])
  for (const entry of entries) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      await removeDirectoryContents(path)
      continue
    }
    await removeRegularFile(path)
  }
  await removeEmptyDirectory(directory)
}

/** @returns {Promise<number>} the size of one file, or 0. */
export async function safeSize(path) {
  try {
    const info = await stat(path)
    return info.isFile() ? info.size : 0
  } catch {
    return 0
  }
}

/** Best-effort removal of a temporary file. */
export async function removeTempFile(path) {
  try {
    await unlink(path)
  } catch {
    // Already gone.
  }
}
