import { cache } from 'react'
import { getPayload } from 'payload'

import config from '@payload-config'
import type { WorkItem } from '@/lib/site-data'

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
  notebook?: PaperFile
  body: unknown
  featured: boolean
  order: number
  cvSourceId: string
  updatedAt?: string
}

type AnyDoc = Record<string, unknown>

function str(value: unknown, fallback = '') {
  return typeof value === 'string' ? value : fallback
}

function arr<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : []
}

function mapFile(value: unknown): PaperFile | undefined {
  if (!value || typeof value !== 'object') return undefined
  const doc = value as AnyDoc
  const url = str(doc.url)
  if (!url) return undefined
  return {
    url,
    filename: str(doc.filename),
    filesize: typeof doc.filesize === 'number' ? doc.filesize : 0,
    mimeType: str(doc.mimeType),
  }
}

function mapPaper(doc: AnyDoc): Paper {
  const bodyType = str(doc.bodyType, 'none') as PaperBodyType
  return {
    id: String(doc.id),
    slug: str(doc.slug),
    title: str(doc.title),
    displayTitle: str(doc.displayTitle),
    year: str(doc.year),
    venue: str(doc.venue),
    venueFull: str(doc.venueFull),
    publishedAt: str(doc.publishedAt) || undefined,
    summary: str(doc.summary),
    abstract: str(doc.abstract),
    keywords: str(doc.keywords)
      .split(',')
      .map((keyword) => keyword.trim())
      .filter(Boolean),
    authors: arr<AnyDoc>(doc.authors).map((author) => ({
      name: str(author.name),
      url: str(author.url),
      affiliations: str(author.affiliations)
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean),
      isMe: Boolean(author.isMe),
      corresponding: Boolean(author.corresponding),
    })),
    pdf: mapFile(doc.pdf),
    copyrightNotice: str(doc.copyrightNotice),
    doi: str(doc.doi),
    externalUrl: str(doc.externalUrl),
    links: arr<AnyDoc>(doc.links)
      .map((link) => {
        const file = mapFile(link.file)
        return { label: str(link.label), url: str(link.url) || file?.url || '', file }
      })
      .filter((link) => link.label && link.url),
    bibtex: str(doc.bibtex),
    acknowledgment: str(doc.acknowledgment),
    bodyType,
    interactiveKey: str(doc.interactiveKey),
    notebook: mapFile(doc.notebook),
    body: doc.body ?? null,
    featured: Boolean(doc.featured),
    order: typeof doc.order === 'number' ? doc.order : 0,
    cvSourceId: str(doc.cvSourceId),
    updatedAt: str(doc.updatedAt) || undefined,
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
 * The home page calls this too. A database error must not break that page, so
 * this function reports the error and returns an empty list.
 */
export const getPapers = cache(async (): Promise<Paper[]> => {
  try {
    const payload = await getPayload({ config })
    const result = await payload.find({
      collection: 'papers',
      where: { status: { equals: 'published' } },
      limit: 200,
      depth: 1,
    })
    return (result.docs as unknown as AnyDoc[]).map(mapPaper).sort(byYearThenOrder)
  } catch (error) {
    console.error('Could not read papers from the CMS.', error)
    return []
  }
})

export const getPaper = cache(async (slug: string): Promise<Paper | null> => {
  const papers = await getPapers()
  return papers.find((paper) => paper.slug === slug) ?? null
})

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

function normalise(title: string) {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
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
        (paper.cvSourceId && paper.cvSourceId === item.sourceId) || normalise(paper.title) === normalise(item.title),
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
