import { createHash } from 'node:crypto'

import { unzipSync } from 'fflate'

import {
  BASE_TOKEN,
  BUNDLE_LIMITS,
  ROOT_TAGS,
  classTokenPattern,
  isSharedClass,
  parseManifest,
  type BundleManifest,
} from './contract'

/**
 * Stop HTML that the site cannot put in a page.
 *
 * The build runs this check, and the site runs it again on each upload, so a
 * bundle from a different tool gets the same rules.
 */
export function checkHtml(part: string, html: string, hasFile: (path: string) => boolean) {
  if (Buffer.byteLength(html) > BUNDLE_LIMITS.htmlBytes) {
    throw new Error(`The ${part} HTML is larger than ${BUNDLE_LIMITS.htmlBytes / 1024 / 1024} MB.`)
  }

  for (const [token, module, name] of html.matchAll(classTokenPattern())) {
    if (!isSharedClass(module, name)) {
      throw new Error(`The ${part} uses "${token}", but the site does not share that class. See SHARED_CLASSES in paper-kit/contract.ts.`)
    }
  }

  for (const [, file] of html.matchAll(new RegExp(`${BASE_TOKEN}/([A-Za-z0-9._/-]+)`, 'g'))) {
    if (!hasFile(file)) throw new Error(`The ${part} refers to ${file}, but the bundle has no such file. Check the assets/ directory.`)
  }

  if (/<script\b/i.test(html)) throw new Error(`The ${part} has a <script> element. Put the code in an island.`)
  if (/<(?:iframe|object|embed|base|meta|link|form)\b/i.test(html)) {
    throw new Error(`The ${part} has an element that a paper body cannot use (iframe, object, embed, base, meta, link, or form).`)
  }
  if (/\son[a-z]+\s*=/i.test(html)) throw new Error(`The ${part} has an inline event handler. Put the code in an island.`)
  if (/(?:href|src|action|xlink:href)\s*=\s*["']?\s*(?:javascript|vbscript|data:text\/html)/i.test(html)) {
    throw new Error(`The ${part} has a script address.`)
  }
  // The site puts the root element in the page itself, with no wrapper, so CSS selectors stay the same.
  const root = html.match(/^<([a-z][a-z0-9]*)\b[^>]*>[\s\S]*<\/\1>$/)
  if (!root || rootCount(html) !== 1 || !(ROOT_TAGS as readonly string[]).includes(root[1])) {
    throw new Error(`The ${part} must render one root element, for example one <div>, one <figure>, or one <main>.`)
  }
}

const VOID = new Set(['area', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])

/** The number of elements at the top level of the HTML. */
function rootCount(html: string) {
  let depth = 0
  let roots = 0
  for (const [, close, name, selfClose] of html.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9-]*)\b(?:[^>"']|"[^"]*"|'[^']*')*?(\/?)>/g)) {
    if (close) {
      depth--
      continue
    }
    if (depth === 0) roots++
    if (!VOID.has(name.toLowerCase()) && !selfClose) depth++
  }
  return depth === 0 ? roots : -1
}

export function sha256(data: Uint8Array) {
  return createHash('sha256').update(data).digest('hex')
}

export type OpenedBundle = { manifest: BundleManifest; files: Map<string, Uint8Array>; sha256: string; bytes: number }

/**
 * Open a bundle zip and check all of it: the manifest, the hash and the size
 * of each file, the file list, and the HTML parts.
 *
 * The function throws an `Error` with a message for the person who made the bundle.
 */
export function openBundle(zip: Uint8Array): OpenedBundle {
  if (zip.byteLength > BUNDLE_LIMITS.zipBytes) throw new Error(`The zip is larger than ${BUNDLE_LIMITS.zipBytes / 1024 / 1024} MB.`)
  if (zip[0] !== 0x50 || zip[1] !== 0x4b) throw new Error('The file is not a zip file.')

  let count = 0
  let total = 0
  let unpacked: Record<string, Uint8Array>
  try {
    unpacked = unzipSync(zip, {
      // Check the sizes before the unpack step, so a small zip cannot fill the memory.
      filter: (file) => {
        if (file.name.endsWith('/')) return false
        count++
        total += file.originalSize
        if (count > BUNDLE_LIMITS.files + 1) throw new Error(`The bundle has more than ${BUNDLE_LIMITS.files} files.`)
        if (file.originalSize > BUNDLE_LIMITS.fileBytes) throw new Error(`${file.name} is larger than ${BUNDLE_LIMITS.fileBytes / 1024 / 1024} MB.`)
        if (total > BUNDLE_LIMITS.totalBytes) throw new Error(`The bundle is larger than ${BUNDLE_LIMITS.totalBytes / 1024 / 1024} MB.`)
        return true
      },
    })
  } catch (error) {
    throw new Error(error instanceof Error && error.message.startsWith('The ') ? error.message : 'The zip file is damaged.')
  }

  const manifestData = unpacked['manifest.json']
  if (!manifestData) throw new Error('The zip has no manifest.json at the top level.')
  let manifestJson: unknown
  try {
    manifestJson = JSON.parse(Buffer.from(manifestData).toString('utf8'))
  } catch {
    throw new Error('manifest.json is not valid JSON.')
  }
  const manifest = parseManifest(manifestJson)

  const files = new Map<string, Uint8Array>()
  for (const [name, data] of Object.entries(unpacked)) {
    if (name === 'manifest.json') continue
    const entry = manifest.files[name]
    if (!entry) throw new Error(`The zip has a file that the manifest does not list: ${name}`)
    if (data.byteLength !== entry.bytes || sha256(data) !== entry.sha256) {
      throw new Error(`The hash of ${name} does not agree with the manifest. Build the bundle again.`)
    }
    files.set(name, data)
  }
  const absent = Object.keys(manifest.files).filter((name) => !files.has(name))
  if (absent.length) throw new Error(`The manifest lists files that the zip does not have: ${absent.slice(0, 5).join(', ')}`)

  for (const part of ['body', 'header', 'credits'] as const) {
    const path = manifest.entries[part]
    if (path) checkHtml(part, Buffer.from(files.get(path)!).toString('utf8'), (file) => files.has(file))
  }

  return { manifest, files, sha256: sha256(zip), bytes: zip.byteLength }
}
