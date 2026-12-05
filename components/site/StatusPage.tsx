import s from './status.module.css'

const NAME = 'Smart Wattanapornmongkol'

type Kind = '404' | '500'

const COPY: Record<Kind, { label: string; before: string; mark: string; after: string; text: string }> = {
  '404': {
    label: 'Page not found',
    before: 'Only a ',
    mark: 'tea ring',
    after: ' is on this page.',
    text: 'This address has no page. The link is old, or the address has a mistake.',
  },
  '500': {
    label: 'Server error',
    before: 'I ',
    mark: 'spilled',
    after: ' the tea.',
    text: 'Something broke on the server. It is not your mistake. Try again in a minute.',
  },
}

/** A zero drawn as the ring that a tea cup leaves on paper. */
function Ring() {
  return (
    <svg className={s.ring} viewBox="0 0 100 100" aria-hidden>
      <circle className={s.ringOuter} cx="50" cy="50" r="41" pathLength="100" strokeDasharray="89 11" transform="rotate(-64 50 50)" />
      <circle className={s.ringInner} cx="51" cy="49.2" r="36.5" pathLength="100" strokeDasharray="31 69" transform="rotate(48 50 50)" />
      <circle className={s.drop} cx="93" cy="82" r="1.5" />
      <circle className={s.drop} cx="9" cy="90" r="1" />
    </svg>
  )
}

/** The second zero of 500: a broken ring, a trail of tea, and the cup as it falls. */
function Spill() {
  return (
    <svg className={s.spill} viewBox="0 0 200 100" aria-hidden>
      <circle className={s.ringOuter} cx="50" cy="50" r="41" pathLength="100" strokeDasharray="72 28" transform="rotate(74 50 50)" />
      <circle className={s.ringInner} cx="49" cy="50.6" r="36.5" pathLength="100" strokeDasharray="26 74" transform="rotate(170 50 50)" />
      <path className={s.trail} d="M88 63c12 9 24 6 36 9 6 1.5 11 3 15 5" />
      <circle className={s.drop} cx="131" cy="87" r="1.4" />
      <circle className={s.drop} cx="104" cy="90" r="0.9" />
      <path className={s.table} d="M128 91h70" />
      {/* The cup of the home page, as it tips. It rests on the curve of the bowl, and the trail ends at the lip. */}
      <g className={s.cup} transform="translate(162 76.3) rotate(-38) scale(1.7) translate(-19 -26)">
        <path d="M9 18h20v6a10 10 0 0 1-20 0v-6Z" />
        <path d="M29 21h3.5a4.5 4.5 0 0 1 0 9H29" />
      </g>
    </svg>
  )
}

/**
 * The page for a 404 and for a server error. It needs no data from the CMS,
 * so it also works when the database does not answer.
 *
 * The links are plain anchors on purpose. A full page load is the safe way
 * to leave a page that failed.
 */
export default function StatusPage({ kind, digest = '', onRetry }: { kind: Kind; digest?: string; onRetry?: () => void }) {
  const copy = COPY[kind]

  return (
    <div className={s.root}>
      <header className={s.header}>
        <div className={s.headerInner}>
          {/* eslint-disable @next/next/no-html-link-for-pages */}
          <a className={s.brand} href="/">
            {NAME}
          </a>
          <nav className={s.nav} aria-label="Site">
            <a href="/#work">Work</a>
            <a href="/papers">Papers</a>
            <a href="/#contact">Contact</a>
          </nav>
          {/* eslint-enable @next/next/no-html-link-for-pages */}
        </div>
      </header>

      <main className={s.main} id="main">
        <p className={s.numerals} aria-hidden>
          <span>{kind === '404' ? '4' : '5'}</span>
          <Ring />
          {kind === '404' ? <span>4</span> : <Spill />}
        </p>

        <p className={s.kicker}>
          <b>Error {kind}</b>
          <span>{copy.label}</span>
        </p>

        <h1 className={s.title}>
          {copy.before}
          <em>{copy.mark}</em>
          {copy.after}
        </h1>

        <p className={s.text}>{copy.text}</p>

        <div className={s.links}>
          {onRetry ? (
            <button type="button" onClick={onRetry}>
              Try again <span aria-hidden>↻</span>
            </button>
          ) : null}
          {/* eslint-disable @next/next/no-html-link-for-pages */}
          <a href="/">
            <span className={s.arrowLeft} aria-hidden>
              ←
            </span>{' '}
            Home
          </a>
          <a href="/papers">
            Papers{' '}
            <span className={s.arrowRight} aria-hidden>
              →
            </span>
          </a>
          <a href="/#contact">
            Contact{' '}
            <span className={s.arrowRight} aria-hidden>
              →
            </span>
          </a>
          {/* eslint-enable @next/next/no-html-link-for-pages */}
        </div>

        {digest ? <p className={s.reference}>Reference {digest}</p> : null}
      </main>

      <footer className={s.footer}>
        <span>
          © {new Date().getFullYear()} {NAME}
        </span>
        <span>{kind === '404' ? 'The cup is not here.' : 'I clean this now.'}</span>
      </footer>
    </div>
  )
}
