import { readFile, realpath } from 'node:fs/promises'
import path from 'node:path'

import { revalidatePath } from 'next/cache'
import { getPayload, type Payload } from 'payload'

import config from '@payload-config'
import { AUDIO_GROUNDING, AUDIO_GROUNDING_FILES } from '@/lib/papers/seed/audio-grounding'
import { normaliseTitle } from '@/lib/papers/title'
import { assertPaperFileContent, extensionOf } from '@/lib/papers/upload-policy'
import type { Paper as PaperDoc } from '@/payload-types'

export const dynamic = 'force-dynamic'

type Body = { pdf?: string; slides?: string; update?: boolean }

/**
 * The route reads local files only from this directory.
 *
 * The ignore comment tells Turbopack not to trace the whole project for this
 * path. The route works only in development, so a build needs none of these files.
 */
function seedDir() {
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.DEV_SEED_FILE_DIR || '.tmp/seed-files')
}

class BadRequest extends Error {}

const EDITOR_FIELDS = ['status', 'slug', 'featured', 'order'] as const

function slugify(title: string) {
  return normaliseTitle(title).split(' ').slice(0, 8).join('-')
}

/** An empty body is valid. Any other body must be a JSON object with the known fields. */
function parseBody(text: string): Body {
  if (!text.trim()) return {}

  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    throw new BadRequest('The body is not valid JSON.')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadRequest('The body must be a JSON object.')
  }

  const { pdf, slides, update, ...rest } = value as Record<string, unknown>
  const unknown = Object.keys(rest)
  if (unknown.length) throw new BadRequest(`Unknown field: ${unknown.join(', ')}. Use "pdf", "slides", and "update".`)
  if (pdf !== undefined && typeof pdf !== 'string') throw new BadRequest('"pdf" must be a file name.')
  if (slides !== undefined && typeof slides !== 'string') throw new BadRequest('"slides" must be a file name.')
  if (update !== undefined && typeof update !== 'boolean') throw new BadRequest('"update" must be true or false.')
  return { pdf, slides, update }
}

/**
 * Read one PDF from the seed directory.
 *
 * The name must stay inside that directory after all links resolve, and the
 * bytes must be a PDF. The route publishes the file, so it does not accept a
 * free path on the computer.
 */
async function readSeedPdf(field: string, name: string) {
  if (extensionOf(name) !== 'pdf') throw new BadRequest(`"${field}" must name a .pdf file.`)

  const configured = seedDir()
  let directory: string
  let file: string
  try {
    directory = await realpath(configured)
    file = await realpath(path.resolve(/* turbopackIgnore: true */ directory, name))
  } catch {
    throw new BadRequest(`"${field}": no such file in the seed directory. Copy the file to ${configured} first.`)
  }
  if (!file.startsWith(directory + path.sep)) {
    throw new BadRequest(`"${field}" must name a file inside the seed directory (${configured}).`)
  }

  const data = await readFile(file)
  try {
    assertPaperFileContent(file, data)
  } catch {
    throw new BadRequest(`"${field}": the content of the file is not PDF data.`)
  }
  return data
}

/** Upload a file one time. A second call finds the first upload by its label. */
async function upload(payload: Payload, data: Buffer | undefined, label: string, name: string) {
  const existing = await payload.find({ collection: 'paper-files', where: { label: { equals: label } }, limit: 1, depth: 0 })
  if (existing.docs[0]) return { id: existing.docs[0].id, created: false }
  if (!data) return null

  const doc = await payload.create({
    collection: 'paper-files',
    data: { label },
    file: { data, mimetype: 'application/pdf', name, size: data.byteLength },
  })
  return { id: doc.id, created: true }
}

/** The id of an upload field at depth 0 or depth 1. */
function idOf(value: number | { id: number } | null | undefined) {
  return value && typeof value === 'object' ? value.id : (value ?? null)
}

/**
 * Local authoring endpoint for the papers collection. It is not available in
 * a production build.
 *
 * 1. It checks the request. A request with an error changes nothing.
 * 2. It uploads the paper PDF and the slides. The request names files in the
 *    seed directory (`DEV_SEED_FILE_DIR`, default `.tmp/seed-files`).
 * 3. It creates the Audio Grounding record. On an existing record it adds only
 *    the files that the record does not have. With `"update": true` it also
 *    writes the text fields of the seed file again. It never changes the
 *    status, the slug, the order, or the "featured" switch of an existing record.
 * 4. It copies each publication row of "Selected work" to a draft paper.
 *
 * You can call it again safely: it creates only what is missing.
 */
export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') {
    return Response.json({ error: 'Not found' }, { status: 404 })
  }

  const token = request.headers.get('x-seed-token')
  if (!process.env.DEV_SEED_TOKEN || token !== process.env.DEV_SEED_TOKEN) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // All checks come before the first write.
  let body: Body
  let pdfData: Buffer | undefined
  let slidesData: Buffer | undefined
  try {
    body = parseBody(await request.text())
    if (body.pdf) pdfData = await readSeedPdf('pdf', body.pdf)
    if (body.slides) slidesData = await readSeedPdf('slides', body.slides)
  } catch (error) {
    if (error instanceof BadRequest) return Response.json({ error: error.message }, { status: 400 })
    throw error
  }

  const payload = await getPayload({ config })
  const report = { files: [] as string[], paper: '', drafts: [] as string[], skipped: [] as string[] }

  const pdf = await upload(payload, pdfData, AUDIO_GROUNDING_FILES.pdf.label, AUDIO_GROUNDING_FILES.pdf.name)
  const slides = await upload(payload, slidesData, AUDIO_GROUNDING_FILES.slides.label, AUDIO_GROUNDING_FILES.slides.name)
  if (pdf?.created) report.files.push(AUDIO_GROUNDING_FILES.pdf.name)
  if (slides?.created) report.files.push(AUDIO_GROUNDING_FILES.slides.name)

  const work = await payload.find({ collection: 'work', where: { kind: { equals: 'publication' } }, pagination: false, depth: 0 })
  const papers = await payload.find({ collection: 'papers', pagination: false, depth: 0 })
  const known = new Set(papers.docs.map((paper) => normaliseTitle(paper.title)))
  const knownSources = new Set(papers.docs.map((paper) => paper.cvSourceId).filter(Boolean))

  const sameWork = work.docs.find((row) => normaliseTitle(row.title) === normaliseTitle(AUDIO_GROUNDING.title))
  const slidesLink = slides ? { label: AUDIO_GROUNDING_FILES.slides.linkLabel, file: slides.id } : null

  const existing = papers.docs.find((paper) => paper.slug === AUDIO_GROUNDING.slug)
  if (existing) {
    const changes: string[] = []

    // An editor owns these four fields after the first seed, so a text update leaves them.
    const text: Partial<typeof AUDIO_GROUNDING> = { ...AUDIO_GROUNDING }
    for (const field of EDITOR_FIELDS) delete text[field]
    const data: Partial<Omit<PaperDoc, 'id' | 'createdAt' | 'updatedAt'>> = body.update ? text : {}
    if (body.update) changes.push('text updated from the seed file')

    // A file that the record does not have yet. A file that an editor set stays.
    if (pdf && !idOf(existing.pdf)) {
      data.pdf = pdf.id
      changes.push('PDF attached')
    }
    const links = existing.links ?? []
    const hasSlides = links.some((link) => idOf(link.file) === slides?.id || link.label === slidesLink?.label)
    if (slidesLink && !hasSlides) {
      data.links = [...links.map((link) => ({ ...link, file: idOf(link.file) })), slidesLink]
      changes.push('slides attached')
    }

    if (changes.length) await payload.update({ collection: 'papers', id: existing.id, data })
    report.paper = changes.length ? changes.join(', ') : 'exists, not changed'
  } else {
    await payload.create({
      collection: 'papers',
      data: {
        ...AUDIO_GROUNDING,
        cvSourceId: sameWork?.sourceId ?? undefined,
        pdf: pdf?.id,
        links: slidesLink ? [slidesLink] : [],
      },
    })
    report.paper = 'created'
    known.add(normaliseTitle(AUDIO_GROUNDING.title))
  }

  // The CV has no full author list. Each draft waits for you in the admin panel.
  for (const row of work.docs) {
    if (known.has(normaliseTitle(row.title)) || (row.sourceId && knownSources.has(row.sourceId))) {
      report.skipped.push(row.title)
      continue
    }
    await payload.create({
      collection: 'papers',
      data: {
        status: 'draft',
        slug: slugify(row.title),
        title: row.title,
        year: row.year || String(new Date().getFullYear()),
        venue: row.venue ?? undefined,
        summary: row.summary ?? undefined,
        externalUrl: row.link ?? undefined,
        cvSourceId: row.sourceId ?? undefined,
        bodyType: 'none',
      },
    })
    known.add(normaliseTitle(row.title))
    report.drafts.push(row.title)
  }

  revalidatePath('/')
  revalidatePath('/papers')
  revalidatePath(`/papers/${AUDIO_GROUNDING.slug}`)
  revalidatePath('/sitemap.xml')

  return Response.json({ ok: true, ...report })
}
