import type { Metadata } from 'next'
import Link from 'next/link'

import p from '@/components/papers/paper.module.css'
import SiteShell from '@/components/site/SiteShell'
import site from '@/components/site/site.module.css'
import { authorLine, getPapers, paperLabel } from '@/lib/papers'
import { getSiteData } from '@/lib/site-data'

export const revalidate = 60

const INTRO =
  'These are the papers I wrote with my co-authors. Some papers have an interactive page that shows the method and the results. Each paper has its abstract, its files, and a citation.'

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getSiteData()
  const title = `Papers — ${profile.name}`
  return {
    title,
    description: INTRO,
    alternates: { canonical: '/papers' },
    openGraph: { type: 'website', url: '/papers', title, description: INTRO, siteName: profile.name },
    twitter: { card: 'summary_large_image', title, description: INTRO },
  }
}

export default async function PapersPage() {
  const [{ profile }, papers] = await Promise.all([getSiteData(), getPapers()])

  return (
    <SiteShell profile={profile} current="papers">
      <header className={`${p.head} ${p.headPlain}`}>
        <div>
          <p className={p.kicker}>
            <b>Research</b>
            <span>
              {papers.length} {papers.length === 1 ? 'paper' : 'papers'}
            </span>
          </p>
          <h1 className={p.title}>
            <span className={p.titleLine}>Papers</span>
          </h1>
          <p className={p.lede}>{INTRO}</p>
        </div>
      </header>

      <section className={site.section} aria-label="All papers">
        <span className={site.sectionRule} aria-hidden />
        {papers.length ? (
          <div className={p.list}>
            {papers.map((paper) => (
              <Link key={paper.id} className={p.row} href={`/papers/${paper.slug}`}>
                <span className={p.rowYear}>{paper.year}</span>
                <span className={p.rowMain}>
                  <span className={p.rowTitle}>{paper.title}</span>
                  <span className={p.rowVenue}>
                    {[authorLine(paper), paper.venue].filter(Boolean).join(' · ')}
                  </span>
                  {paper.summary ? <span className={p.rowNote}>{paper.summary}</span> : null}
                </span>
                <span className={`${p.rowKind} ${paper.bodyType === 'none' ? '' : p.rowKindRich}`}>
                  {paperLabel(paper)}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className={p.empty}>No paper is on this page yet.</p>
        )}
      </section>
    </SiteShell>
  )
}
