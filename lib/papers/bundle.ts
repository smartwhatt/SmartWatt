import { createHash } from 'node:crypto'

import paperStyles from '@/components/papers/paper.module.css'
import siteStyles from '@/components/site/site.module.css'
import { blobHost } from '@/lib/papers/files'
import {
  BASE_TOKEN,
  BUNDLE_LIMITS,
  classTokenPattern,
  integrityOf,
  isSharedClass,
  parseManifest,
  type BundleContentsItem,
  type BundleManifest,
} from '@/paper-kit/contract'

import { splitRoot, type RootElement } from './bundle-html'

/** The bundle fields that the paper page reads from the CMS. */
export type PaperBundleRef = { id: string; name: string; sha256: string; base: string; manifest: unknown }

export type LoadedBundle = {
  /** A short id that ties the parts of one page to its script. */
  id: string
  contents: BundleContentsItem[]
  body: RootElement
  header?: RootElement
  credits?: RootElement
  css?: { href: string; integrity: string }
  js?: { src: string; integrity: string }
}

const MODULES: Record<string, Readonly<Record<string, string>>> = { site: siteStyles, paper: paperStyles }

/** The base address must be a folder in the Blob store of this site. */
function checkedBase(base: string) {
  let url: URL
  try {
    url = new URL(base)
  } catch {
    throw new Error('The bundle has no valid address.')
  }
  const host = blobHost()
  if (url.protocol !== 'https:' || !host || url.host !== host || url.search || url.hash) {
    throw new Error('The bundle is not in the Blob store of this site.')
  }
  return url.href.replace(/\/+$/, '')
}

/** Put the real class names of the site in the place of each class token. */
function completeHtml(html: string, base: string) {
  return html
    .replace(classTokenPattern(), (token, module: string, name: string) => {
      if (!isSharedClass(module, name)) throw new Error(`The bundle uses an unknown class: ${token}`)
      return MODULES[module][name]
    })
    .replaceAll(BASE_TOKEN, base)
}

/**
 * Read one HTML part. The file must have the hash that the manifest gives,
 * so a changed file in the store does not reach the page.
 */
async function readPart(base: string, manifest: BundleManifest, path: string) {
  const entry = manifest.files[path]
  if (entry.bytes > BUNDLE_LIMITS.htmlBytes) throw new Error(`${path} is too large.`)

  // The folder name holds the hash of the zip, so the file never changes.
  const response = await fetch(`${base}/${path}`, { cache: 'force-cache' })
  if (!response.ok) throw new Error(`Could not read ${path} of the bundle (${response.status}).`)
  const data = Buffer.from(await response.arrayBuffer())
  if (data.byteLength !== entry.bytes || createHash('sha256').update(data).digest('hex') !== entry.sha256) {
    throw new Error(`${path} of the bundle does not agree with its manifest.`)
  }
  return data.toString('utf8')
}

/**
 * Read the parts of a bundle for one paper page.
 *
 * The HTML goes into the page on the server. The page then loads the
 * stylesheet and the script with an integrity check. The server never runs
 * code from a bundle.
 */
export async function loadBundle(ref: PaperBundleRef): Promise<LoadedBundle> {
  const base = checkedBase(ref.base)
  const manifest = parseManifest(ref.manifest)
  const { entries } = manifest

  const part = async (path: string | undefined) => (path ? splitRoot(completeHtml(await readPart(base, manifest, path), base)) : undefined)
  const [body, header, credits] = await Promise.all([part(entries.body), part(entries.header), part(entries.credits)])

  return {
    id: ref.sha256.slice(0, 16),
    contents: manifest.contents,
    body: body!,
    header,
    credits,
    css: entries.css ? { href: `${base}/${entries.css}`, integrity: integrityOf(manifest.files[entries.css].sha256) } : undefined,
    js: entries.js ? { src: `${base}/${entries.js}`, integrity: integrityOf(manifest.files[entries.js].sha256) } : undefined,
  }
}
