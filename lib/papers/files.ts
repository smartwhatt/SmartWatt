import { readFile } from 'node:fs/promises'
import path from 'node:path'

import type { PaperFile } from '@/lib/papers'

/** A notebook with many inline images gets large. Larger files do not render. */
export const MAX_NOTEBOOK_BYTES = 8 * 1024 * 1024

/**
 * Read an uploaded file on the server.
 *
 * In production the URL points at Vercel Blob. In local dev with no Blob token,
 * Payload stores the file on disk in ./paper-files and gives a relative URL.
 */
export async function readPaperFile(file: PaperFile): Promise<string> {
  if (file.filesize > MAX_NOTEBOOK_BYTES) {
    throw new Error(`The file is larger than ${MAX_NOTEBOOK_BYTES / 1024 / 1024} MB.`)
  }

  if (/^https?:\/\//.test(file.url)) {
    const response = await fetch(file.url, { next: { revalidate: 3600 } })
    if (!response.ok) throw new Error(`Could not read the file (${response.status}).`)
    return response.text()
  }

  const name = path.basename(file.filename)
  return readFile(path.join(process.cwd(), 'paper-files', name), 'utf8')
}

export function formatBytes(bytes: number) {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
