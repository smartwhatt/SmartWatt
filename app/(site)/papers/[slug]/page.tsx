import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { loadInteractive } from '@/components/papers/interactive/registry'
import PaperEndMatter from '@/components/papers/PaperEndMatter'
import PaperHeader, { type ContentsItem } from '@/components/papers/PaperHeader'
import PaperBody from '@/components/papers/renderers'
import SiteShell from '@/components/site/SiteShell'
import { plainHeadline } from '@/lib/headline'
import { getPaper, getPapers, type Paper } from '@/lib/papers'
import { getSiteData } from '@/lib/site-data'

// A paper that changes in the CMS shows here within one minute. The hooks of
// the collection also refresh the page at once.
export const revalidate = 60

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.smartwatt.me'

export async function generateStaticParams() {
  const papers = await getPapers()
  return papers.map((paper) => ({ slug: paper.slug }))
}

function absolute(url: string) {
  return /^https?:\/\//.test(url) ? url : `${BASE_URL}${url.startsWith('/') ? '' : '/'}${url}`
}

function description(paper: Paper) {
  const text = paper.summary || paper.abstract
  return text.length > 300 ? `${text.slice(0, 297).trimEnd()}…` : text
}

/** Google Scholar wants the date as YYYY/MM/DD. */
function scholarDate(paper: Paper) {
  if (paper.publishedAt) return paper.publishedAt.slice(0, 10).replaceAll('-', '/')
  return paper.year
}

export async function generateMetadata(props: PageProps<'/papers/[slug]'>): Promise<Metadata> {
  const { slug } = await props.params
  const [paper, { profile }] = await Promise.all([getPaper(slug), getSiteData()])
  if (!paper) return { title: `Paper not found — ${profile.name}` }

  const title = plainHeadline(paper.title)
  const text = description(paper)
  const url = `/papers/${paper.slug}`

  // The citation_* tags let Google Scholar index the page.
  const other: Record<string, string | string[]> = {
    citation_title: title,
    citation_author: paper.authors.map((author) => author.name),
    citation_publication_date: scholarDate(paper),
  }
  const venue = paper.venueFull || paper.venue
  if (venue) other.citation_conference_title = venue
  if (paper.pdf) other.citation_pdf_url = absolute(paper.pdf.url)
  if (paper.doi) other.citation_doi = paper.doi
  if (paper.keywords.length) other.citation_keywords = paper.keywords.join('; ')

  return {
    title: `${title} — ${profile.name}`,
    description: text,
    authors: paper.authors.map((author) => ({ name: author.name })),
    keywords: paper.keywords,
    alternates: { canonical: url },
    openGraph: {
      type: 'article',
      url,
      title,
      description: text,
      siteName: profile.name,
      publishedTime: paper.publishedAt,
      authors: paper.authors.map((author) => author.name),
    },
    twitter: { card: 'summary_large_image', title, description: text },
    other,
  }
}

function jsonLd(paper: Paper) {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'ScholarlyArticle',
    headline: plainHeadline(paper.title),
    name: plainHeadline(paper.title),
    url: `${BASE_URL}/papers/${paper.slug}`,
    abstract: paper.abstract || undefined,
    description: paper.summary || undefined,
    datePublished: paper.publishedAt?.slice(0, 10) || paper.year || undefined,
    keywords: paper.keywords.length ? paper.keywords.join(', ') : undefined,
    author: paper.authors.map((author) => ({
      '@type': 'Person',
      name: author.name,
      url: author.url || undefined,
      affiliation: author.affiliations.map((name) => ({ '@type': 'Organization', name })),
    })),
    isPartOf: paper.venueFull || paper.venue ? { '@type': 'PublicationIssue', name: paper.venueFull || paper.venue } : undefined,
    sameAs: paper.doi ? `https://doi.org/${paper.doi}` : paper.externalUrl || undefined,
    encoding: paper.pdf
      ? { '@type': 'MediaObject', contentUrl: absolute(paper.pdf.url), encodingFormat: 'application/pdf' }
      : undefined,
  }
  // "<" must not close the script element.
  return JSON.stringify(data).replace(/</g, '\\u003c')
}

export default async function PaperPage(props: PageProps<'/papers/[slug]'>) {
  const { slug } = await props.params
  const [paper, { profile }] = await Promise.all([getPaper(slug), getSiteData()])
  // A draft is not in the list, so a draft slug gives 404.
  if (!paper) notFound()

  const interactive = paper.bodyType === 'interactive' ? await loadInteractive(paper.interactiveKey) : null

  const contents: ContentsItem[] = interactive
    ? [...interactive.contents, { id: 'abstract', label: 'Abstract' }, { id: 'cite', label: 'Cite this paper' }]
    : paper.bodyType === 'notebook' || paper.bodyType === 'article'
      ? [
          { id: 'body', label: paper.bodyType === 'notebook' ? 'Notebook' : 'Article' },
          { id: 'abstract', label: 'Abstract' },
          { id: 'cite', label: 'Cite this paper' },
        ]
      : []

  const HeaderFigure = interactive?.HeaderFigure
  const Credits = interactive?.Credits
  const Essay = interactive?.Essay

  return (
    <SiteShell profile={profile} current="papers">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(paper) }} />
      <article>
        <PaperHeader paper={paper} contents={contents} figure={HeaderFigure ? <HeaderFigure /> : null} />
        {Essay ? <Essay paper={paper} /> : <PaperBody paper={paper} />}
        <PaperEndMatter paper={paper} credits={Credits ? <Credits /> : null} />
      </article>
    </SiteShell>
  )
}
