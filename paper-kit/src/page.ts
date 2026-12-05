import type { ComponentType } from 'react'

import { BASE_TOKEN, classToken, SHARED_CLASSES } from '../contract'

/** One paper page. `src/index.tsx` exports it as default. */
export type PaperPage = {
  /** Lower-case letters, digits, and hyphens. It names the bundle. */
  name: string
  /** Section links for the page header. Each id is the `id` of a section in `Body`. */
  contents: { id: string; label: string }[]
  /** The body of the page, between the header and the end matter of the site. */
  Body: ComponentType
  /** Optional. A small figure at the top of the header aside. One root element. */
  Header?: ComponentType
  /** Optional. Data credits below the acknowledgment. One root element. */
  Credits?: ComponentType
}

export function definePaper(page: PaperPage) {
  return page
}

/**
 * The address of a file in `assets/`, for example `asset('clips/one.m4a')`.
 *
 * The value holds a token. The site puts the real address there when it
 * renders the page. Call this in server code and pass the result to an island
 * as a prop. In CSS, use a relative `url()` instead.
 */
export function asset(path: string) {
  return `${BASE_TOKEN}/assets/${path.replace(/^\/+/, '')}`
}

type Tokens<T extends readonly string[]> = { readonly [K in T[number]]: string }

function tokens<M extends keyof typeof SHARED_CLASSES>(module: M) {
  return Object.fromEntries(SHARED_CLASSES[module].map((name) => [name, classToken(module, name)])) as Tokens<(typeof SHARED_CLASSES)[M]>
}

/**
 * Classes of the site. Use them in server code only: an island cannot use
 * them, because the browser code does not know the real names.
 */
export const site = tokens('site')
export const paper = tokens('paper')
