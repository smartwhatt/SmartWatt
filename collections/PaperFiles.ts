import { APIError, type CollectionConfig } from 'payload'

import { anyone, authenticated } from '../lib/access'
import { assertPaperFileContent, assertPaperFileName, extensionOf, MAX_NOTEBOOK_BYTES } from '../lib/papers/upload-policy'
import { fetchHead, fetchStart, uploadBytes } from '../lib/papers/upload-bytes'

/** The request key that holds the name of a file that the hook could not read yet. */
const PENDING_CHECK = 'pendingPaperFileCheck'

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

        const bytes = await uploadBytes(file)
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
        let problem = ''
        let bytes: Uint8Array | undefined
        try {
          // A text file needs every byte. A binary file needs only its signature.
          const text = ['ipynb', 'json', 'csv'].includes(extensionOf(name))
          bytes = typeof url === 'string' && url ? (text ? await fetchStart(url, MAX_NOTEBOOK_BYTES) : await fetchHead(url, 4096)) : undefined
        } catch {
          bytes = undefined
        }
        if (!bytes) problem = 'The file could not be checked. Upload it again.'
        else {
          try {
            assertPaperFileContent(name, bytes)
          } catch (error) {
            problem = error instanceof Error ? error.message : 'The file could not be checked. Upload it again.'
          }
        }
        if (!problem) return doc

        // A new record that no paper uses can go. A replaced file stays, because
        // a paper may still point at the record; the editor uploads a new file.
        if (operation === 'create') {
          try {
            await req.payload.delete({ collection: 'paper-files', id: doc.id, req, depth: 0 })
          } catch (error) {
            req.payload.logger.error({ err: error, msg: `Could not remove an unchecked file: ${name}` })
          }
        }
        throw new APIError(problem, 400)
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
