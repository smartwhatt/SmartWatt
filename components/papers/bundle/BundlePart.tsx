import { createElement } from 'react'

import type { LoadedBundle } from '@/lib/papers/bundle'
import type { RootElement } from '@/lib/papers/bundle-html'

/**
 * One HTML part of a bundle. The root element is a real element of the page,
 * so the CSS of the bundle sees the same tree as in the build.
 */
export default function BundlePart({ bundle, part }: { bundle: LoadedBundle; part: RootElement }) {
  return createElement(part.tag, {
    ...part.props,
    'data-bundle': bundle.id,
    dangerouslySetInnerHTML: { __html: part.inner },
  })
}
