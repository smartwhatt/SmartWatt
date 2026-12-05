import Link from 'next/link'

import QuietMotion from '@/components/designs/quiet/QuietMotion'
import type { Profile } from '@/lib/site-data'

import s from './site.module.css'

type Current = 'papers' | null

/**
 * The page frame for every page outside the home page: skip link, sticky
 * header, main, and footer. It reuses the motion script of the home page.
 */
export default function SiteShell({
  profile,
  current = null,
  children,
}: {
  profile: Profile
  current?: Current
  children: React.ReactNode
}) {
  const year = new Date().getFullYear()

  return (
    <div className={s.root} id="top">
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <QuietMotion />

      <header className={s.header}>
        <div className={s.headerInner}>
          <Link className={s.brand} href="/">
            {profile.name}
          </Link>
          <nav className={s.nav} aria-label="Site">
            <Link href="/#work">Work</Link>
            <Link className={s.navKeep} href="/papers" aria-current={current === 'papers' ? 'page' : undefined}>
              Papers
            </Link>
            <Link href="/#about">About</Link>
            <Link href="/#contact">Contact</Link>
          </nav>
          {profile.email ? (
            <a className={s.headerMail} href={`mailto:${profile.email}`}>
              Email
            </a>
          ) : null}
        </div>
      </header>

      <main id="main">{children}</main>

      <footer className={s.footer}>
        <span>
          © {year} {profile.name}
        </span>
        <span>
          {profile.location}
          {profile.timezone ? ` · ${profile.timezone}` : ''}
        </span>
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  )
}
