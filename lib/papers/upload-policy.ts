import { APIError, type Plugin } from 'payload'

import { parseNotebook } from '../../components/papers/renderers/notebook/parse'

/** File types a paper can carry: the PDF, slides, a notebook, figures, audio, data. */
export const PAPER_FILE_EXTENSIONS = ['ipynb', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'm4a', 'mp3', 'json', 'csv']

/** A notebook with many inline images gets large. Larger files do not render. */
export const MAX_NOTEBOOK_BYTES = 8 * 1024 * 1024

export function extensionOf(name: string) {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase()
}

function refuse(message: string): never {
  throw new APIError(message, 400, undefined, true)
}

/** Stop a file whose name has a type that a paper cannot carry. */
export function assertPaperFileName(name: string) {
  if (!PAPER_FILE_EXTENSIONS.includes(extensionOf(name))) {
    refuse(`This file type is not allowed. Use one of: ${PAPER_FILE_EXTENSIONS.join(', ')}.`)
  }
}

function startsWith(data: Uint8Array, bytes: number[], offset = 0) {
  return bytes.every((byte, index) => data[offset + index] === byte)
}

function ascii(text: string) {
  return [...text].map((character) => character.charCodeAt(0))
}

/** The first bytes that each binary type must have. */
const SIGNATURES: Record<string, (data: Uint8Array) => boolean> = {
  // A PDF reader accepts the marker anywhere in the first 1024 bytes.
  pdf: (data) => Buffer.from(data.subarray(0, 1024)).includes('%PDF-'),
  png: (data) => startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  jpg: (data) => startsWith(data, [0xff, 0xd8, 0xff]),
  jpeg: (data) => startsWith(data, [0xff, 0xd8, 0xff]),
  webp: (data) => startsWith(data, ascii('RIFF')) && startsWith(data, ascii('WEBP'), 8),
  m4a: (data) => startsWith(data, ascii('ftyp'), 4),
  // An MP3 file starts with an ID3 tag or with a frame sync.
  mp3: (data) => startsWith(data, ascii('ID3')) || (data[0] === 0xff && (data[1] & 0xe0) === 0xe0),
}

/**
 * Check that the bytes of a file agree with its name.
 *
 * The collection sets `allowRestrictedFileTypes`, because a browser sends no
 * MIME type for `.ipynb` and Payload then refuses a direct upload. That switch
 * also turns Payload's own content checks off, so this function does them.
 */
export function assertPaperFileContent(name: string, data: Uint8Array) {
  const extension = extensionOf(name)
  const matches = SIGNATURES[extension]

  if (matches) {
    if (!matches(data)) refuse(`The content of this file is not ${extension.toUpperCase()} data.`)
    return
  }

  // The other types are text.
  if (data.includes(0)) refuse(`A .${extension} file must be text.`)
  const text = Buffer.from(data).toString('utf8')

  if (extension === 'ipynb') {
    if (data.byteLength > MAX_NOTEBOOK_BYTES) {
      refuse(`A notebook can be ${MAX_NOTEBOOK_BYTES / 1024 / 1024} MB at most. Clear the large outputs and save it again.`)
    }
    try {
      parseNotebook(text)
    } catch (error) {
      refuse(error instanceof Error ? error.message : 'The file is not a Jupyter notebook.')
    }
  }

  if (extension === 'json') {
    try {
      JSON.parse(text)
    } catch {
      refuse('The file is not valid JSON.')
    }
  }
}

type Json = Record<string, unknown>

/** The collection and the file name in a request to the client upload route of the Blob plugin. */
function requested(body: unknown): { collection: string; name: string } | null {
  if (!body || typeof body !== 'object') return null
  const { collectionSlug, filename, payload } = body as Json
  // Step 1 asks for a storage path.
  if (typeof filename === 'string' && typeof collectionSlug === 'string') return { collection: collectionSlug, name: filename }

  // Step 2 asks for the upload token. The collection is in the client payload.
  if (!payload || typeof payload !== 'object') return null
  const { pathname, clientPayload } = payload as Json
  if (typeof pathname !== 'string' || typeof clientPayload !== 'string') return null
  let collection: unknown
  try {
    collection = (JSON.parse(clientPayload) as Json | null)?.collectionSlug
  } catch {
    collection = clientPayload
  }
  return typeof collection === 'string' ? { collection, name: pathname } : null
}

/** The file rule of each collection on the client upload route. */
const RULES: Record<string, (name: string) => void> = {
  'paper-files': assertPaperFileName,
  'paper-bundles': (name) => {
    if (extensionOf(name) !== 'zip') refuse('A paper bundle must be a .zip file. Make one with `npm run paper -- build`.')
  },
}

/**
 * Apply the file policy before the Blob plugin gives a browser an upload token.
 *
 * With `clientUploads`, the browser sends the file directly to public Blob
 * storage, and the collection hook sees it only after that. Without this
 * check, a refused file type stays in the store as a public object.
 *
 * Put this plugin after `vercelBlobStorage` in the plugin list.
 */
export const guardPaperUploads: Plugin = (config) => {
  for (const endpoint of config.endpoints ?? []) {
    if (!endpoint.path.startsWith('/vercel-blob-client-upload-route')) continue
    const handler = endpoint.handler

    endpoint.handler = async (req) => {
      let body: unknown
      try {
        body = JSON.parse((await req.text?.()) ?? '')
      } catch {
        throw new APIError('Invalid upload payload', 400)
      }

      // Vercel calls the same route after an upload. That call asks for no token.
      const completed = (body as Json | null)?.type === 'blob.upload-completed'
      if (!completed) {
        const request = requested(body)
        const rule = request ? RULES[request.collection] : undefined
        if (!request || !rule) throw new APIError('Invalid upload payload', 400)
        rule(request.name)
      }

      // The body of a request can be read one time. Give the plugin the parsed copy.
      req.json = async () => body
      return handler(req)
    }
  }

  return config
}
