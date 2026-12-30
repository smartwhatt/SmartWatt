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
  name: string
  contents: ContentsItem[]
  Body: ComponentType
  Header?: ComponentType
  Credits?: ComponentType
}

/** Each entry loads its page on demand. A paper page that does not use an entry does not load its code. */
const PAGES: Record<RepoPaperKey, () => Promise<{ default: RepoPaper }>> = {
  'audio-grounding': () => import('@/papers/audio-grounding/src/index'),
}

export async function loadRepoPaper(key: string): Promise<RepoPaper | null> {
  if (!Object.hasOwn(PAGES, key)) return null
  const page = await PAGES[key as RepoPaperKey]()
  return page.default
}
