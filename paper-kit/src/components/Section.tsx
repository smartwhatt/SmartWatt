import type { ReactNode } from 'react'

import { site } from '../page'

/**
 * One section of the essay, in the style of the site: a hairline that draws
 * on first view, a small moss mark, and a serif heading.
 *
 * `id` is the anchor. Put the same id in `contents` of the page.
 */
export function Section({ id, mark, title, children }: { id: string; mark: string; title: string; children: ReactNode }) {
  return (
    <section className={site.section} id={id} data-reveal>
      <span className={site.sectionRule} aria-hidden />
      <span className={`${site.eyebrow} ${site.eyebrowAccent}`}>{mark}</span>
      <h2>{title}</h2>
      {children}
    </section>
  )
}

/** Running text in the measure and the type of the site. */
export function Prose({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={className ? `${site.prose} ${className}` : site.prose}>{children}</div>
}
