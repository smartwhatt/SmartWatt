import { paperAsset } from '@/lib/papers/asset'

/** The public address of a file in `papers/audio-grounding/assets/`. */
export function asset(path: string) {
  return paperAsset('audio-grounding', path)
}
