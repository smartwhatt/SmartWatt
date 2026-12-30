import BundleAssets from '@/components/papers/bundle/BundleAssets'
import BundlePart from '@/components/papers/bundle/BundlePart'
import PaperEndMatter from '@/components/papers/PaperEndMatter'
import PaperHeader, { type ContentsItem } from '@/components/papers/PaperHeader'
import PaperBody from '@/components/papers/renderers'
import type { Paper } from '@/lib/papers'
import { loadBundle } from '@/lib/papers/bundle'
import { loadRepoPaper } from '@/lib/papers/repo'

const END: ContentsItem[] = [
  { id: 'abstract', label: 'Abstract' },
  { id: 'cite', label: 'Cite this paper' },
]

/**
 * The article of one paper page: the header, the body, and the end matter.
 *
 * An interactive paper gets its body from code in this repository, or, when
 * there is no such page, from an uploaded bundle. A failed read throws, so
 * Next.js keeps the last good page and does not show an empty body.
 */
export default async function PaperView({ paper }: { paper: Paper }) {
  // The CMS key selects an in-repo page. Without a key, an interactive paper
  // uses its uploaded bundle. Do not fall back to the slug: an editor who
  // clears the key to return to a bundle must get the bundle.
  const key = paper.interactiveKey
  const repo = paper.bodyType === 'interactive' && key ? await loadRepoPaper(key) : null
  if (paper.bodyType === 'interactive' && key && !repo) {
    throw new Error(
      `The interactive page "${key}" is not in this build. Add papers/${key}/ and register it in lib/papers/repo-keys.ts and lib/papers/repo.ts, or clear the interactive key to use a bundle.`,
    )
  }
  const bundle = !repo && paper.bodyType === 'interactive' && paper.bundle ? await loadBundle(paper.bundle) : null

  const contents: ContentsItem[] = repo
    ? [...repo.contents, ...END]
    : bundle
      ? [...bundle.contents, ...END]
      : paper.bodyType === 'notebook' || paper.bodyType === 'article'
        ? [{ id: 'body', label: paper.bodyType === 'notebook' ? 'Notebook' : 'Article' }, ...END]
        : []

  const figure = repo?.Header ? <repo.Header /> : bundle?.header ? <BundlePart bundle={bundle} part={bundle.header} /> : null
  const credits = repo?.Credits ? <repo.Credits /> : bundle?.credits ? <BundlePart bundle={bundle} part={bundle.credits} /> : null

  return (
    <>
      <article>
        <PaperHeader paper={paper} contents={contents} figure={figure} />
        {repo ? <repo.Body /> : bundle ? <BundlePart bundle={bundle} part={bundle.body} /> : <PaperBody paper={paper} />}
        <PaperEndMatter paper={paper} credits={credits} />
      </article>
      {bundle ? <BundleAssets bundle={bundle} /> : null}
    </>
  )
}
