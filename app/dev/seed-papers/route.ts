import { readFile } from 'node:fs/promises'

import { revalidatePath } from 'next/cache'
import { getPayload, type Payload } from 'payload'

import config from '@payload-config'
import { AUDIO_GROUNDING, AUDIO_GROUNDING_FILES } from '@/lib/papers/seed/audio-grounding'

export const dynamic = 'force-dynamic'

type Body = { pdf?: string; slides?: string; update?: boolean }

function normalise(title: string) {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function slugify(title: string) {
  return normalise(title).split(' ').slice(0, 8).join('-')
}

/** Upload a local file one time. A second call finds the first upload by its label. */
async function upload(payload: Payload, path: string | undefined, label: string, name: string) {
  const existing = await payload.find({ collection: 'paper-files', where: { label: { equals: label } }, limit: 1, depth: 0 })
  if (existing.docs[0]) return { id: existing.docs[0].id, created: false }
  if (!path) return null

  const data = await readFile(path)
  const doc = await payload.create({
    collection: 'paper-files',
    data: { label },
    file: { data, mimetype: 'application/pdf', name, size: data.byteLength },
  })
  return { id: doc.id, created: true }
}

/**
 * Local authoring endpoint for the papers collection. It is not available in
 * a production build.
 *
 * 1. It uploads the paper PDF and the slides from the paths in the request.
 * 2. It creates the Audio Grounding record. An existing record does not change,
 *    unless the request has `"update": true`.
 * 3. It copies each publication row of "Selected work" to a draft paper.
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

  let body: Body = {}
  try {
    body = (await request.json()) as Body
  } catch {
    // An empty body is fine: the route then uploads no file.
  }

  const payload = await getPayload({ config })
  const report = { files: [] as string[], paper: '', drafts: [] as string[], skipped: [] as string[] }

  const pdf = await upload(payload, body.pdf, AUDIO_GROUNDING_FILES.pdf.label, AUDIO_GROUNDING_FILES.pdf.name)
  const slides = await upload(payload, body.slides, AUDIO_GROUNDING_FILES.slides.label, AUDIO_GROUNDING_FILES.slides.name)
  if (pdf?.created) report.files.push(AUDIO_GROUNDING_FILES.pdf.name)
  if (slides?.created) report.files.push(AUDIO_GROUNDING_FILES.slides.name)

  const work = await payload.find({ collection: 'work', where: { kind: { equals: 'publication' } }, limit: 200, depth: 0 })
  const papers = await payload.find({ collection: 'papers', limit: 500, depth: 0 })
  const known = new Set(papers.docs.map((paper) => normalise(paper.title)))
  const knownSources = new Set(papers.docs.map((paper) => paper.cvSourceId).filter(Boolean))

  const sameWork = work.docs.find((row) => normalise(row.title) === normalise(AUDIO_GROUNDING.title))

  const existing = papers.docs.find((paper) => paper.slug === AUDIO_GROUNDING.slug)
  if (existing && body.update) {
    // `update: true` writes the text of the seed file again. It keeps the files and the links.
    await payload.update({ collection: 'papers', id: existing.id, data: AUDIO_GROUNDING })
    report.paper = 'updated from the seed file'
  } else if (existing) {
    report.paper = 'exists, not changed'
  } else {
    await payload.create({
      collection: 'papers',
      data: {
        ...AUDIO_GROUNDING,
        cvSourceId: sameWork?.sourceId ?? undefined,
        pdf: pdf?.id,
        links: slides ? [{ label: AUDIO_GROUNDING_FILES.slides.linkLabel, file: slides.id }] : [],
      },
    })
    report.paper = 'created'
    known.add(normalise(AUDIO_GROUNDING.title))
  }

  // The CV has no full author list. Each draft waits for you in the admin panel.
  for (const row of work.docs) {
    if (known.has(normalise(row.title)) || (row.sourceId && knownSources.has(row.sourceId))) {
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
    known.add(normalise(row.title))
    report.drafts.push(row.title)
  }

  revalidatePath('/')
  revalidatePath('/papers')
  revalidatePath(`/papers/${AUDIO_GROUNDING.slug}`)
  revalidatePath('/sitemap.xml')

  return Response.json({ ok: true, ...report })
}
