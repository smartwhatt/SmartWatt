import { preloadModule } from 'react-dom'

import type { LoadedBundle } from '@/lib/papers/bundle'

import BundleBoot from './BundleBoot'

/**
 * The stylesheet and the script of a bundle.
 *
 * React puts the stylesheet in the head, after the CSS of the site. The
 * preload starts the script early, with its integrity hash, and the import
 * in `BundleBoot` then uses that checked copy.
 */
export default function BundleAssets({ bundle }: { bundle: LoadedBundle }) {
  if (bundle.js) preloadModule(bundle.js.src, { as: 'script', integrity: bundle.js.integrity, crossOrigin: 'anonymous' })

  return (
    <>
      {bundle.css ? (
        <link rel="stylesheet" href={bundle.css.href} precedence="paper-bundle" integrity={bundle.css.integrity} crossOrigin="anonymous" />
      ) : null}
      {bundle.js ? <BundleBoot id={bundle.id} src={bundle.js.src} /> : null}
    </>
  )
}
