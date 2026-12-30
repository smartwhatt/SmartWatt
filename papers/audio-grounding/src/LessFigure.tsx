import { fixed, percent, signed, type Domain } from '@/lib/papers/chart'

import type { Arm, Pool } from './data'
import e from './essay.module.css'

export type LessRow = { pool: Pool; full: Arm; subset: Arm }

/**
 * One selected subset against the full pool, for each corpus. The caller
 * selects the subset. All rows share the full-pool position, so the direction
 * of the line is the result.
 */
export default function LessFigure({ rows }: { rows: LessRow[] }) {
  const domain: Domain = [-7.5, 3.5]
  const zero = percent(0, domain)

  return (
    <figure className={e.figure}>
      <div className={e.lessHead} aria-hidden>
        <span />
        <span className={e.lessScale}>
          <span style={{ left: `${zero}%` }} data-side="left">
            ← the subset is better
          </span>
          <span style={{ left: `${zero}%` }} data-side="right">
            the full pool is better →
          </span>
        </span>
        <span />
      </div>
      <ol className={e.lessRows}>
        {rows.map(({ pool, full, subset }) => {
          const diff = subset.cer.mean - full.cer.mean
          const at = percent(diff, domain)
          return (
            <li key={pool.label} data-wins={diff < 0}>
              <span className={e.lessLabel}>
                {pool.label}
                <small>
                  {subset.label}, {fixed(subset.hours, 0)} h of {pool.poolHours} h
                </small>
              </span>
              <span className={e.track} aria-hidden>
                <span className={e.zeroLine} style={{ left: `${zero}%` }} />
                <span className={e.lessBar} style={{ left: `${Math.min(at, zero)}%`, width: `${Math.abs(at - zero)}%` }} />
                <span className={e.lessFull} style={{ left: `${zero}%` }} />
                <span className={e.lessDot} style={{ left: `${at}%` }} />
                <span className={e.lessNum} data-side={diff < 0 ? 'left' : 'right'} style={{ left: `${at}%` }}>
                  {fixed(subset.cer.mean)}
                </span>
                <span className={e.lessNum} data-side={diff < 0 ? 'right' : 'left'} data-muted style={{ left: `${zero}%` }}>
                  {fixed(full.cer.mean)}
                </span>
              </span>
              <span className={e.lessValue}>
                {signed(diff)}
                <small> points</small>
                <span className={e.srOnly}>
                  . Subset {fixed(subset.cer.mean)} percent, full pool {fixed(full.cer.mean)} percent.
                </span>
              </span>
            </li>
          )
        })}
      </ol>
      <p className={e.axisTitle}>
        Mean character error rate over three seeds, in percent. The hollow mark is the full pool. The line shows the
        change for the subset.
      </p>
    </figure>
  )
}
