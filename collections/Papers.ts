import { NotFound, type CollectionAfterChangeHook, type CollectionAfterDeleteHook, type CollectionConfig, type UploadFieldSingleValidation } from 'payload'

import { authenticated, publishedOrSignedIn } from '../lib/access'
import { isRepoPaperKey, REPO_PAPER_KEYS } from '../lib/papers/repo-keys'
import { slugify } from '../lib/papers/slug'

/**
 * The site caches pages for 60 seconds. A save in the admin panel refreshes them at once.
 *
 * `NEXT_RUNTIME` exists only inside the Next.js server. A plain Node script that
 * loads this config has no cache to refresh, so it stops here. Inside Next.js,
 * an error from `revalidatePath` is a real fault and must reach the editor.
 */
async function refresh(slugs: (string | null | undefined)[]) {
  if (!process.env.NEXT_RUNTIME) return

  // A lazy import keeps `next/cache` out of plain Node scripts that load this config.
  const { revalidatePath } = await import('next/cache')
  revalidatePath('/')
  revalidatePath('/papers')
  revalidatePath('/sitemap.xml')
  for (const slug of slugs) {
    if (slug) revalidatePath(`/papers/${slug}`)
  }
}

const afterChange: CollectionAfterChangeHook = async ({ doc, previousDoc }) => {
  await refresh([doc?.slug, previousDoc?.slug])
  return doc
}

const afterDelete: CollectionAfterDeleteHook = async ({ doc }) => {
  await refresh([doc?.slug])
  return doc
}

/**
 * A published interactive paper needs a page: code in `papers/` selected by
 * `interactiveKey`, or an uploaded bundle. With neither, the page has no body.
 */
const validateBundle: UploadFieldSingleValidation = (value, { data }) => {
  const paper = data as { bodyType?: string; status?: string; interactiveKey?: string }
  if (paper?.bodyType !== 'interactive') return true
  if (paper?.interactiveKey) return true
  if (paper?.status === 'published' && !value) return 'A published interactive paper needs a page key from papers/, or an uploaded bundle.'
  return true
}

/**
 * A published notebook paper with no notebook file gives a page with no body.
 *
 * This validator replaces the default validator of an upload field, so it also
 * does the checks that the default does: the file must exist and it must pass
 * the `filterOptions` of the field. Without that, the picker would limit the
 * choices and the API would not.
 */
const validateNotebook: UploadFieldSingleValidation = async (value, { data, event, req }) => {
  const paper = data as { bodyType?: string; status?: string }
  if (paper?.bodyType !== 'notebook') return true
  if (!value) return paper.status === 'published' ? 'A published notebook paper needs a notebook file.' : true

  const id =
    typeof value === 'object' && value !== null ? (value as { id?: number | string }).id : (value as number | string)
  if (id === undefined || id === null) return 'Choose a notebook file.'
  // The admin panel asks on each change. A query there would be wasted work.
  if (event === 'onChange') return true

  try {
    const file = await req.payload.findByID({ collection: 'paper-files', id, depth: 0, overrideAccess: true })
    if (!file?.filename?.toLowerCase().endsWith('.ipynb')) return 'The notebook must be one of the Paper files with a .ipynb name.'
  } catch (error) {
    // A database fault is not a missing file.
    if (error instanceof NotFound) return 'The notebook file is missing. Choose another one.'
    throw error
  }
  return true
}

/**
 * One row per paper. A paper needs only the fields in "Paper" and "Authors".
 * The "Body" tab adds an optional richer page: an interactive page in
 * `papers/` (or an uploaded bundle as fallback), an uploaded notebook, or an
 * article written here.
 *
 * The CV sync does not touch this collection.
 */
export const Papers: CollectionConfig = {
  slug: 'papers',
  labels: { singular: 'Paper', plural: 'Papers' },
  admin: {
    useAsTitle: 'title',
    group: 'Portfolio',
    defaultColumns: ['title', 'venue', 'year', 'bodyType', 'status'],
    description: 'Papers on /papers. A draft does not show on the site.',
  },
  access: {
    // A draft stays private. The site reads with the local API, which this rule does not limit.
    read: publishedOrSignedIn,
    create: authenticated,
    update: authenticated,
    delete: authenticated,
  },
  defaultSort: '-year',
  hooks: {
    afterChange: [afterChange],
    afterDelete: [afterDelete],
  },
  fields: [
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'draft',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Published', value: 'published' },
      ],
      admin: { position: 'sidebar' },
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      admin: {
        position: 'sidebar',
        description: 'The address: /papers/<slug>. Leave empty to make it from the title.',
      },
      hooks: {
        beforeValidate: [
          ({ value, data }) => {
            const source = typeof value === 'string' && value.trim() ? value : String(data?.title ?? '')
            return slugify(source)
          },
        ],
      },
    },
    {
      name: 'featured',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', description: 'Show this paper in "Selected work" on the home page.' },
    },
    {
      name: 'order',
      type: 'number',
      defaultValue: 0,
      admin: { position: 'sidebar', description: 'Lower numbers come first inside one year.' },
    },
    {
      name: 'cvSourceId',
      type: 'text',
      admin: {
        position: 'sidebar',
        description: 'Optional. The sourceId of the matching "Work" row from the CV sync.',
      },
    },
    {
      type: 'tabs',
      tabs: [
        {
          label: 'Paper',
          fields: [
            { name: 'title', type: 'text', required: true },
            {
              name: 'displayTitle',
              type: 'textarea',
              admin: {
                description:
                  'Optional. The title as the page sets it. Put [square brackets] around one phrase for emphasis. Use a new line for a line break.',
              },
            },
            {
              type: 'row',
              fields: [
                { name: 'year', type: 'text', required: true, admin: { width: '25%' } },
                {
                  name: 'venue',
                  type: 'text',
                  admin: { width: '35%', description: 'Short form, for example "iSAI-NLP 2026".' },
                },
                {
                  name: 'publishedAt',
                  type: 'date',
                  admin: { width: '40%', date: { pickerAppearance: 'dayOnly' } },
                },
              ],
            },
            {
              name: 'venueFull',
              type: 'text',
              admin: { description: 'The full name of the conference or journal.' },
            },
            {
              name: 'summary',
              type: 'textarea',
              admin: { description: 'One or two sentences. The list and the top of the page show this text.' },
            },
            { name: 'abstract', type: 'textarea' },
            {
              name: 'keywords',
              type: 'text',
              admin: { description: 'Optional. Separate keywords with commas.' },
            },
          ],
        },
        {
          label: 'Authors',
          fields: [
            {
              name: 'authors',
              type: 'array',
              labels: { singular: 'Author', plural: 'Authors' },
              admin: { initCollapsed: true },
              fields: [
                {
                  type: 'row',
                  fields: [
                    { name: 'name', type: 'text', required: true, admin: { width: '50%' } },
                    {
                      name: 'url',
                      type: 'text',
                      admin: { width: '50%', description: 'Optional. For example an ORCID link.' },
                    },
                  ],
                },
                {
                  name: 'affiliations',
                  type: 'textarea',
                  admin: { description: 'One affiliation on each line.' },
                },
                {
                  type: 'row',
                  fields: [
                    { name: 'isMe', type: 'checkbox', defaultValue: false, label: 'This is me' },
                    { name: 'corresponding', type: 'checkbox', defaultValue: false, label: 'Corresponding author' },
                  ],
                },
              ],
            },
          ],
        },
        {
          label: 'Files and links',
          fields: [
            {
              name: 'pdf',
              type: 'upload',
              relationTo: 'paper-files',
              admin: { description: 'The paper as a PDF.' },
            },
            {
              name: 'copyrightNotice',
              type: 'textarea',
              admin: { description: 'Optional. The publisher notice that goes with the PDF.' },
            },
            {
              type: 'row',
              fields: [
                { name: 'doi', type: 'text', admin: { width: '40%', description: 'For example 10.1109/…' } },
                {
                  name: 'externalUrl',
                  type: 'text',
                  admin: { width: '60%', description: 'The publisher page for this paper.' },
                },
              ],
            },
            {
              name: 'links',
              type: 'array',
              labels: { singular: 'Link', plural: 'Links' },
              admin: { description: 'Slides, code, data, a poster. Give a URL or upload a file.' },
              fields: [
                {
                  type: 'row',
                  fields: [
                    { name: 'label', type: 'text', required: true, admin: { width: '30%' } },
                    { name: 'url', type: 'text', admin: { width: '70%' } },
                  ],
                },
                { name: 'file', type: 'upload', relationTo: 'paper-files' },
              ],
            },
            {
              name: 'bibtex',
              type: 'code',
              admin: {
                language: 'plaintext',
                description: 'Optional. The page makes a BibTeX entry from the fields when this is empty.',
              },
            },
            {
              name: 'acknowledgment',
              type: 'textarea',
            },
          ],
        },
        {
          label: 'Body',
          fields: [
            {
              name: 'bodyType',
              type: 'select',
              required: true,
              defaultValue: 'none',
              options: [
                { label: 'None: abstract, files, and citation only', value: 'none' },
                { label: 'Interactive: a page in papers/, or an uploaded bundle', value: 'interactive' },
                { label: 'Notebook: an uploaded .ipynb file', value: 'notebook' },
                { label: 'Article: rich text written here', value: 'article' },
              ],
            },
            {
              name: 'interactiveKey',
              type: 'text',
              admin: {
                condition: (data) => data?.bodyType === 'interactive',
                description: `The page in papers/ for this paper. Use one of: ${REPO_PAPER_KEYS.join(', ')}. Leave empty when the page is an uploaded bundle.`,
              },
              validate: (value: string | null | undefined) =>
                !value || isRepoPaperKey(value) || `The site has no page with this key. Use one of: ${REPO_PAPER_KEYS.join(', ')}.`,
            },
            {
              name: 'bundle',
              type: 'upload',
              relationTo: 'paper-bundles',
              validate: validateBundle,
              admin: {
                condition: (data) => data?.bodyType === 'interactive',
                description: 'Optional. A page uploaded as a bundle, for a page that is not in papers/. To go back to an older bundle, clear Interactive key and select it.',
              },
            },
            {
              name: 'notebook',
              type: 'upload',
              relationTo: 'paper-files',
              // Only a notebook file can go here. The upload step already parsed it.
              filterOptions: { filename: { like: '.ipynb' } },
              validate: validateNotebook,
              admin: {
                condition: (data) => data?.bodyType === 'notebook',
                description: 'A Jupyter notebook (.ipynb). The site renders its text, code, and saved outputs.',
              },
            },
            {
              name: 'body',
              type: 'richText',
              admin: { condition: (data) => data?.bodyType === 'article' },
            },
          ],
        },
      ],
    },
  ],
}
