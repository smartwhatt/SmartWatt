import { clips } from './data'
import e from './essay.module.css'

/**
 * The small plate in the page header: the log-Mel input of one real clip,
 * with the loss of each text unit below it. The stems rise once.
 */
export default function HeaderFigure() {
  const clip = clips.find((item) => item.id === 'th-5') ?? clips[0]
  const peak = Math.max(...clip.units.flatMap((unit) => [unit.own, unit.negA]))

  return (
    <figure className={e.headFigure} aria-label="The log-Mel input of one clip, and the loss of each text unit">
      <span className={e.headStems} aria-hidden>
        {clip.units.map((unit, index) => (
          <span key={index} style={{ '--delay': `${260 + index * 16}ms` } as React.CSSProperties}>
            <i style={{ '--h': unit.negA / peak } as React.CSSProperties} className={e.headStemAlt} />
            <i style={{ '--h': unit.own / peak } as React.CSSProperties} />
          </span>
        ))}
      </span>
      <span className={e.headPlate} style={{ WebkitMaskImage: `url(${clip.mel})`, maskImage: `url(${clip.mel})` }} />
      <figcaption>
        One Thai clip. The plate is the input of the model. Each stem is the loss of one text unit: ink with its own
        audio, moss with unrelated audio.
      </figcaption>
    </figure>
  )
}
