'use client'

import { useEffect } from 'react'

type BundleModule = { mount?: (part: Element) => () => void }

/**
 * Start the islands of a bundle. The HTML is already in the page, so this
 * only adds the interaction. Without JavaScript, each figure keeps its
 * first state.
 */
export default function BundleBoot({ id, src }: { id: string; src: string }) {
  useEffect(() => {
    let active = true
    const cleanups: (() => void)[] = []

    import(/* webpackIgnore: true */ src)
      .then((module: BundleModule) => {
        if (!active || typeof module.mount !== 'function') return
        for (const part of document.querySelectorAll(`[data-bundle="${id}"]`)) cleanups.push(module.mount(part))
      })
      .catch((error: unknown) => console.error('The interactive figures did not start.', error))

    return () => {
      active = false
      for (const cleanup of cleanups) cleanup()
    }
  }, [id, src])

  return null
}
