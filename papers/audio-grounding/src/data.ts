import { asset } from './asset'

import clipsJson from './data/clips.json'
import contrastsJson from './data/contrasts.json'
import resultsJson from './data/results.json'
import selectionJson from './data/selection.json'

/** The typed view of the data files that the build scripts write. */

export type Unit = { t: string; n: number; own: number; zero: number; negA: number; negB: number }

export type Clip = {
  id: string
  lang: 'th' | 'id' | 'en'
  language: string
  role: string
  text: string
  gloss: string | null
  durationS: number
  tokens: number
  audio: string
  mel: string
  melSize: [number, number]
  negatives: { audio: string; mel: string; melSize: [number, number]; durationS: number; ce: number }[]
  units: Unit[]
  scores: { L: number; Z: number; B: number; G: number; R: number; zero_gain: number }
}

export type Range = { p10: number; median: number; p90: number }
export type PoolScores = { clips: number; L: Range; Z: Range; B: Range; G: Range; R: Range }

export type Stat = { mean: number; sd: number; seeds: number[] }
export type PoolId = 'th' | 'id' | 'cv26'
export type Arm = {
  id: string
  pool: PoolId
  method: string
  stratified: boolean
  label: string
  hours: number
  cer: Stat
  wer: Stat
}
export type Pool = { label: string; short: string; poolHours: number; budgetHours: number; trainClips: number; testClips: number }

export type Contrast = {
  id: string
  pool: PoolId
  left: { label: string }
  right: { label: string }
  note: string
  clusters: number
  seeds: { seed: number; cer: { diff: number; lo: number; hi: number; excludesZero: boolean } }[]
}

export type Overlap = { pool: PoolId; stratified: boolean; leftMethod: string; rightMethod: string; jaccard: number }

const clipData = clipsJson as unknown as {
  model: string
  modelRevision: string
  scorerCommit: string
  pools: Record<'th' | 'id' | 'en', PoolScores>
  phrases: { text: string; tokens: number; Z: number }[]
  clips: Clip[]
}

/** The data files name each clip file in assets/. The page needs the full address. */
export const clips = clipData.clips.map((clip) => ({
  ...clip,
  audio: asset(clip.audio),
  mel: asset(clip.mel),
  negatives: clip.negatives.map((negative) => ({ ...negative, audio: asset(negative.audio), mel: asset(negative.mel) })),
}))
export const clipPools = clipData.pools
export const phrases = clipData.phrases
export const scorer = { model: clipData.model, revision: clipData.modelRevision, commit: clipData.scorerCommit }

const resultData = resultsJson as unknown as { runs: number; updates: number; pools: Record<PoolId, Pool>; arms: Arm[] }
export const pools = resultData.pools
export const arms = resultData.arms
export const study = { runs: resultData.runs, updates: resultData.updates }

export const contrasts = (contrastsJson as unknown as { draws: number; contrasts: Contrast[] }).contrasts
export const bootstrapDraws = (contrastsJson as unknown as { draws: number }).draws
export const overlaps = (selectionJson as unknown as { overlaps: Overlap[] }).overlaps

export function arm(id: string) {
  const found = arms.find((item) => item.id === id)
  if (!found) throw new Error(`No result for "${id}".`)
  return found
}

export function overlap(pool: PoolId, a: string, b: string) {
  const found = overlaps.find(
    (item) =>
      item.pool === pool &&
      !item.stratified &&
      ((item.leftMethod === a && item.rightMethod === b) || (item.leftMethod === b && item.rightMethod === a)),
  )
  if (!found) throw new Error(`No overlap for ${pool} ${a} ${b}.`)
  return found.jaccard
}
