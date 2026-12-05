import Link from 'next/link'

import site from '@/components/site/site.module.css'
import { parseHeadline } from '@/lib/headline'
import { paperLabel, type Paper } from '@/lib/papers'

import p from './paper.module.css'

export type ContentsItem = { id: string; label: string }

function longDate(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** Unique affiliations in the order the authors name them. */
export function affiliationsOf(paper: Paper) {
  const list: string[] = []
  for (const author of paper.authors) {
    for (const affiliation of author.affiliations) {
      if (!list.includes(affiliation)) list.push(affiliation)
    }
  }
  return list
}

const FORMAT: Record<Paper['bodyType'], string> = {
  none: 'Paper',
  interactive: 'Paper with an interactive page',
  notebook: 'Paper with a notebook',
  article: 'Paper with an article',
}

/**
 * The top of every paper page. The same component serves a plain paper and an
 * interactive one. An interactive page can add a small figure and a contents list.
 */
export default function PaperHeader({
  paper,
  contents = [],
  figure = null,
}: {
  paper: Paper
  contents?: ContentsItem[]
  figure?: React.ReactNode
}) {
  const lines = parseHeadline(paper.displayTitle || paper.title)
  const affiliations = affiliationsOf(paper)
  const hasCorresponding = paper.authors.some((author) => author.corresponding)
  const published = longDate(paper.publishedAt)
  const first = contents[0]

  return (
    <header className={p.head}>
      <div>
        <div className={`${site.links} ${p.back}`}>
          <Link href="/papers">
            <span className={site.arrowLeft} aria-hidden>
              ←
            </span>{' '}
            All papers
          </Link>
        </div>

        <p className={p.kicker}>
          <b>{paperLabel(paper)}</b>
          {paper.venue ? <span>{paper.venue}</span> : paper.year ? <span>{paper.year}</span> : null}
        </p>

        <h1 className={p.title}>
          {lines.map((line, index) => (
            <span key={index} className={p.titleLine}>
              {line.map((segment, segmentIndex) =>
                segment.emphasis ? <em key={segmentIndex}>{segment.text}</em> : <span key={segmentIndex}>{segment.text}</span>,
              )}
            </span>
          ))}
        </h1>

        {paper.summary ? <p className={p.lede}>{paper.summary}</p> : null}

        {paper.authors.length ? (
          <>
            <p className={p.authors}>
              {paper.authors.map((author, index) => {
                const marks = author.affiliations.map((affiliation) => affiliations.indexOf(affiliation) + 1)
                const name = author.url ? (
                  <a href={author.url} target="_blank" rel="noreferrer">
                    {author.name}
                  </a>
                ) : (
                  author.name
                )
                return (
                  <span key={`${author.name}-${index}`}>
                    <span className={author.isMe ? p.me : undefined}>{name}</span>
                    {affiliations.length > 1 || author.corresponding ? (
                      <sup>
                        {affiliations.length > 1 ? marks.join(',') : ''}
                        {author.corresponding ? '*' : ''}
                      </sup>
                    ) : null}
                    {index < paper.authors.length - 1 ? ', ' : ''}
                  </span>
                )
              })}
            </p>

            {affiliations.length ? (
              <details className={`${site.details} ${p.affiliations}`}>
                <summary aria-label="Author affiliations">Affiliations</summary>
                <ol>
                  {affiliations.map((affiliation) => (
                    <li key={affiliation}>{affiliation}</li>
                  ))}
                </ol>
                {hasCorresponding ? <p>* Corresponding author</p> : null}
              </details>
            ) : null}
          </>
        ) : null}

        <div className={`${site.links} ${p.headLinks}`}>
          {first ? (
            <a href={`#${first.id}`}>
              Start reading{' '}
              <span className={site.arrowDown} aria-hidden>
                ↓
              </span>
            </a>
          ) : null}
          {paper.pdf ? (
            <a href={paper.pdf.url} target="_blank" rel="noreferrer">
              Paper (PDF){' '}
              <span className={site.arrowUpRight} aria-hidden>
                ↗
              </span>
            </a>
          ) : null}
          {paper.links.map((link) => (
            <a key={link.label} href={link.url} target="_blank" rel="noreferrer">
              {link.label}{' '}
              <span className={site.arrowUpRight} aria-hidden>
                ↗
              </span>
            </a>
          ))}
          {paper.externalUrl ? (
            <a href={paper.externalUrl} target="_blank" rel="noreferrer">
              Publisher page{' '}
              <span className={site.arrowUpRight} aria-hidden>
                ↗
              </span>
            </a>
          ) : null}
          <a href="#cite">
            Cite{' '}
            <span className={site.arrowDown} aria-hidden>
              ↓
            </span>
          </a>
        </div>
      </div>

      <aside className={p.side} aria-label="About this paper">
        {figure}

        <dl className={p.meta}>
          {paper.venueFull || paper.venue ? (
            <div>
              <dt>Venue</dt>
              <dd>{paper.venueFull || paper.venue}</dd>
            </div>
          ) : null}
          {published || paper.year ? (
            <div>
              <dt>{published ? 'Published' : 'Year'}</dt>
              <dd>{published || paper.year}</dd>
            </div>
          ) : null}
          <div>
            <dt>Format</dt>
            <dd>{FORMAT[paper.bodyType]}</dd>
          </div>
        </dl>

        {contents.length ? (
          <nav aria-label="On this page">
            <span className={p.sideLabel}>On this page</span>
            <ol className={p.contents}>
              {contents.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`}>{item.label}</a>
                </li>
              ))}
            </ol>
          </nav>
        ) : null}
      </aside>
    </header>
  )
}
