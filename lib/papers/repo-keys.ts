/**
 * Keys of the interactive paper pages that live in this repository.
 *
 * This file has no React import, so the Payload config can read it. To add a
 * page: make `papers/<slug>/`, add its key here, and add its loader in
 * `lib/papers/repo.ts`.
 */
export const REPO_PAPER_KEYS = ['audio-grounding'] as const

export type RepoPaperKey = (typeof REPO_PAPER_KEYS)[number]

export function isRepoPaperKey(value: unknown): value is RepoPaperKey {
  return typeof value === 'string' && (REPO_PAPER_KEYS as readonly string[]).includes(value)
}
