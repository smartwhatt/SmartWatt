/**
 * Build the chart data for /papers/audio-grounding from the result files of
 * the paper repository. The site commits the output, so a deploy does not need
 * the paper repository.
 *
 *   RANGSITRA_REPO=/path/to/rangsitra-whisper npx tsx scripts/papers/audio-grounding/build-data.ts
 *
 * Units: the source files mix percent and fractions. Every value in the output
 * is in percent (error rates) or percentage points (differences).
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const repo = process.env.RANGSITRA_REPO
if (!repo) {
  console.error('Set RANGSITRA_REPO to the paper repository.')
  process.exit(1)
}
const outDir = path.join(root, 'content/papers/audio-grounding')

type Run = {
  pool: string
  method: string
  stratified: boolean
  study: string
  seed: number
  cer: number
  wer: number
  runtime_h: number
  selected_h: number
  fleurs_cer?: number | null
  cv26_cer?: number | null
}

type Interval = {
  ci_high: number
  ci_low: number
  clusters: number
  difference: number
  draws: number
  excludes_zero: boolean
}

type Contrast = {
  label: string
  pool: string
  seed: number
  interpretation: string
  cer: Interval
  wer: Interval
}

const POOLS = {
  th: { label: 'Thai GigaSpeech2', short: 'Thai', poolHours: 100, budgetHours: 20, trainClips: 91366, testClips: 8823, clusters: 32 },
  id: { label: 'Indonesian GigaSpeech2', short: 'Indonesian', poolHours: 100, budgetHours: 20, trainClips: 96047, testClips: 14250, clusters: 104 },
  cv26: { label: 'Common Voice 26 Thai', short: 'Common Voice', poolHours: 19.62, budgetHours: 10, trainClips: 16315, testClips: 2000, clusters: null },
} as const

const METHOD_LABEL: Record<string, string> = {
  random: 'Random',
  audio_ce: 'Low CE',
  legacy_ratio: 'Zero-feature ratio',
  negative_ce: 'Negative CE',
  zero_feature_gain: 'Zero-feature gain',
  matched_gain: 'Matched gain',
  all: 'Full pool',
}

// The row order of Table II in the paper.
const METHOD_ORDER = ['random', 'audio_ce', 'legacy_ratio', 'negative_ce', 'zero_feature_gain', 'matched_gain', 'all']

const CONTRAST_ARM: Record<string, string> = {
  gain: 'matched_gain',
  negce: 'negative_ce',
  zerogain: 'zero_feature_gain',
  ratio: 'legacy_ratio',
  ce: 'audio_ce',
  random: 'random',
}

const round = (value: number, places = 2) => Number(value.toFixed(places))

function stats(values: number[]) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / Math.max(values.length - 1, 1)
  return { mean: round(mean), sd: round(Math.sqrt(variance)), seeds: values.map((value) => round(value)) }
}

function armLabel(method: string, stratified: boolean) {
  return `${METHOD_LABEL[method] ?? method}${stratified ? ' (S)' : ''}`
}

function armId(pool: string, method: string, stratified: boolean) {
  return `${pool}|${method}|${stratified ? 'stratified' : 'global'}`
}

async function json<T>(relative: string): Promise<T> {
  return JSON.parse(await readFile(path.join(repo as string, relative), 'utf8')) as T
}

async function main() {
  const runs = await json<Run[]>('manuscript/data/results.json')
  const contrasts = await json<Contrast[]>('manuscript/data/paired_intervals.json')
  const report = await json<{ selection_diagnostics: Record<string, Record<string, unknown>> }>(
    'outputs/lanta/extension21/reports/extension21_report.json',
  )

  // ── results ────────────────────────────────────────────────────────
  const groups = new Map<string, Run[]>()
  for (const run of runs) {
    const key = armId(run.pool, run.method, run.stratified)
    groups.set(key, [...(groups.get(key) ?? []), run])
  }

  const arms = [...groups.entries()]
    .map(([id, group]) => {
      const sorted = [...group].sort((a, b) => a.seed - b.seed)
      const first = sorted[0]
      const optional = (key: 'fleurs_cer' | 'cv26_cer') =>
        sorted.every((run) => typeof run[key] === 'number') ? stats(sorted.map((run) => run[key] as number)) : null
      return {
        id,
        pool: first.pool,
        method: first.method,
        stratified: first.stratified,
        label: armLabel(first.method, first.stratified),
        hours: round(first.selected_h),
        seeds: sorted.map((run) => run.seed),
        cer: stats(sorted.map((run) => run.cer)),
        wer: stats(sorted.map((run) => run.wer)),
        fleursCer: optional('fleurs_cer'),
        cv26Cer: optional('cv26_cer'),
        runtimeH: round(sorted.reduce((sum, run) => sum + run.runtime_h, 0) / sorted.length),
      }
    })
    .sort(
      (a, b) =>
        Object.keys(POOLS).indexOf(a.pool) - Object.keys(POOLS).indexOf(b.pool) ||
        METHOD_ORDER.indexOf(a.method) - METHOD_ORDER.indexOf(b.method) ||
        Number(a.stratified) - Number(b.stratified),
    )

  if (runs.length !== 69 || arms.length !== 23) {
    throw new Error(`Expected 69 runs in 23 arms, got ${runs.length} runs in ${arms.length} arms`)
  }

  // ── paired intervals ───────────────────────────────────────────────
  const byLabel = new Map<string, Contrast[]>()
  for (const contrast of contrasts) {
    const key = `${contrast.pool}|${contrast.label}`
    byLabel.set(key, [...(byLabel.get(key) ?? []), contrast])
  }

  const side = (pool: string, token: string) => {
    const [name, scope] = token.split('_')
    const method = CONTRAST_ARM[name]
    if (!method) throw new Error(`Unknown contrast arm: ${token}`)
    const stratified = scope === 'S'
    return { arm: armId(pool, method, stratified), label: armLabel(method, stratified) }
  }

  const interval = (value: Interval) => ({
    diff: round(value.difference * 100),
    lo: round(value.ci_low * 100),
    hi: round(value.ci_high * 100),
    excludesZero: value.excludes_zero,
  })

  const contrastOut = [...byLabel.values()].map((group) => {
    const sorted = [...group].sort((a, b) => a.seed - b.seed)
    const first = sorted[0]
    const [leftToken, rightToken] = first.label.split(' vs ')
    return {
      id: `${first.pool}|${first.label}`,
      pool: first.pool,
      left: side(first.pool, leftToken),
      right: side(first.pool, rightToken),
      note: first.interpretation,
      clusters: first.cer.clusters,
      draws: first.cer.draws,
      seeds: sorted.map((item) => ({ seed: item.seed, cer: interval(item.cer), wer: interval(item.wer) })),
    }
  })

  if (contrasts.length !== 33 || contrastOut.length !== 11) {
    throw new Error(`Expected 33 intervals in 11 contrasts, got ${contrasts.length} in ${contrastOut.length}`)
  }

  // ── what each selection keeps ──────────────────────────────────────
  const diagnostics = report.selection_diagnostics
  const selections: unknown[] = []
  const overlaps: unknown[] = []

  for (const [key, value] of Object.entries(diagnostics)) {
    if (key.startsWith('overlap|')) {
      const item = value as { pool: string; stratified: boolean; left: string; right: string; jaccard: number }
      overlaps.push({
        pool: item.pool,
        stratified: item.stratified,
        left: armLabel(item.left, item.stratified && item.left !== 'all'),
        right: armLabel(item.right, item.stratified && item.right !== 'all'),
        leftMethod: item.left,
        rightMethod: item.right,
        jaccard: round(item.jaccard, 3),
      })
      continue
    }

    const item = value as {
      pool: string
      method: string
      stratified: boolean
      rows: number
      selected_hours: number
      score_distributions?: Record<string, { mean: number; median: number; p10: number; p90: number }>
      shifts?: { mean_ce_minus_pool: number; mean_duration_minus_pool: number; retained_fraction_of_pool_rows: number }
    }
    const pick = (name: string) => {
      const entry = item.score_distributions?.[name]
      return entry ? { p10: round(entry.p10, 3), median: round(entry.median, 3), p90: round(entry.p90, 3), mean: round(entry.mean, 3) } : null
    }
    selections.push({
      id: armId(item.pool, item.method, item.stratified),
      pool: item.pool,
      label: armLabel(item.method, item.stratified),
      clips: item.rows,
      hours: round(item.selected_hours),
      keptFraction: item.shifts ? round(item.shifts.retained_fraction_of_pool_rows, 4) : null,
      ceShift: item.shifts ? round(item.shifts.mean_ce_minus_pool, 3) : null,
      durationShiftS: item.shifts ? round(item.shifts.mean_duration_minus_pool, 3) : null,
      L: pick('positive_ce'),
      Z: pick('zero_feature_ce'),
      B: pick('negative_ce_mean'),
      G: pick('gain'),
      R: pick('ratio'),
    })
  }

  await mkdir(outDir, { recursive: true })
  const write = (name: string, data: unknown) => writeFile(path.join(outDir, name), `${JSON.stringify(data, null, 1)}\n`)

  await write('results.json', { unit: 'percent', runs: runs.length, updates: 2400, pools: POOLS, arms })
  await write('contrasts.json', { unit: 'percentage points', draws: 2000, contrasts: contrastOut })
  await write('selection.json', { selections, overlaps })

  const find = (id: string) => arms.find((arm) => arm.id === id)?.cer.mean
  console.log('Thai ratio', find('th|legacy_ratio|global'), 'Thai gain', find('th|matched_gain|global'))
  console.log('Indonesian gain (S)', find('id|matched_gain|stratified'), 'CV26 full', find('cv26|all|global'))
  console.log(`Wrote ${arms.length} arms, ${contrastOut.length} contrasts, ${selections.length} selections, ${overlaps.length} overlaps`)
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
