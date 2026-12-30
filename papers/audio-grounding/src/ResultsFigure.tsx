'use client'

import { useState } from 'react'

import { fixed, niceDomain, percent, ticks } from '@/lib/papers/chart'
import Switch from '@/components/papers/Switch'
import type { Arm, Pool, PoolId } from './data'
import e from './essay.module.css'

type Metric = 'cer' | 'wer'

const METRICS: { id: Metric; label: string }[] = [
  { id: 'cer', label: 'Character error rate' },
  { id: 'wer', label: 'Word error rate' },
]

const POOL_ORDER: PoolId[] = ['th', 'id', 'cv26']

// The two scores that the study tests. The other rows are baselines and controls.
const STUDIED = new Set(['legacy_ratio', 'matched_gain'])

/**
 * Test error for every arm of one corpus: three seed dots, the mean, and one
 * standard deviation to each side.
 */
function ResultsFigure({ arms, pools }: { arms: Arm[]; pools: Record<PoolId, Pool> }) {
  const [poolId, setPoolId] = useState<PoolId>('th')
  const [metric, setMetric] = useState<Metric>('cer')

  const pool = pools[poolId]
  // The order follows the character error rate for both metrics, so a row keeps its place.
  const rows = arms.filter((item) => item.pool === poolId).sort((a, b) => a.cer.mean - b.cer.mean)

  const values = rows.flatMap((item) => [...item[metric].seeds, item[metric].mean - item[metric].sd, item[metric].mean + item[metric].sd])
  const spread = Math.max(...values) - Math.min(...values)
  const step = spread > 9 ? 2 : spread > 4 ? 1 : 0.5
  const domain = niceDomain(values, step, step * 0.15)
  const axis = ticks(domain, step)

  const random = rows.find((item) => item.method === 'random' && !item.stratified)
  const full = rows.find((item) => item.method === 'all')
  const references = [
    random ? { id: 'random', label: 'Random', value: random[metric].mean } : null,
    full ? { id: 'full', label: 'Full pool', value: full[metric].mean } : null,
  ].filter((item): item is { id: string; label: string; value: number } => item !== null)
  const leftmost = references.length === 2 && references[0].value <= references[1].value ? references[0].id : references[1]?.id

  return (
    <figure className={e.figure} data-no-ripple>
      <div className={e.switchRow}>
        <Switch
          label="Corpus"
          value={poolId}
          onChange={setPoolId}
          options={POOL_ORDER.map((id) => ({ id, label: pools[id].label }))}
        />
        <Switch label="Metric" value={metric} onChange={setMetric} options={METRICS} />
      </div>

      <p className={e.plotLead}>
        {pool.label}. Each subset has {fixed(pool.budgetHours, 0)} h from a pool of {pool.poolHours} h. The test set has{' '}
        {pool.testClips.toLocaleString('en-US')} clips.
      </p>

      <div className={e.plot}>
        <div className={e.plotOverlay} aria-hidden>
          {axis.map((tick) => (
            <span key={tick} className={e.gridLine} style={{ left: `${percent(tick, domain)}%` }} />
          ))}
          {references.map((reference) => (
            <span
              key={reference.id}
              className={e.refLine}
              data-side={reference.id === leftmost ? 'left' : 'right'}
              style={{ left: `${percent(reference.value, domain)}%` }}
            >
              <span>{reference.label}</span>
            </span>
          ))}
        </div>

        <ol className={e.plotRows}>
          {rows.map((item) => {
            const stat = item[metric]
            const studied = STUDIED.has(item.method)
            return (
              <li key={item.id} className={e.plotRow} data-studied={studied} data-reference={item.method === 'all' || item.method === 'random'}>
                <span className={e.plotLabel}>
                  {item.label}
                  {item.method === 'all' ? <small>{item.hours} h</small> : null}
                </span>
                <span className={e.track} aria-hidden>
                  <span
                    className={e.whisker}
                    style={{
                      left: `${percent(stat.mean - stat.sd, domain)}%`,
                      width: `${percent(stat.mean + stat.sd, domain) - percent(stat.mean - stat.sd, domain)}%`,
                    }}
                  />
                  {stat.seeds.map((seed, index) => (
                    <span key={index} className={e.seedDot} style={{ left: `${percent(seed, domain)}%` }} />
                  ))}
                  <span className={e.meanTick} style={{ left: `${percent(stat.mean, domain)}%` }} />
                </span>
                <span className={e.plotValue}>
                  {fixed(stat.mean)}
                  <small> ± {fixed(stat.sd)}</small>
                </span>
              </li>
            )
          })}
        </ol>

        <div className={e.axis} aria-hidden>
          <div className={e.axisTicks}>
            {axis.map((tick) => (
              <span key={tick} style={{ left: `${percent(tick, domain)}%` }}>
                {Number.isInteger(step) ? tick : fixed(tick, 1)}
              </span>
            ))}
          </div>
        </div>
      </div>

      <p className={e.axisTitle}>
        {metric === 'cer' ? 'Character error rate' : 'Word error rate'} on the test set, in percent. Lower is better.
      </p>
    </figure>
  )
}

export { ResultsFigure as Results }
