'use client'

import { useRef, useState } from 'react'

import { fixed, percent } from '@/lib/papers/chart'
import Switch from '@/components/papers/Switch'
import type { Clip, PoolScores, Range } from './data'
import e from './essay.module.css'

type Condition = 'own' | 'zero' | 'negA' | 'negB'

const CONDITIONS: { id: Condition; label: string }[] = [
  { id: 'own', label: 'Own audio' },
  { id: 'zero', label: 'Zero features' },
  { id: 'negA', label: 'Unrelated clip A' },
  { id: 'negB', label: 'Unrelated clip B' },
]

const NAME: Record<Condition, string> = {
  own: 'own audio',
  zero: 'zero features',
  negA: 'unrelated clip A',
  negB: 'unrelated clip B',
}

/** Where one clip sits among the other FLEURS clips of its language. */
function RangeBar({ value, range }: { value: number; range: Range }) {
  const low = Math.min(value, range.p10)
  const high = Math.max(value, range.p90)
  const pad = (high - low) * 0.12 || 0.1
  const domain: [number, number] = [low - pad, high + pad]
  return (
    <span className={e.range} aria-hidden>
      <span
        className={e.rangeSpan}
        style={{ left: `${percent(range.p10, domain)}%`, right: `${100 - percent(range.p90, domain)}%` }}
      />
      <span className={e.rangeMid} style={{ left: `${percent(range.median, domain)}%` }} />
      <span className={e.rangeDot} style={{ left: `${percent(value, domain)}%` }} />
    </span>
  )
}

/**
 * The same transcript, scored under four audio inputs.
 *
 * Each text unit has two stems. The ink stem is the loss with the clip's own
 * audio. The moss stem is the loss with the audio that the reader selects.
 */
function SwapFigure({ clips, pools }: { clips: Clip[]; pools: Record<string, PoolScores> }) {
  const [clipId, setClipId] = useState(clips[0].id)
  const [condition, setCondition] = useState<Condition>('negA')
  const [probe, setProbe] = useState<number | null>(null)
  const [playing, setPlaying] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)

  const index = Math.max(0, clips.findIndex((item) => item.id === clipId))
  const clip = clips[index]
  const pool = pools[clip.lang]
  const peak = Math.max(...clip.units.flatMap((unit) => [unit.own, unit.zero, unit.negA, unit.negB]))
  const longest = Math.max(clip.durationS, ...clip.negatives.map((negative) => negative.durationS))
  const step = Math.min(12, 300 / clip.units.length)

  const source = condition === 'own' ? clip.audio : condition === 'negA' ? clip.negatives[0].audio : condition === 'negB' ? clip.negatives[1].audio : ''
  const conditionLoss =
    condition === 'own' ? clip.scores.L : condition === 'zero' ? clip.scores.Z : clip.negatives[condition === 'negA' ? 0 : 1].ce

  // A new clip or a new input stops the sound. Nothing plays by itself.
  const reset = () => {
    audio.current?.pause()
    setPlaying(false)
    setProbe(null)
  }
  const selectClip = (id: string) => {
    reset()
    setClipId(id)
  }
  const selectCondition = (next: Condition) => {
    reset()
    setCondition(next)
  }

  const toggle = () => {
    const element = audio.current
    if (!element || !source) return
    if (playing) {
      element.pause()
      setPlaying(false)
      return
    }
    element.currentTime = 0
    element.play().then(
      () => setPlaying(true),
      () => setPlaying(false),
    )
  }

  const layers: { id: Condition; mel: string; duration: number }[] = [
    { id: 'own', mel: clip.mel, duration: clip.durationS },
    { id: 'negA', mel: clip.negatives[0].mel, duration: clip.negatives[0].durationS },
    { id: 'negB', mel: clip.negatives[1].mel, duration: clip.negatives[1].durationS },
  ]
  const duration = layers.find((layer) => layer.id === condition)?.duration

  const readout: { symbol: string; label: string; value: number; range: Range; digits: number; on: boolean; key?: boolean }[] = [
    { symbol: 'L', label: 'own audio', value: clip.scores.L, range: pool.L, digits: 2, on: condition === 'own' },
    { symbol: 'Z', label: 'zero features', value: clip.scores.Z, range: pool.Z, digits: 2, on: condition === 'zero' },
    { symbol: 'B', label: 'unrelated audio, mean of 2', value: clip.scores.B, range: pool.B, digits: 2, on: condition === 'negA' || condition === 'negB' },
    { symbol: 'G', label: 'gain, B − L', value: clip.scores.G, range: pool.G, digits: 2, on: false, key: true },
    { symbol: 'R', label: 'ratio, L ÷ Z', value: clip.scores.R, range: pool.R, digits: 3, on: false, key: true },
  ]

  const unit = probe === null ? null : clip.units[probe]

  return (
    <figure className={e.figure} data-no-ripple>
      <div className={e.swapTop}>
        <Switch
          label="Clip"
          stacked
          value={clipId}
          onChange={selectClip}
          options={clips.map((item, position) => ({ id: item.id, label: item.role, mark: String(position + 1) }))}
        />

        <div className={e.swapStage}>
          <p className={e.swapMeta}>
            <b>
              Clip {index + 1} of {clips.length}
            </b>
            <span>{clip.language}</span>
            <span>{fixed(clip.durationS, 1)} s</span>
            <span>{clip.tokens} tokens</span>
          </p>

          <div className={e.plateRow}>
            <div className={e.plate} data-condition={condition}>
              {layers.map((layer) => (
                <span
                  key={`${clip.id}-${layer.id}`}
                  className={`${e.plateLayer} ${layer.id === 'own' ? '' : e.plateLayerAlt}`}
                  data-on={condition === layer.id}
                  style={{
                    width: `${(layer.duration / longest) * 100}%`,
                    WebkitMaskImage: `url(${layer.mel})`,
                    maskImage: `url(${layer.mel})`,
                  }}
                />
              ))}
              <span className={e.plateZero} data-on={condition === 'zero'}>
                Every value is zero
              </span>
            </div>
            <p className={e.plateNote}>
              <span>
                The model receives: <b>{NAME[condition]}</b>
                {duration ? `, ${fixed(duration, 1)} s` : ''}
              </span>
              {source ? (
                <button type="button" className={e.listen} onClick={toggle} aria-pressed={playing}>
                  {playing ? 'Stop' : 'Play this audio'}
                </button>
              ) : (
                <span className={e.listenOff}>This input has no sound</span>
              )}
            </p>
            {source ? (
              <audio ref={audio} src={source} preload="none" onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} />
            ) : null}
          </div>

          <Switch label="Audio for the model" value={condition} onChange={selectCondition} options={CONDITIONS} />

          <div
            className={`${e.stems} ${clip.lang === 'th' ? e.stemsThai : ''}`}
            lang={clip.lang}
            style={{ '--n': clip.units.length } as React.CSSProperties}
            onPointerLeave={() => setProbe(null)}
            role="img"
            aria-label={`Loss for each unit of the transcript "${clip.text}". Mean loss with own audio: ${fixed(clip.scores.L)}. Mean loss with ${NAME[condition]}: ${fixed(conditionLoss)}. The table after the figure gives the value of each unit.`}
          >
            {clip.units.map((item, position) => (
              <span
                key={`${clip.id}-${position}`}
                className={e.unit}
                data-probe={probe === position}
                onPointerEnter={() => setProbe(position)}
                style={
                  {
                    '--own': item.own / peak,
                    '--alt': item[condition] / peak,
                    '--delay': `${Math.round(position * step)}ms`,
                  } as React.CSSProperties
                }
              >
                <span className={e.stemBox} aria-hidden>
                  <i className={e.stemOwn} />
                  <i className={e.stemAlt} />
                </span>
                <span className={e.unitText}>{item.t}</span>
              </span>
            ))}
          </div>

          {clip.gloss ? <p className={e.gloss}>“{clip.gloss}”</p> : null}

          <p className={e.probe}>
            {unit ? (
              <>
                <b lang={clip.lang}>{unit.t}</b>
                <span>
                  own audio <i>{fixed(unit.own)}</i>
                </span>
                {condition === 'own' ? null : (
                  <span className={e.probeAlt}>
                    {NAME[condition]} <i>{fixed(unit[condition])}</i>
                  </span>
                )}
              </>
            ) : (
              <>
                <span className={e.keyOwn}>own audio</span>
                <span className={e.keyAlt}>{NAME[condition]}</span>
                <span>
                  tallest stem <i>{fixed(peak, 1)}</i> nats
                </span>
              </>
            )}
          </p>
        </div>
      </div>

      <dl className={e.readout}>
        {readout.map((item) => (
          <div key={item.symbol} data-on={item.on} data-key={item.key ? 'true' : undefined}>
            <dt>
              <i>{item.symbol}</i>
              {item.label}
            </dt>
            <dd>{fixed(item.value, item.digits)}</dd>
            <RangeBar value={item.value} range={item.range} />
          </div>
        ))}
      </dl>

      {/* The stems show a value only on hover. This table gives the same values to a keyboard and to a screen reader. */}
      <details className={`${e.more} ${e.unitMore}`}>
        <summary>Loss for each unit, as a table</summary>
        <div className={e.unitScroll}>
          <table className={e.unitTable}>
            <caption className={e.srOnly}>
              Loss in nats for each unit of clip {index + 1}, under the four audio inputs
            </caption>
            <thead>
              <tr>
                <th scope="col">Unit</th>
                {CONDITIONS.map((item) => (
                  <th key={item.id} scope="col" data-on={condition === item.id}>
                    {item.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {clip.units.map((item, position) => (
                <tr key={`${clip.id}-${position}`}>
                  <th scope="row" lang={clip.lang}>
                    {item.t}
                  </th>
                  {CONDITIONS.map((column) => (
                    <td key={column.id} data-on={condition === column.id}>
                      {fixed(item[column.id])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>

      <noscript>
        <p className={e.caption}>
          With JavaScript off, the figure shows clip 1 with unrelated clip A. <a href={clips[0].audio}>Download the audio of clip 1.</a>
        </p>
      </noscript>
    </figure>
  )
}

export { SwapFigure as Swap }
