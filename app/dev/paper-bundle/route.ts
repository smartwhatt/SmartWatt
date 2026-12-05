import { revalidatePath } from 'next/cache'
import { APIError, commitTransaction, createLocalReq, getPayload, initTransaction, killTransaction, type PayloadRequest, type RequiredDataFromCollectionSlug } from 'payload'

import config from '@payload-config'
import { BUNDLE_LIMITS } from '@/paper-kit/contract'
import { openBundle } from '@/paper-kit/verify'
import { slugify } from '@/lib/papers/slug'
import type { Paper, PaperBundle } from '@/payload-types'

export const dynamic = 'force-dynamic'

/** The text fields that a paper record can take from a project's record.json. */
const RECORD_FIELDS = [
  'title',
  'displayTitle',
  'year',
  'venue',
  'venueFull',
  'publishedAt',
  'summary',
  'abstract',
  'keywords',
  'authors',
  'copyrightNotice',
  'acknowledgment',
  'featured',
  'order',
] as const

type Body = { bundle: File; slug: string; record?: Record<string, unknown> }

/** The request has an error that the caller can fix. */
class BadRequest extends Error {}

/**
 * Check the form of the request.
 *
 * The bundle is a .zip file, the slug names the paper, and the record is the
 * optional JSON of the project. A record with an error changes nothing.
 */
async function parse(request: Request): Promise<Body> {
  // A request without a length can stream any number of bytes into the
  // multipart parser, so refuse it before the parser runs. The file size is
  // checked again after the parse, because the header can lie.
  const declared = request.headers.get('content-length')
  if (declared === null || !/^\d+$/.test(declared)) {
    throw new BadRequest('The upload must send a Content-Length header.')
  }
  if (Number(declared) > BUNDLE_LIMITS.zipBytes + 1024 * 1024) {
    throw new BadRequest(`The upload is larger than ${BUNDLE_LIMITS.zipBytes / 1024 / 1024} MB.`)
  }

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    throw new BadRequest('The body must be a form with "bundle", "slug", and "record".')
  }

  const bundle = form.get('bundle')
  if (!(bundle instanceof File) || bundle.size === 0) throw new BadRequest('"bundle" must be a .zip file.')
  if (!bundle.name.toLowerCase().endsWith('.zip')) throw new BadRequest('"bundle" must be a .zip file.')
  if (bundle.size > BUNDLE_LIMITS.zipBytes) {
    throw new BadRequest(`"bundle" is larger than ${BUNDLE_LIMITS.zipBytes / 1024 / 1024} MB.`)
  }

  const rawSlug = form.get('slug')
  if (typeof rawSlug !== 'string') throw new BadRequest('"slug" is missing.')
  // The paper record normalizes its slug on save. Use the same rule here, so a
  // second publish finds the paper that the first publish made.
  const slug = slugify(rawSlug)
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) {
    throw new BadRequest('"slug" must use lower-case letters, digits, and hyphens.')
  }

  const rawRecord = form.get('record')
  let record: Record<string, unknown> | undefined
  if (rawRecord !== null) {
    if (typeof rawRecord !== 'string') throw new BadRequest('"record" must be JSON text.')
    let value: unknown
    try {
      value = JSON.parse(rawRecord)
    } catch {
      throw new BadRequest('"record" is not valid JSON.')
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new BadRequest('"record" must be a JSON object.')
    record = value as Record<string, unknown>
  }

  return { bundle, slug, record }
}

/** The paper fields of a record. The project keeps its own keys, such as "files". */
function paperData(record: Record<string, unknown> | undefined, slug: string) {
  const data: Partial<Omit<Paper, 'id' | 'createdAt' | 'updatedAt'>> = { status: 'draft', bodyType: 'interactive', slug }
  for (const field of RECORD_FIELDS) {
    if (record?.[field] !== undefined) {
      // The record has the same field names as the collection.
      ;(data as Record<string, unknown>)[field] = record[field]
    }
  }
  if (!data.title) throw new BadRequest('A new paper needs a "title" in the record.')
  if (!data.year) data.year = String(new Date().getFullYear())
  return data
}

/** The bundle with this zip, or a new one. The hash is the name of the folder. */
async function uploadBundle(req: PayloadRequest, filename: string, data: Buffer, opened: ReturnType<typeof openBundle>, note: string | undefined) {
  const { payload } = req
  const existing = await payload.find({ collection: 'paper-bundles', where: { sha256: { equals: opened.sha256 } }, limit: 1, depth: 0, req })
  if (existing.docs[0]) return { doc: existing.docs[0], created: false }

  const doc = await payload.create({
    collection: 'paper-bundles',
    data: { note },
    file: { data, mimetype: 'application/zip', name: filename, size: data.byteLength },
    req,
  })
  return { doc, created: true }
}

/**
 * Local authoring endpoint for an interactive paper. It is not available in a
 * production build.
 *
 * 1. It checks the request, the zip, and (for a new paper) the record. A
 *    request with an error changes nothing.
 * 2. It stores the zip as a paper bundle. A zip that the site already has is
 *    used again, not stored twice.
 * 3. It attaches the bundle to the paper with the slug. When no paper has the
 *    slug, it makes a draft from the record.
 *
 * You can call it again safely. The paper fields and the published state of an
 * existing paper stay as they are; only the bundle changes.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'Not found' }, { status: 404 })
  }

  const token = request.headers.get('x-seed-token')
  if (!process.env.DEV_SEED_TOKEN || token !== process.env.DEV_SEED_TOKEN) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: Body
  try {
    body = await parse(request)
  } catch (error) {
    if (error instanceof BadRequest) return Response.json({ error: error.message }, { status: 400 })
    throw error
  }

  const data = Buffer.from(await body.bundle.arrayBuffer())
  let opened: ReturnType<typeof openBundle>
  try {
    opened = openBundle(data)
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return Response.json({ error: error.message }, { status: 400 })
  }

  const payload = await getPayload({ config })
  const req = await createLocalReq({}, payload)
  let paper: Paper
  let bundle: { doc: PaperBundle; created: boolean }
  let created: boolean
  try {
    if (!(await initTransaction(req))) throw new Error('Could not start the paper publication transaction.')
    const found = await payload.find({ collection: 'papers', where: { slug: { equals: body.slug } }, limit: 1, depth: 0, req })
    const existing = found.docs[0]
    created = !existing

    // Let Payload validate a new draft before any write to Blob. Roll back
    // the draft and bundle records together if upload or attachment fails.
    const draft = existing ?? await payload.create({
      collection: 'papers',
      data: paperData(body.record, body.slug) as RequiredDataFromCollectionSlug<'papers'>,
      depth: 0,
      req,
    })
    bundle = await uploadBundle(req, body.bundle.name, data, opened, request.headers.get('x-bundle-note') ?? undefined)
    paper = await payload.update({
      collection: 'papers',
      id: draft.id,
      data: { bodyType: 'interactive', bundle: bundle.doc.id },
      depth: 0,
      req,
    })
    await commitTransaction(req)
  } catch (error) {
    await killTransaction(req)
    if (error instanceof BadRequest || (error instanceof APIError && error.status < 500)) {
      return Response.json({ error: error.message }, { status: error instanceof BadRequest ? 400 : error.status })
    }
    console.error('The paper bundle could not be published.', error)
    return Response.json({ error: 'The paper bundle could not be published. See the server log.' }, { status: 500 })
  }

  revalidatePath(`/papers/${paper.slug}`)
  revalidatePath('/papers')
  revalidatePath('/')
  revalidatePath('/sitemap.xml')

  return Response.json({
    ok: true,
    bundle: bundle.created ? 'stored' : 'already stored',
    sha256: (bundle.doc.sha256 ?? '').slice(0, 16),
    files: bundle.doc.fileCount,
    base: bundle.doc.base,
    paper: created ? 'draft created' : 'bundle attached',
    slug: paper.slug,
    status: paper.status,
    url: `/papers/${paper.slug}`,
  })
}
