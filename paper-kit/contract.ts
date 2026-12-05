/**
 * The contract between a paper bundle and the site.
 *
 * The build command writes a bundle that follows this file. The site checks
 * each uploaded bundle against the same file. This file has no dependency, so
 * the Payload config, the site, and the build command can all read it.
 *
 * Change `BUNDLE_FORMAT` when an old bundle cannot work with the new rules.
 */

export const BUNDLE_FORMAT = 1

/** The site puts the address of the unpacked bundle in the place of this text. */
export const BASE_TOKEN = '__BUNDLE_BASE__'

/**
 * Classes of the site that a bundle can use in its HTML.
 *
 * The site compiles its CSS Modules, so the real class names change with each
 * site build. A bundle writes `sw:site.prose`, and the site puts the real name
 * there when it renders the page.
 */
export const SHARED_CLASSES = {
  site: ['section', 'sectionRule', 'eyebrow', 'eyebrowAccent', 'prose'],
  paper: ['ack'],
} as const

export type SharedModule = keyof typeof SHARED_CLASSES

export function classToken(module: SharedModule, name: string) {
  return `sw:${module}.${name}`
}

/** Finds each class token. Make a new expression for each use, because it keeps a position. */
export function classTokenPattern() {
  return /sw:([a-z]+)\.([A-Za-z][A-Za-z0-9_-]*)/g
}

export function isSharedClass(module: string, name: string) {
  const list: readonly string[] | undefined = SHARED_CLASSES[module as SharedModule]
  return Boolean(list?.includes(name))
}

/** File types that a bundle can hold. */
export const BUNDLE_EXTENSIONS = ['html', 'css', 'js', 'json', 'csv', 'png', 'jpg', 'jpeg', 'webp', 'avif', 'svg', 'm4a', 'mp3', 'woff2']

export const BUNDLE_CONTENT_TYPES: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  json: 'application/json; charset=utf-8',
  csv: 'text/csv; charset=utf-8',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  woff2: 'font/woff2',
}

export const BUNDLE_LIMITS = {
  /** The zip file. */
  zipBytes: 40 * 1024 * 1024,
  /** All files after the unpack step. */
  totalBytes: 80 * 1024 * 1024,
  /** One file after the unpack step. */
  fileBytes: 20 * 1024 * 1024,
  /** One HTML part. The site holds it in memory for each render. */
  htmlBytes: 3 * 1024 * 1024,
  files: 500,
}

/** The tags that a bundle part can use for its root element. */
export const ROOT_TAGS = ['article', 'aside', 'div', 'dl', 'figure', 'footer', 'header', 'main', 'nav', 'ol', 'p', 'section', 'span', 'table', 'ul'] as const

export type BundleContentsItem = { id: string; label: string }

export type BundleManifest = {
  format: typeof BUNDLE_FORMAT
  /** The name of the paper page. The paper record can have a different slug. */
  name: string
  /** Section links for the page header. */
  contents: BundleContentsItem[]
  /** The parts that the site reads. Each value is a path in `files`. */
  entries: { body: string; header?: string; credits?: string; css?: string; js?: string }
  /** Each file of the bundle, with its SHA-256 hash in hex. The manifest is not in this list. */
  files: Record<string, { sha256: string; bytes: number }>
}

const NAME = /^[a-z0-9][a-z0-9-]{0,62}$/
const FILE_PATH = /^[A-Za-z0-9][A-Za-z0-9._-]*(\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/
const SHA256 = /^[a-f0-9]{64}$/
const ENTRY_TYPES = { body: 'html', header: 'html', credits: 'html', css: 'css', js: 'js' } as const

export function extensionOfPath(path: string) {
  const dot = path.lastIndexOf('.')
  return dot === -1 ? '' : path.slice(dot + 1).toLowerCase()
}

/** A safe path in a bundle: no parent directory, no leading slash, and a known file type. */
export function isBundlePath(path: string) {
  return path.length <= 200 && FILE_PATH.test(path) && !path.includes('..') && BUNDLE_EXTENSIONS.includes(extensionOfPath(path))
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * Check a manifest. The function throws an `Error` with a message for the
 * person who made the bundle.
 */
export function parseManifest(value: unknown): BundleManifest {
  if (!isRecord(value)) throw new Error('The manifest must be a JSON object.')
  if (value.format !== BUNDLE_FORMAT) {
    throw new Error(`The bundle format is ${JSON.stringify(value.format)}. This site reads format ${BUNDLE_FORMAT}. Build the bundle again.`)
  }
  if (typeof value.name !== 'string' || !NAME.test(value.name)) {
    throw new Error('The manifest name must use lower-case letters, digits, and hyphens.')
  }

  if (!isRecord(value.files)) throw new Error('The manifest has no file list.')
  const files: BundleManifest['files'] = {}
  for (const [path, entry] of Object.entries(value.files)) {
    if (!isBundlePath(path)) throw new Error(`The manifest names a file that a bundle cannot hold: ${path}`)
    if (!isRecord(entry) || typeof entry.sha256 !== 'string' || !SHA256.test(entry.sha256) || !Number.isInteger(entry.bytes)) {
      throw new Error(`The manifest entry of ${path} needs "sha256" and "bytes".`)
    }
    files[path] = { sha256: entry.sha256, bytes: entry.bytes as number }
  }

  if (!isRecord(value.entries)) throw new Error('The manifest has no "entries" object.')
  const entries: Partial<BundleManifest['entries']> = {}
  for (const [part, extension] of Object.entries(ENTRY_TYPES)) {
    const path = value.entries[part]
    if (path === undefined) continue
    if (typeof path !== 'string' || !files[path] || extensionOfPath(path) !== extension) {
      throw new Error(`The "${part}" entry must name a .${extension} file of the bundle.`)
    }
    entries[part as keyof typeof ENTRY_TYPES] = path
  }
  if (!entries.body) throw new Error('The manifest has no "body" entry.')
  const unknown = Object.keys(value.entries).filter((part) => !(part in ENTRY_TYPES))
  if (unknown.length) throw new Error(`Unknown entry in the manifest: ${unknown.join(', ')}`)

  if (!Array.isArray(value.contents)) throw new Error('The manifest "contents" must be a list.')
  const contents = value.contents.map((item) => {
    if (!isRecord(item) || typeof item.id !== 'string' || typeof item.label !== 'string' || !/^[A-Za-z][\w-]*$/.test(item.id) || !item.label.trim()) {
      throw new Error('Each item of "contents" needs an "id" and a "label".')
    }
    return { id: item.id, label: item.label.trim().slice(0, 80) }
  })

  return { format: BUNDLE_FORMAT, name: value.name, contents, entries: entries as BundleManifest['entries'], files }
}

/** The value of an `integrity` attribute for a SHA-256 hash in hex. */
export function integrityOf(sha256: string) {
  return `sha256-${Buffer.from(sha256, 'hex').toString('base64')}`
}
