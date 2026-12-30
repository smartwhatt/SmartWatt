import type { ComponentType } from 'react'

import type { ContentsItem } from '@/components/papers/PaperHeader'

import type { RepoPaperKey } from './repo-keys'

/**
 * One interactive paper whose page is code in this repository.
 *
 * `papers/<key>/src/index.tsx` exports it: the page body, its section links,
 * and optional parts for the header and the end matter. Next builds the page
 * with the site, so there is no upload and no bundle.
 */
export type RepoPaper = {
  contents: ContentsItem[]
  Body: ComponentType
  Header?: ComponentType
  Credits?: ComponentType
}

/**
 * Each entry loads its page module on demand on the server. The other page
 * modules are not rendered. Next can still group the client components and CSS
 * of every in-repo page into the shared `/papers/[slug]` route chunk, so a
 * plain paper page can download another paper's client code and styles.
 */
const PAGES: Record<RepoPaperKey, () => Promise<{ default: RepoPaper }>> = {
  'audio-grounding': () => import('@/papers/audio-grounding/src/index'),
}

export async function loadRepoPaper(key: string): Promise<RepoPaper | null> {
  if (!Object.hasOwn(PAGES, key)) return null
  const page = await PAGES[key as RepoPaperKey]()
  return page.default
}
