import { APIError, type CollectionConfig } from 'payload'

import { anyone, authenticated } from '../lib/access'

/** File types a paper can carry: the PDF, slides, a notebook, figures, audio, data. */
export const PAPER_FILE_EXTENSIONS = ['ipynb', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'm4a', 'mp3', 'json', 'csv']

function extensionOf(name: string) {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot + 1).toLowerCase()
}

/**
 * Uploads that belong to papers. Vercel Blob stores the files in production.
 *
 * A browser sends no MIME type for `.ipynb`, so this collection does not use a
 * `mimeTypes` list. The hook below checks the file extension.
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
        const name = req.file?.name
        if (!name) return
        if (!PAPER_FILE_EXTENSIONS.includes(extensionOf(name))) {
          throw new APIError(
            `This file type is not allowed. Use one of: ${PAPER_FILE_EXTENSIONS.join(', ')}.`,
            400,
            undefined,
            true,
          )
        }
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
