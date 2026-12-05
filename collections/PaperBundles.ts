import { APIError, type CollectionConfig } from 'payload'

import { openBundle } from '../paper-kit/verify'
import { authenticated, anyone } from '../lib/access'
import { removeBundleFiles, storeBundle } from '../lib/papers/bundle-store'

/** Fields that only the upload hook writes. */
const SERVER_FIELDS = ['name', 'sha256', 'base', 'manifest', 'fileCount'] as const

/**
 * The interactive page of a paper, as one zip file.
 *
 * The build kit in `paper-kit/` makes the zip. On upload, the hook checks the
 * manifest, the hash of each file, and the HTML. Then it unpacks the files to
 * the Blob store. A paper record points to one bundle. An older bundle stays,
 * so an editor can go back to it.
 *
 * See docs/paper-bundles.md.
 */
export const PaperBundles: CollectionConfig = {
  slug: 'paper-bundles',
  labels: { singular: 'Paper bundle', plural: 'Paper bundles' },
  admin: {
    useAsTitle: 'filename',
    group: 'Portfolio',
    defaultColumns: ['filename', 'name', 'note', 'createdAt'],
    description: 'Interactive paper pages. Make a bundle with `npm run paper -- build`, then upload the zip here.',
  },
  access: {
    read: anyone,
    create: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  upload: {
    mimeTypes: ['application/zip', 'application/x-zip-compressed'],
    crop: false,
    focalPoint: false,
  },
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        const file = req.file
        // No new zip: the server fields stay as they are.
        if (!file?.data) {
          for (const field of SERVER_FIELDS) data[field] = originalDoc?.[field]
          return data
        }

        let bundle
        try {
          bundle = openBundle(file.data)
        } catch (error) {
          throw new APIError(error instanceof Error ? error.message : 'The bundle is not valid.', 400, undefined, true)
        }

        data.name = bundle.manifest.name
        data.sha256 = bundle.sha256
        data.manifest = bundle.manifest
        data.fileCount = bundle.files.size
        data.base = await storeBundle(bundle)
        return data
      },
    ],
    beforeDelete: [
      async ({ id, req }) => {
        // A paper that points at this bundle would show a page with no body.
        const used = await req.payload.count({ collection: 'papers', where: { bundle: { equals: id } }, req })
        if (used.totalDocs) {
          throw new APIError(
            `This bundle is on ${used.totalDocs} paper record${used.totalDocs === 1 ? '' : 's'}. Select another bundle on ${used.totalDocs === 1 ? 'that paper' : 'those papers'} first.`,
            400,
          )
        }
      },
    ],
    afterDelete: [
      async ({ doc, req }) => {
        if (!doc?.name || !doc?.sha256) return
        // Two records can hold the same zip. They share one folder.
        const same = await req.payload.count({ collection: 'paper-bundles', where: { sha256: { equals: doc.sha256 } }, req })
        if (same.totalDocs === 0) await removeBundleFiles(doc.name, doc.sha256)
      },
    ],
  },
  fields: [
    {
      name: 'note',
      type: 'text',
      admin: { description: 'Optional. What changed in this version, for your own reference.' },
    },
    {
      type: 'row',
      fields: [
        { name: 'name', type: 'text', admin: { readOnly: true, description: 'From the manifest.' } },
        { name: 'fileCount', type: 'number', admin: { readOnly: true } },
      ],
    },
    { name: 'sha256', type: 'text', index: true, admin: { readOnly: true } },
    { name: 'base', type: 'text', admin: { readOnly: true, description: 'The folder of the unpacked files.' } },
    { name: 'manifest', type: 'json', admin: { readOnly: true } },
  ],
}
