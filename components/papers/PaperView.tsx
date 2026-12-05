import BundleAssets from '@/components/papers/bundle/BundleAssets'
import BundlePart from '@/components/papers/bundle/BundlePart'
import PaperEndMatter from '@/components/papers/PaperEndMatter'
import PaperHeader, { type ContentsItem } from '@/components/papers/PaperHeader'
import PaperBody from '@/components/papers/renderers'
import type { Paper } from '@/lib/papers'
import { loadBundle } from '@/lib/papers/bundle'

const END: ContentsItem[] = [
  { id: 'abstract', label: 'Abstract' },
  { id: 'cite', label: 'Cite this paper' },
]

/**
 * The article of one paper page: the header, the body, and the end matter.
 *
 * An interactive paper gets its body from its bundle. A failed bundle read
 * throws, so Next.js keeps the last good page and does not show an empty body.
 */
export default async function PaperView({ paper }: { paper: Paper }) {
  const bundle = paper.bodyType === 'interactive' && paper.bundle ? await loadBundle(paper.bundle) : null

  const contents: ContentsItem[] = bundle
    ? [...bundle.contents, ...END]
    : paper.bodyType === 'notebook' || paper.bodyType === 'article'
      ? [{ id: 'body', label: paper.bodyType === 'notebook' ? 'Notebook' : 'Article' }, ...END]
      : []

  return (
    <>
      <article>
        <PaperHeader paper={paper} contents={contents} figure={bundle?.header ? <BundlePart bundle={bundle} part={bundle.header} /> : null} />
        {bundle ? <BundlePart bundle={bundle} part={bundle.body} /> : <PaperBody paper={paper} />}
        <PaperEndMatter paper={paper} credits={bundle?.credits ? <BundlePart bundle={bundle} part={bundle.credits} /> : null} />
      </article>
      {bundle ? <BundleAssets bundle={bundle} /> : null}
    </>
  )
}
