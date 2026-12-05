/**
 * Keys of the interactive paper pages that exist in code.
 *
 * This file has no React import, so the Payload config can read it. To add an
 * interactive page: add its key here, then add the component to `registry.ts`.
 */
export const INTERACTIVE_KEYS = ['audio-grounding'] as const

export type InteractiveKey = (typeof INTERACTIVE_KEYS)[number]

export function isInteractiveKey(value: unknown): value is InteractiveKey {
  return typeof value === 'string' && (INTERACTIVE_KEYS as readonly string[]).includes(value)
}
