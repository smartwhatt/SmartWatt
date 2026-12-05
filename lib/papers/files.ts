import { open } from 'node:fs/promises'
import path from 'node:path'

import type { PaperFile } from '@/lib/papers'
import { MAX_NOTEBOOK_BYTES } from '@/lib/papers/upload-policy'

const TOO_LARGE = `The file is larger than ${MAX_NOTEBOOK_BYTES / 1024 / 1024} MB.`

/**
 * The host of the Blob store that this deployment writes to, or `null` when
 * the deployment has no Blob token. The store id is part of the token.
 */
export function blobHost() {
  if (process.env.STORAGE_VERCEL_BLOB_BASE_URL) return new URL(process.env.STORAGE_VERCEL_BLOB_BASE_URL).host
  const store = process.env.BLOB_READ_WRITE_TOKEN?.match(/^vercel_blob_rw_([a-z\d]+)_[a-z\d]+$/i)?.[1]
  return store ? `${store.toLowerCase()}.public.blob.vercel-storage.com` : null
}

/** Read a response body, and stop when it passes the limit. The record size is not proof. */
async function readCapped(response: Response) {
  if (!response.body) return ''
  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let total = 0

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > MAX_NOTEBOOK_BYTES) {
      await reader.cancel()
      throw new Error(TOO_LARGE)
    }
    chunks.push(value)
  }

  return Buffer.concat(chunks).toString('utf8')
}

/** Read a file in ./paper-files, and stop when it passes the limit. */
async function readLocal(filename: string) {
  // `basename` keeps the read inside the upload directory.
  const handle = await open(path.join(process.cwd(), 'paper-files', path.basename(filename)), 'r')
  try {
    const { size } = await handle.stat()
    if (size > MAX_NOTEBOOK_BYTES) throw new Error(TOO_LARGE)
    return await handle.readFile('utf8')
  } finally {
    await handle.close()
  }
}

/**
 * Read an uploaded file on the server.
 *
 * The storage configuration selects the method, not the shape of the URL:
 *
 * - With a Blob token, the file is on Vercel Blob. The function reads it only
 *   from the host of the configured store.
 * - With no Blob token, Payload stores the file on disk in ./paper-files. Its
 *   URL points at the dev server, which does not run during `next build`, so
 *   the function opens the file directly.
 */
export async function readPaperFile(file: PaperFile): Promise<string> {
  if (file.filesize > MAX_NOTEBOOK_BYTES) throw new Error(TOO_LARGE)

  const host = blobHost()
  if (!host) return readLocal(file.filename)

  let url: URL
  try {
    url = new URL(file.url)
  } catch {
    throw new Error('The file record has no valid address.')
  }
  if (url.protocol !== 'https:' || url.host !== host) {
    throw new Error('The file is not in the Blob store of this site.')
  }

  const response = await fetch(url, { next: { revalidate: 3600 } })
  if (!response.ok) throw new Error(`Could not read the file (${response.status}).`)
  return readCapped(response)
}

export function formatBytes(bytes: number) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
