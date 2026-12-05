import type { ComponentType } from 'react'

import type { ContentsItem } from '@/components/papers/PaperHeader'
import type { Paper } from '@/lib/papers'

import { isInteractiveKey, type InteractiveKey } from './keys'

/** What one interactive paper page gives to the shared paper page. */
export type InteractivePaper = {
  /** The body of the page. A server component. */
  Essay: ComponentType<{ paper: Paper }>
  /** Section links for the header. */
  contents: ContentsItem[]
  /** Optional. A small figure for the header aside. */
  HeaderFigure?: ComponentType
  /** Optional. Data credits for the end of the page. */
  Credits?: ComponentType
}

/**
 * Each entry loads its page on demand. A paper page that does not use an entry
 * does not load the code of that entry.
 *
 * To add a page: add its key to `keys.ts`, then add one line here.
 */
const REGISTRY: Record<InteractiveKey, () => Promise<InteractivePaper>> = {
  'audio-grounding': () => import('./audio-grounding').then((module) => module.default),
}

export async function loadInteractive(key: string): Promise<InteractivePaper | null> {
  if (!isInteractiveKey(key)) return null
  return REGISTRY[key]()
}
