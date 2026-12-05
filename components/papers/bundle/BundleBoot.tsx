'use client'

import { useEffect } from 'react'

type BundleModule = { mount?: (part: Element) => () => void }

/**
 * Tell the reader that a control does not work.
 *
 * The HTML of a bundle is in the page before the script runs, so a control that
 * did not start looks the same as a control that did. Say so in words.
 */
function showFailure(part: Element) {
  if (part.querySelector('[data-bundle-failure]')) return
  const message = document.createElement('p')
  // Inline styles keep this out of the CSS of the page. The message shows only
  // when the script of a bundle fails.
  Object.assign(message.style, {
    maxWidth: '64ch',
    margin: '18px 0 0',
    fontFamily: 'var(--font-instrument), system-ui, sans-serif',
    fontSize: '11.5px',
    lineHeight: '1.7',
    color: 'var(--muted)',
  })
  message.setAttribute('role', 'status')
  message.setAttribute('data-bundle-failure', '')
  message.textContent = 'The interactive figures did not start. Reload the page to try again.'
  part.append(message)
}

/**
 * Start the islands of a bundle. The HTML is already in the page, so this
 * only adds the interaction. Without JavaScript, each figure keeps its
 * first state.
 */
export default function BundleBoot({ id, src }: { id: string; src: string }) {
  useEffect(() => {
    let active = true
    const cleanups: (() => void)[] = []
    const parts = () => document.querySelectorAll(`[data-bundle="${id}"]`)

    import(/* webpackIgnore: true */ src)
      .then((module: BundleModule) => {
        if (!active) return
        if (typeof module.mount !== 'function') {
          for (const part of parts()) showFailure(part)
          return
        }
        for (const part of parts()) cleanups.push(module.mount(part))
      })
      .catch((error: unknown) => {
        console.error('The interactive figures did not start.', error)
        if (active) for (const part of parts()) showFailure(part)
      })

    return () => {
      active = false
      for (const cleanup of cleanups) cleanup()
    }
  }, [id, src])

  return null
}
