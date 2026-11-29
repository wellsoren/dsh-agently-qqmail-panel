/**
 * Mail HTML sanitizing and Markdown rendering.
 *
 * A mail HTML parser is mXSS territory, so this module never parses by itself:
 * it configures `sanitize-html` and treats its output as the only trusted HTML.
 */

import sanitizeHtml from 'sanitize-html'
import MarkdownIt from 'markdown-it'

/** Input cap for a rendered body, in bytes. */
export const MAX_BODY_BYTES = 1 << 20
/** Maximum element nesting accepted from a mail body. */
export const MAX_NESTING = 64
/** Maximum number of links surfaced to the reader toolbar. */
const MAX_LINKS = 50
/** Maximum length of one surfaced URL. */
const MAX_LINK_URL = 2048
/** Maximum length of one surfaced link label. */
const MAX_LINK_TEXT = 200

/** Tags whose entire subtree is dropped: they carry active or opaque content. */
const DROP_SUBTREES = [
  'script',
  'style',
  'textarea',
  'option',
  'iframe',
  'object',
  'embed',
  'applet',
  'form',
  'svg',
  'math',
  'template',
  'noscript',
  'title',
  'xmp',
  'noembed',
  'noframes',
]

/** Structural and inline tags a plain mail body may keep. */
const ALLOWED_TAGS = [
  'span',
  'div',
  'p',
  'br',
  'hr',
  'wbr',
  'b',
  'strong',
  'i',
  'em',
  'u',
  'ins',
  's',
  'strike',
  'del',
  'sub',
  'sup',
  'small',
  'big',
  'font',
  'mark',
  'blockquote',
  'pre',
  'code',
  'kbd',
  'samp',
  'var',
  'address',
  'center',
  'ul',
  'ol',
  'li',
  'dl',
  'dt',
  'dd',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'td',
  'th',
  'caption',
  'colgroup',
  'col',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'figure',
  'figcaption',
  'time',
]

/** Presentational attributes kept because they belong to reading, not styling. */
const PRESENTATIONAL = [
  'title',
  'lang',
  'dir',
  'align',
  'valign',
  'width',
  'height',
  'colspan',
  'rowspan',
  'border',
  'cellpadding',
  'cellspacing',
  'bgcolor',
  'color',
  'face',
  'size',
  'role',
  'aria-label',
  'data-blocked-image',
  'data-alt',
]

/** Shared settings; `a` handling differs between the extraction and final pass. */
const BASE_CONFIG = {
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesAppliedToAttributes: ['href', 'src', 'cite', 'action', 'formaction', 'poster', 'xlink:href'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  nonTextTags: DROP_SUBTREES,
  nestingLimit: MAX_NESTING,
  allowedStyles: {},
  parseStyleAttributes: false,
  /** Drop any attribute we did not name, including every `on*`. */
  allowedAttributes: {
    '*': PRESENTATIONAL,
    font: ['color', 'face', 'size'],
    td: ['align', 'valign', 'colspan', 'rowspan', 'width', 'height', 'bgcolor'],
    th: ['align', 'valign', 'colspan', 'rowspan', 'width', 'height', 'bgcolor'],
    table: ['align', 'border', 'cellpadding', 'cellspacing', 'width', 'summary'],
    img: ['alt', 'title', 'width', 'height', 'align'],
    ol: ['start', 'type'],
    ul: ['type'],
  },
}

/** Pass 1 keeps `<a href>` so link extraction reads the sanitizer's own output. */
const LINK_CONFIG = {
  ...BASE_CONFIG,
  // `img` is carried through this pass so the final pass can replace it with an
  // inert placeholder; dropping it here would erase the placeholder target.
  allowedTags: [...ALLOWED_TAGS, 'a', 'img'],
  allowedAttributes: {
    ...BASE_CONFIG.allowedAttributes,
    a: ['href', 'title'],
  },
}

/** The final pass rewrites every interactive element into inert markup. */
const FINAL_CONFIG = {
  ...BASE_CONFIG,
  allowedTags: [...ALLOWED_TAGS, 'img'],
  transformTags: {
    a: (tagName, attribs) => ({ tagName: 'span', attribs: attribs.title === undefined ? {} : { title: attribs.title } }),
    img: (tagName, attribs) => ({
      tagName: 'span',
      attribs: {
        'data-blocked-image': '',
        'data-alt': typeof attribs.alt === 'string' ? attribs.alt.slice(0, 500) : '',
        role: 'img',
        'aria-label': typeof attribs.alt === 'string' && attribs.alt.length > 0 ? attribs.alt.slice(0, 500) : 'image',
      },
    }),
    // A `<base>` or `<meta http-equiv="refresh">` is a document-level navigation
    // and is not covered by `default-src`; both are dropped outright.
    base: () => ({ tagName: 'span', attribs: {}, text: '' }),
    meta: () => ({ tagName: 'span', attribs: {}, text: '' }),
  },
}

const markdown = new MarkdownIt({ html: false, linkify: false, breaks: false, typographer: false })

/** A body that cannot be rendered safely. */
export class BodyRenderError extends Error {
  /** @param {string} code - `body_too_large` or `body_too_deep`. */
  constructor(code) {
    super(code === 'body_too_large' ? 'mail body is too large to render' : 'mail body is nested too deeply')
    this.name = 'BodyRenderError'
    this.code = code
  }
}

/** @returns {string} HTML-escaped text. */
export function escapeHtml(text) {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

/**
 * Reject a body that is too large or too deeply nested before parsing it.
 * @param {string} html - raw mail HTML.
 * @throws {BodyRenderError} when the body exceeds a hard limit.
 */
export function assertRenderable(html) {
  if (Buffer.byteLength(html, 'utf8') > MAX_BODY_BYTES) throw new BodyRenderError('body_too_large')
  if (html.length === 0) return
  if (html.indexOf('>') < 0) return
  let depth = 0
  let maxDepth = 0
  const tag = /<\/?([A-Za-z][A-Za-z0-9:-]*)/g
  let match
  while ((match = tag.exec(html)) !== null) {
    const isClose = html.charCodeAt(match.index + 1) === 47 /* / */
    if (isClose) depth = Math.max(0, depth - 1)
    else {
      depth += 1
      if (depth > maxDepth) maxDepth = depth
      if (maxDepth > MAX_NESTING) throw new BodyRenderError('body_too_deep')
    }
  }
}

function decodeEntities(text) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

/**
 * Extract a bounded, https-only link list from already-sanitized HTML.
 * @param {string} html - output of the link-preserving pass.
 * @returns {Array<{text: string, url: string}>} the surfaced links.
 */
export function extractLinks(html) {
  const links = []
  const seen = new Set()
  const anchor = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi
  let match
  while ((match = anchor.exec(html)) !== null) {
    if (links.length >= MAX_LINKS) break
    const hrefMatch = /\bhref\s*=\s*"([^"]*)"/i.exec(match[1])
    if (hrefMatch === null) continue
    const raw = decodeEntities(hrefMatch[1]).trim()
    if (raw.length === 0 || raw.length > MAX_LINK_URL) continue
    let parsed
    try {
      parsed = new URL(raw)
    } catch {
      continue
    }
    // Only https is surfaced; http would downgrade the reader's transport.
    if (parsed.protocol !== 'https:') continue
    // Strip credentials so a mail cannot phish through a userinfo prefix.
    parsed.username = ''
    parsed.password = ''
    const url = parsed.toString()
    if (seen.has(url)) continue
    seen.add(url)
    const text = decodeEntities(match[2].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim().slice(0, MAX_LINK_TEXT)
    links.push({ text: text.length > 0 ? text : parsed.hostname, url })
  }
  return links
}

/**
 * Sanitize mail HTML and return inert markup plus the link list.
 * @param {string} html - raw mail HTML.
 * @returns {{html: string, links: Array<{text: string, url: string}>}} the rendered pair.
 */
export function sanitizeMessageHtml(html) {
  const raw = typeof html === 'string' ? html : ''
  assertRenderable(raw)
  if (raw.trim().length === 0) return { html: '', links: [] }
  const withLinks = sanitizeHtml(raw, LINK_CONFIG)
  const links = extractLinks(withLinks)
  const final = sanitizeHtml(withLinks, FINAL_CONFIG)
  return { html: final, links }
}

/**
 * Render a plain-text body: escaped inside `<pre>` so whitespace survives with
 * no author CSS (the iframe CSP blocks inline styles).
 * @param {string} text - plain text body.
 * @returns {string} inert HTML.
 */
export function renderPlainBody(text) {
  const raw = typeof text === 'string' ? text : ''
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) throw new BodyRenderError('body_too_large')
  return `<pre>${escapeHtml(raw)}</pre>`
}

/**
 * Render a Markdown body, then sanitize the result.
 * @param {string} text - Markdown source.
 * @returns {{html: string, links: Array<{text: string, url: string}>}} the rendered pair.
 */
export function renderMarkdownBody(text) {
  const raw = typeof text === 'string' ? text : ''
  if (Buffer.byteLength(raw, 'utf8') > MAX_BODY_BYTES) throw new BodyRenderError('body_too_large')
  return sanitizeMessageHtml(markdown.render(raw))
}

/**
 * Wrap rendered markup for the reader iframe: payload first, CSP meta after
 * sanitizing so the sanitizer never sees an unknown tag.
 * @param {string} html - inert markup.
 * @returns {string} a complete srcdoc document.
 */
export function buildSrcDoc(html) {
  const csp = "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; img-src data:\">"
  return `<!doctype html><html><head>${csp}</head><body>${html}</body></html>`
}
