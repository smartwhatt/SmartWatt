import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup, renderToString } from 'react-dom/server'

import { IslandCollector, type IslandRecord } from './island'
import type { PaperPage } from './page'

/**
 * Render one part of the page to HTML.
 *
 * The static render leaves an empty wrapper for each island. A second render
 * makes the HTML of each island with the markers that hydration needs.
 */
function renderPart(Component: ComponentType, prefix: string) {
  const list: IslandRecord[] = []
  let html = renderToStaticMarkup(
    <IslandCollector value={{ prefix, list }}>
      <Component />
    </IslandCollector>,
  )

  for (const record of list) {
    const inner = renderToString(createElement(record.Component, record.props as never), { identifierPrefix: `${record.id}-` })
    const empty = new RegExp(`(<div data-island="[^"]*" data-island-id="${record.id}"[^>]*>)(</div>)`)
    if (!empty.test(html)) throw new Error(`The build did not find the wrapper of island "${record.name}".`)
    html = html.replace(empty, (_, open: string, close: string) => open + inner + close)
  }

  // React puts a preload link in front of each <img>. The link is only an
  // optimisation, and the site renders the part as one root element, so remove
  // it. The browser loads the image from the <img> itself.
  html = html.replace(/<link rel="preload" as="image"[^>]*\/?>/g, '')

  return { html, islands: list.map((record) => record.name) }
}

export type RenderedPaper = {
  name: string
  contents: PaperPage['contents']
  parts: { body: string; header?: string; credits?: string }
  islands: string[]
}

export function renderPaper(page: PaperPage): RenderedPaper {
  if (!page || typeof page.name !== 'string' || !page.Body) {
    throw new Error('src/index.tsx must export a page as default: definePaper({ name, contents, Body }).')
  }
  const body = renderPart(page.Body, 'b')
  const header = page.Header ? renderPart(page.Header, 'h') : null
  const credits = page.Credits ? renderPart(page.Credits, 'c') : null

  return {
    name: page.name,
    contents: page.contents ?? [],
    parts: { body: body.html, header: header?.html, credits: credits?.html },
    islands: [...body.islands, ...(header?.islands ?? []), ...(credits?.islands ?? [])],
  }
}
