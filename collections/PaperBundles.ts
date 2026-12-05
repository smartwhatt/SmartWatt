import { APIError, type CollectionConfig } from 'payload'

import { BUNDLE_LIMITS } from '../paper-kit/contract'
import { openBundle } from '../paper-kit/verify'
import { authenticated, bundleAuthor } from '../lib/access'
import { removeBundleFiles, storeBundle } from '../lib/papers/bundle-store'
import { uploadBytes } from '../lib/papers/upload-bytes'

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
    description:
      'Interactive paper pages. Make a bundle with `npm run paper -- build`, then upload the zip here. A bundle runs its own JavaScript in this site, so upload only a bundle that you built or checked.',
  },
  access: {
    // Only an editor can list the bundles. A draft paper is not public, so its
    // bundle must not be in a public list either. The paper page reads the
    // bundle on the server, where access control does not apply.
    read: authenticated,
    // A bundle runs code in this site, so only a deploy-trusted account writes
    // one. See `bundleAuthor`.
    create: bundleAuthor,
    update: bundleAuthor,
    delete: bundleAuthor,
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
        if (!file) {
          for (const field of SERVER_FIELDS) data[field] = originalDoc?.[field]
          return data
        }

        // A browser upload streams the zip to a temp file; a local API call
        // puts the bytes in `file.data`. Read either one, with the zip limit,
        // so a large file cannot fill the memory before its size is known.
        const bytes = await uploadBytes(file, BUNDLE_LIMITS.zipBytes)
        if (!bytes) throw new APIError('The upload has no file data. Try again.', 400)

        let bundle
        try {
          bundle = openBundle(bytes)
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
