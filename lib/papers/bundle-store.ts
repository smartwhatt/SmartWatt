import { del, list, put } from '@vercel/blob'

import { BUNDLE_CONTENT_TYPES, extensionOfPath } from '../../paper-kit/contract'
import type { OpenedBundle } from '../../paper-kit/verify'

/** All bundle files live under this folder of the Blob store. */
export const BUNDLE_FOLDER = 'paper-bundles'

/**
 * The folder of one bundle. The hash of the zip is part of the name, so a
 * folder never changes after the upload, and the cache can keep each file
 * for one year.
 */
export function bundleFolder(name: string, sha256: string) {
  return `${BUNDLE_FOLDER}/${name}-${sha256.slice(0, 16)}`
}

function token() {
  const value = process.env.BLOB_READ_WRITE_TOKEN
  if (!value) throw new Error('A paper bundle needs the Blob store. Set BLOB_READ_WRITE_TOKEN.')
  return value
}

/** Run the jobs with a limit on the number at one time. */
async function pool<T>(items: T[], limit: number, job: (item: T) => Promise<void>) {
  const queue = [...items]
  await Promise.all(
    Array.from({ length: Math.min(limit, queue.length) }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await job(item)
    }),
  )
}

/**
 * Put each file of a checked bundle in the Blob store. Returns the address of
 * the folder. A second upload of the same zip writes the same files again.
 */
export async function storeBundle(bundle: OpenedBundle) {
  const folder = bundleFolder(bundle.manifest.name, bundle.sha256)
  let base = ''

  await pool([...bundle.files], 8, async ([path, data]) => {
    const result = await put(`${folder}/${path}`, Buffer.from(data), {
      access: 'public',
      token: token(),
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: BUNDLE_CONTENT_TYPES[extensionOfPath(path)],
      cacheControlMaxAge: 365 * 24 * 60 * 60,
    })
    if (!base) base = result.url.slice(0, result.url.length - path.length - 1)
  })

  return base
}

/** Remove the files of one bundle folder from the Blob store. */
export async function removeBundleFiles(name: string, sha256: string) {
  const prefix = `${bundleFolder(name, sha256)}/`
  let cursor: string | undefined
  do {
    const page = await list({ prefix, cursor, token: token(), limit: 1000 })
    if (page.blobs.length) await del(page.blobs.map((blob) => blob.url), { token: token() })
    cursor = page.hasMore ? page.cursor : undefined
  } while (cursor)
}
