import type { CollectionConfig } from 'payload'

import { anyone, authenticated } from '../lib/access'
import { assertPaperFileContent, assertPaperFileName } from '../lib/papers/upload-policy'

/**
 * Uploads that belong to papers. Vercel Blob stores the files in production.
 *
 * A browser sends no MIME type for `.ipynb`, so this collection does not use a
 * `mimeTypes` list, and it sets `allowRestrictedFileTypes` so that Payload
 * accepts a direct upload with no MIME type. The hook below does the checks in
 * place of Payload: the file extension first, then the bytes of the file.
 *
 * A direct upload reaches the Blob store before this hook runs. The plugin
 * `guardPaperUploads` in payload.config.ts checks the extension before that.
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
      ({ operation, req }) => {
        if (operation !== 'create' && operation !== 'update') return
        const file = req.file
        if (!file?.name) return
        assertPaperFileName(file.name)
        assertPaperFileContent(file.name, file.data)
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
