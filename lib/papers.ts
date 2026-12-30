import { cache } from 'react'
import { getPayload } from 'payload'

import config from '@payload-config'
import { normaliseTitle } from '@/lib/papers/title'
import type { WorkItem } from '@/lib/site-data'
import type { PaperBundleRef } from '@/lib/papers/bundle'
import type { Paper as PaperDoc, PaperBundle as PaperBundleDoc, PaperFile as PaperFileDoc } from '@/payload-types'

export type PaperBodyType = 'none' | 'interactive' | 'notebook' | 'article'

export type PaperFile = {
  url: string
  filename: string
  filesize: number
  mimeType: string
}

export type PaperAuthor = {
  name: string
  url: string
  affiliations: string[]
  isMe: boolean
  corresponding: boolean
}

export type PaperLink = {
  label: string
  url: string
  file?: PaperFile
}

export type Paper = {
  id: string
  slug: string
  title: string
  displayTitle: string
  year: string
  venue: string
  venueFull: string
  publishedAt?: string
  summary: string
  abstract: string
  keywords: string[]
  authors: PaperAuthor[]
  pdf?: PaperFile
  copyrightNotice: string
  doi: string
  externalUrl: string
  links: PaperLink[]
  bibtex: string
  acknowledgment: string
  bodyType: PaperBodyType
  interactiveKey: string
  bundle?: PaperBundleRef
  notebook?: PaperFile
  body: unknown
  featured: boolean
  order: number
  cvSourceId: string
  updatedAt?: string
}

/** An upload field holds the file record at depth 1, and only its id at depth 0. */
function mapFile(value: number | PaperFileDoc | null | undefined): PaperFile | undefined {
  if (!value || typeof value !== 'object' || !value.url) return undefined
  return {
    url: value.url,
    filename: value.filename ?? '',
    filesize: value.filesize ?? 0,
    mimeType: value.mimeType ?? '',
  }
}

/** The bundle of an interactive paper, at depth 1. A bundle with no files is not usable. */
function mapBundle(value: number | PaperBundleDoc | null | undefined): PaperBundleRef | undefined {
  if (!value || typeof value !== 'object' || !value.base || !value.sha256 || !value.name) return undefined
  return { id: String(value.id), name: value.name, sha256: value.sha256, base: value.base, manifest: value.manifest }
}

function lines(value: string | null | undefined, separator: string) {
  return (value ?? '')
    .split(separator)
    .map((line) => line.trim())
    .filter(Boolean)
}

function mapPaper(doc: PaperDoc): Paper {
  return {
    id: String(doc.id),
    slug: doc.slug,
    title: doc.title,
    displayTitle: doc.displayTitle ?? '',
    year: doc.year,
    venue: doc.venue ?? '',
    venueFull: doc.venueFull ?? '',
    publishedAt: doc.publishedAt || undefined,
    summary: doc.summary ?? '',
    abstract: doc.abstract ?? '',
    keywords: lines(doc.keywords, ','),
    authors: (doc.authors ?? []).map((author) => ({
      name: author.name,
      url: author.url ?? '',
      affiliations: lines(author.affiliations, '\n'),
      isMe: Boolean(author.isMe),
      corresponding: Boolean(author.corresponding),
    })),
    pdf: mapFile(doc.pdf),
    copyrightNotice: doc.copyrightNotice ?? '',
    doi: doc.doi ?? '',
    externalUrl: doc.externalUrl ?? '',
    links: (doc.links ?? [])
      .map((link) => {
        const file = mapFile(link.file)
        return { label: link.label, url: link.url || file?.url || '', file }
      })
      .filter((link) => link.label && link.url),
    bibtex: doc.bibtex ?? '',
    acknowledgment: doc.acknowledgment ?? '',
    bodyType: doc.bodyType,
    interactiveKey: doc.interactiveKey ?? '',
    bundle: mapBundle(doc.bundle),
    notebook: mapFile(doc.notebook),
    body: doc.body ?? null,
    featured: Boolean(doc.featured),
    order: doc.order ?? 0,
    cvSourceId: doc.cvSourceId ?? '',
    updatedAt: doc.updatedAt || undefined,
  }
}

function byYearThenOrder(a: Paper, b: Paper) {
  return (
    Number(b.year) - Number(a.year) ||
    a.order - b.order ||
    (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '') ||
    a.title.localeCompare(b.title)
  )
}

/**
 * Every published paper, newest first. A draft never leaves the CMS.
 *
 * A database error is not an empty list. This function lets the error pass,
 * so a paper route fails and Next.js keeps the last good page. A caller that
 * can work with no papers, such as the home page, uses `getPapersOrNone`.
 */
export const getPapers = cache(async (): Promise<Paper[]> => {
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'papers',
    where: { status: { equals: 'published' } },
    // No page limit: a paper past a fixed count must not vanish from the list.
    pagination: false,
    depth: 1,
  })
  return result.docs.map(mapPaper).sort(byYearThenOrder)
})

/** The papers for a page that must still render when the papers table has a fault. */
export async function getPapersOrNone(): Promise<Paper[]> {
  try {
    return await getPapers()
  } catch (error) {
    console.error('Could not read papers from the CMS. The page renders with no paper links.', error)
    return []
  }
}

/** One published paper by its slug. `null` means that no such paper exists. */
export const getPaper = cache(async (slug: string): Promise<Paper | null> => {
  const payload = await getPayload({ config })
  const result = await payload.find({
    collection: 'papers',
    where: { and: [{ slug: { equals: slug } }, { status: { equals: 'published' } }] },
    limit: 1,
    depth: 1,
  })
  const doc = result.docs[0]
  return doc ? mapPaper(doc) : null
})

/**
 * One paper by its slug, a draft too. Only the dev preview route uses this.
 * A public page must use `getPaper`.
 */
export async function getPaperAnyStatus(slug: string): Promise<Paper | null> {
  const payload = await getPayload({ config })
  const result = await payload.find({ collection: 'papers', where: { slug: { equals: slug } }, limit: 1, depth: 1 })
  const doc = result.docs[0]
  return doc ? mapPaper(doc) : null
}

/** The small label that a list row shows for a paper. */
export function paperLabel(paper: Paper) {
  if (paper.bodyType === 'interactive') return 'Interactive'
  if (paper.bodyType === 'notebook') return 'Notebook'
  if (paper.bodyType === 'article') return 'Article'
  return 'Paper'
}

export function authorLine(paper: Paper, max = 4) {
  const names = paper.authors.map((author) => author.name)
  if (names.length <= max) return names.join(', ')
  return `${names.slice(0, max).join(', ')}, and ${names.length - max} more`
}

/**
 * Join the papers with the "Selected work" rows of the home page.
 *
 * The CV sync owns the work rows. A publication row that matches a published
 * paper links to the paper page. A featured paper with no work row joins the
 * list at the top.
 */
export function mergePapersIntoWork(work: WorkItem[], papers: Paper[]): WorkItem[] {
  const used = new Set<string>()

  const rows = work.map((item) => {
    if (item.kind !== 'publication') return item
    const match = papers.find(
      (paper) =>
        (paper.cvSourceId && paper.cvSourceId === item.sourceId) || normaliseTitle(paper.title) === normaliseTitle(item.title),
    )
    if (!match) return item
    used.add(match.id)
    return { ...item, link: `/papers/${match.slug}`, venue: item.venue || match.venue }
  })

  const extra: WorkItem[] = papers
    .filter((paper) => paper.featured && !used.has(paper.id))
    .map((paper) => ({
      id: `paper-${paper.id}`,
      sourceId: '',
      title: paper.title,
      kind: 'publication',
      venue: paper.venue,
      year: paper.year,
      summary: paper.summary,
      link: `/papers/${paper.slug}`,
      featured: true,
    }))

  return [...extra, ...rows]
}
