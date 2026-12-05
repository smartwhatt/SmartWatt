import { APIError, type CollectionConfig } from 'payload'

import { anyone, authenticated } from '../lib/access'
import { assertPaperFileContent, assertPaperFileName, extensionOf, MAX_NOTEBOOK_BYTES } from '../lib/papers/upload-policy'
import { fetchHead, fetchStart, uploadBytes, uploadHead } from '../lib/papers/upload-bytes'

/** The request key that holds the name of a file that the hook could not read yet. */
const PENDING_CHECK = 'pendingPaperFileCheck'

/** A text file that needs a full check, such as a notebook or a JSON file, has this limit. */
const MAX_TEXT_BYTES = 32 * 1024 * 1024

/** The text types need every byte; the other types need only the signature. */
function textFile(name: string) {
  return ['ipynb', 'json', 'csv'].includes(extensionOf(name))
}

/** The limit for a full read of one file. */
function fullLimit(name: string) {
  return extensionOf(name) === 'ipynb' ? MAX_NOTEBOOK_BYTES : MAX_TEXT_BYTES
}

/**
 * Uploads that belong to papers. Vercel Blob stores the files in production.
 *
 * A browser sends no MIME type for `.ipynb`, so this collection does not use a
 * `mimeTypes` list, and it sets `allowRestrictedFileTypes` so that Payload
 * accepts a direct upload with no MIME type. The hooks below do the checks in
 * place of Payload: the file extension first, then the bytes of the file.
 *
 * A browser upload goes to the Blob store before a hook runs, and Payload does
 * not fetch the bytes of a file that is not an image. `beforeOperation` checks
 * the bytes when it has them. Otherwise `afterChange` reads the stored file and
 * deletes the record when the content does not agree with the name. A direct
 * upload never keeps a record with unchecked bytes.
 *
 * The plugin `guardPaperUploads` in payload.config.ts checks the extension
 * before the browser gets an upload token.
 */
export const PaperFiles: CollectionConfig = {
  slug: 'paper-files',
  labels: { singular: 'Paper file', plural: 'Paper files' },
  admin: {
    useAsTitle: 'filename',
    group: 'Portfolio',
    defaultColumns: ['filename', 'label', 'filesize', 'updatedAt'],
  },
  access: {
    read: anyone,
    create: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  upload: {
    allowRestrictedFileTypes: true,
    crop: false,
    focalPoint: false,
  },
  hooks: {
    beforeOperation: [
      async ({ operation, req }) => {
        if (operation !== 'create' && operation !== 'update') return
        const file = req.file
        if (!file?.name) return

        assertPaperFileName(file.name)

        // A binary type needs only its signature, so a large PDF is not read
        // in full. A text type needs every byte for its check.
        const bytes = textFile(file.name) ? await uploadBytes(file, fullLimit(file.name)) : await uploadHead(file, 4096)
        if (!bytes) {
          // A browser upload with the Blob store: the bytes are not in the
          // request. `afterChange` reads them from the stored file.
          req.context = { ...req.context, [PENDING_CHECK]: file.name }
          return
        }
        assertPaperFileContent(file.name, bytes)
      },
    ],
    afterChange: [
      async ({ doc, operation, req }) => {
        const name = req.context?.[PENDING_CHECK]
        if (typeof name !== 'string') return doc

        const url: unknown = doc?.url
        let bytes: Uint8Array | undefined
        try {
          bytes =
            typeof url === 'string' && url
              ? textFile(name)
                ? await fetchStart(url, fullLimit(name))
                : await fetchHead(url, 4096)
              : undefined
        } catch (error) {
          // A storage or network fault is not a verdict on the file. The error
          // rolls the write back, so the file record is not saved and a second
          // upload is safe.
          req.payload.logger.error({ err: error, msg: `Could not read back an uploaded file: ${name}` })
          throw new APIError('The file could not be checked now. Try again, or read the server log.', 500)
        }
        if (!bytes) throw new APIError('The file could not be checked now. Try again.', 500)

        try {
          assertPaperFileContent(name, bytes)
        } catch (error) {
          // The content is wrong. The error rolls the write back. For a new
          // record, remove the stored object first; for a replaced file, the
          // record keeps its previous file.
          if (operation === 'create') {
            try {
              await req.payload.delete({ collection: 'paper-files', id: doc.id, req, depth: 0 })
            } catch (removeError) {
              req.payload.logger.error({ err: removeError, msg: `Could not remove an invalid file: ${name}` })
            }
          }
          throw new APIError(error instanceof Error ? error.message : 'The file content does not agree with its name.', 400)
        }

        return doc
      },
    ],
  },
  fields: [
    {
      name: 'label',
      type: 'text',
      admin: { description: 'Optional. A short name for this file, for your own reference.' },
    },
  ],
}
