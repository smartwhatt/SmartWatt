import type { Paper } from '@/lib/papers'

import ArticleBody from './ArticleBody'
import NotebookBody from './notebook/NotebookBody'

/**
 * The body of a paper page for every body type except `interactive`.
 * A plain paper has no body: the header and the end matter are the page.
 */
export default function PaperBody({ paper }: { paper: Paper }) {
  if (paper.bodyType === 'article' && paper.body) return <ArticleBody paper={paper} />
  if (paper.bodyType === 'notebook' && paper.notebook) return <NotebookBody paper={paper} file={paper.notebook} />
  return null
}
