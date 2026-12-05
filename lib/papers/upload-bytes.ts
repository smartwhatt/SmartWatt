import { open, readFile, stat } from 'node:fs/promises'

import { APIError } from 'payload'

/** The message for a file above the limit of its collection. */
function tooLarge(maxBytes: number) {
  return `The file is larger than ${Math.round(maxBytes / 1024 / 1024)} MB.`
}

/**
 * The bytes of an upload.
 *
 * With the Blob store and a browser upload, Payload streams the file to a temp
 * file and leaves `file.data` empty. The local API (`payload.create` with a
 * `file` object) puts the bytes in `data`. Read the temp file when it is there.
 *
 * A `maxBytes` limit is checked on the file size before the read, so a large
 * file cannot fill the memory first.
 */
export async function uploadBytes(
  file: { data?: Uint8Array | null; tempFilePath?: string } | null | undefined,
  maxBytes?: number,
) {
  if (file?.data && file.data.byteLength > 0) {
    if (maxBytes && file.data.byteLength > maxBytes) throw new APIError(tooLarge(maxBytes), 400)
    return file.data
  }
  if (file?.tempFilePath) {
    const info = await stat(file.tempFilePath)
    if (maxBytes && info.size > maxBytes) throw new APIError(tooLarge(maxBytes), 400)
    return readFile(file.tempFilePath)
  }
  return null
}

/**
 * The first bytes of an upload, at most `cap`. Use it for a file type that
 * needs only its signature, so a large file is not read in full.
 */
export async function uploadHead(file: { data?: Uint8Array | null; tempFilePath?: string } | null | undefined, cap: number) {
  if (file?.data && file.data.byteLength > 0) return file.data.subarray(0, cap)
  if (file?.tempFilePath) {
    const handle = await open(file.tempFilePath, 'r')
    try {
      const buffer = Buffer.alloc(cap)
      const { bytesRead } = await handle.read(buffer, 0, cap, 0)
      return buffer.subarray(0, bytesRead)
    } finally {
      await handle.close()
    }
  }
  return null
}

/** Read at most `cap` bytes of an address. A longer file gives its first bytes. */
async function readStream(url: string, cap: number, allowLonger: boolean) {
  const response = await fetch(url)
  if (!response.ok || !response.body) throw new Error(`Could not read the stored file (${response.status}).`)

  const reader = response.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break

      const room = cap - size
      if (value.byteLength > room) {
        if (!allowLonger) throw new Error(`The stored file is larger than ${Math.round(cap / 1024 / 1024)} MB, so the check cannot read all of it.`)
        if (room > 0) chunks.push(value.subarray(0, room))
        size = cap
        break
      }

      chunks.push(value)
      size += value.byteLength
    }
  } finally {
    reader.cancel().catch(() => {})
  }

  const all = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    all.set(chunk, offset)
    offset += chunk.byteLength
  }
  return all
}

/** The first bytes of a stored file. */
export function fetchHead(url: string, cap: number) {
  return readStream(url, cap, true)
}

/**
 * All bytes of a stored text file, at most `cap`. The function throws when the
 * file is larger, so a check never passes on a part of the file that it did not
 * see.
 */
export function fetchStart(url: string, cap: number) {
  return readStream(url, cap, false)
}
