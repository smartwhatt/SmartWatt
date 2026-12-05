import { RichText } from '@payloadcms/richtext-lexical/react'
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import site from '@/components/site/site.module.css'
import type { Paper } from '@/lib/papers'

import r from './renderers.module.css'

/** The rich text that the author writes in the CMS. */
export default function ArticleBody({ paper }: { paper: Paper }) {
  return (
    <section className={site.section} id="body" data-reveal>
      <span className={site.sectionRule} aria-hidden />
      <h2>Article</h2>
      <RichText className={r.rich} data={paper.body as SerializedEditorState} />
    </section>
  )
}
