import { createElement, type ComponentType } from 'react'
import { hydrateRoot, type Root } from 'react-dom/client'

type IslandExport = { island?: { name: string; Component: ComponentType<never> } }

/**
 * Make the `mount` function of a bundle. The site calls `mount` for each part
 * of the page that came from the bundle.
 *
 * `mount` returns a function that removes the islands again. The removal
 * waits one tick and does nothing when the part is still in the page. React
 * runs each effect two times in development, and this keeps the islands then.
 */
export function createMount(exports: Record<string, unknown>) {
  const components = new Map<string, ComponentType<never>>()
  for (const value of Object.values(exports)) {
    const meta = (value as IslandExport | null)?.island
    if (meta) components.set(meta.name, meta.Component)
  }

  const live = new WeakMap<Element, Root>()

  return function mount(part: Element) {
    const mounted: Element[] = []

    for (const element of part.querySelectorAll<HTMLElement>('[data-island]')) {
      const Component = components.get(element.dataset.island ?? '')
      if (!Component) continue
      mounted.push(element)
      if (live.has(element)) continue
      const props = JSON.parse(element.dataset.islandProps ?? '{}')
      live.set(element, hydrateRoot(element, createElement(Component, props), { identifierPrefix: `${element.dataset.islandId}-` }))
    }

    return () => {
      setTimeout(() => {
        for (const element of mounted) {
          if (element.isConnected) continue
          live.get(element)?.unmount()
          live.delete(element)
        }
      }, 0)
    }
  }
}
