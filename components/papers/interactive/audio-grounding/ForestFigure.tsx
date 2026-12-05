import { niceDomain, percent, signed, ticks, type Domain } from '@/lib/papers/chart'

import type { Contrast } from './data'
import e from './essay.module.css'

const POOL: Record<string, string> = { th: 'Thai', id: 'Indonesian', cv26: 'Common Voice' }

function domainOf(list: Contrast[], step: number): Domain {
  const values = list.flatMap((contrast) => contrast.seeds.flatMap((seed) => [seed.cer.lo, seed.cer.hi]))
  return niceDomain([...values, 0], step, step * 0.1)
}

/** One comparison: a row for each training seed, with the 95% interval. */
export function ContrastPlot({
  contrast,
  domain,
  step,
  title,
}: {
  contrast: Contrast
  domain: Domain
  step: number
  title?: string
}) {
  const zero = percent(0, domain)
  const clear = contrast.seeds.filter((seed) => seed.cer.excludesZero).length

  return (
    <div className={e.contrast}>
      <p className={e.contrastHead}>
        {title ? <b>{title}</b> : null}
        <span>
          {contrast.left.label} <i>minus</i> {contrast.right.label}
        </span>
        <small>
          {POOL[contrast.pool]} · {clear} of {contrast.seeds.length} intervals exclude zero
        </small>
      </p>
      <ol className={e.contrastRows}>
        {contrast.seeds.map((seed) => (
          <li key={seed.seed} data-clear={seed.cer.excludesZero}>
            <span className={e.contrastSeed}>Seed {seed.seed}</span>
            <span className={e.track} aria-hidden>
              <span className={e.zeroLine} style={{ left: `${zero}%` }} />
              <span
                className={e.interval}
                style={{
                  left: `${percent(seed.cer.lo, domain)}%`,
                  width: `${percent(seed.cer.hi, domain) - percent(seed.cer.lo, domain)}%`,
                }}
              />
              <span className={e.diffDot} style={{ left: `${percent(seed.cer.diff, domain)}%` }} />
            </span>
            <span className={e.contrastValue}>
              {signed(seed.cer.diff)}
              <small>
                {' '}
                [{signed(seed.cer.lo)}, {signed(seed.cer.hi)}]
              </small>
            </span>
          </li>
        ))}
      </ol>
      <ContrastAxis domain={domain} step={step} />
    </div>
  )
}

function ContrastAxis({ domain, step }: { domain: Domain; step: number }) {
  return (
    <div className={e.contrastAxis} aria-hidden>
      <span />
      <div className={e.axisTicks}>
        {ticks(domain, step).map((tick) => (
          <span key={tick} style={{ left: `${percent(tick, domain)}%` }}>
            {tick === 0 ? '0' : signed(tick, 0)}
          </span>
        ))}
      </div>
      <span />
    </div>
  )
}

/**
 * The two controls that separate the parts of the gain score, then all the
 * other comparisons in a disclosure.
 */
export default function ForestFigure({ contrasts }: { contrasts: Contrast[] }) {
  const subtraction = contrasts.find((contrast) => contrast.id === 'th|gain_G vs negce_G')
  const negatives = contrasts.find((contrast) => contrast.id === 'th|gain_G vs zerogain_G')
  if (!subtraction || !negatives) return null

  const featured = [subtraction, negatives]
  const rest = contrasts.filter((contrast) => !featured.includes(contrast))
  const featuredDomain = domainOf(featured, 1)
  const restDomain = domainOf(rest, 2)

  return (
    <figure className={e.figure}>
      <div className={e.contrastPair}>
        <ContrastPlot contrast={subtraction} domain={featuredDomain} step={1} title="Subtraction helps." />
        <ContrastPlot contrast={negatives} domain={featuredDomain} step={1} title="Matched negatives do not beat zero features." />
      </div>
      <p className={e.axisTitle}>
        Difference in character error rate, in percentage points. A value below zero favors the first arm.
      </p>

      <details className={e.more}>
        <summary>All {contrasts.length} comparisons</summary>
        <div className={e.contrastAll}>
          {rest.map((contrast) => (
            <ContrastPlot key={contrast.id} contrast={contrast} domain={restDomain} step={2} />
          ))}
        </div>
        <p className={e.axisTitle}>
          The other {rest.length} comparisons use one scale. (S) marks a stratified selection. The intervals have no
          correction for the number of comparisons.
        </p>
      </details>
    </figure>
  )
}
