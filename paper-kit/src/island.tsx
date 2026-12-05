import { createContext, createElement, useContext, type ComponentType } from 'react'

export type IslandRecord = { id: string; name: string; Component: ComponentType<never>; props: unknown }

/** The build puts a list here. Each island adds itself to the list when it renders. */
export const IslandCollector = createContext<{ prefix: string; list: IslandRecord[] } | null>(null)

export type Island<P> = ComponentType<P> & { island: { name: string; Component: ComponentType<P> } }

/** A function or an element in the props does not reach the browser. Stop the build. */
function assertJson(value: unknown, where: string): void {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return
  if (Array.isArray(value)) return value.forEach((item, index) => assertJson(item, `${where}[${index}]`))
  if (typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) assertJson(item, `${where}.${key}`)
    }
    return
  }
  throw new Error(`${where} is not JSON data. An island gets its props as JSON, so pass only plain data.`)
}

/**
 * Mark a component as interactive.
 *
 * The page is static HTML. Only an island gets JavaScript in the browser. The
 * build renders the island to HTML, and the browser then hydrates that HTML.
 *
 * - The props go to the browser as JSON. Do not pass a function or an element.
 * - The name must be unique in the paper.
 * - Export each island from `src/islands.ts`, so the browser code can find it.
 * - The island gets a wrapper with `display: contents`. A CSS rule with `>` or
 *   `+` cannot select through that wrapper, so style the island from inside.
 */
export function island<P extends object>(name: string, Component: ComponentType<P>): Island<P> {
  function Placeholder(props: P) {
    const collector = useContext(IslandCollector)
    // In the browser, and inside a different island, the component renders directly.
    if (!collector) return createElement(Component, props)

    assertJson(props, `The props of island "${name}"`)
    const id = `${collector.prefix}${collector.list.length}`
    collector.list.push({ id, name, Component: Component as ComponentType<never>, props })
    return <div data-island={name} data-island-id={id} data-island-props={JSON.stringify(props)} style={{ display: 'contents' }} />
  }
  Placeholder.displayName = `Island(${name})`
  return Object.assign(Placeholder, { island: { name, Component } })
}
