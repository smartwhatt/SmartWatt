import type { Metadata } from 'next'

import StatusPage from '@/components/site/StatusPage'

import { fontVariables } from './fonts'
import './(site)/globals.css'

export const metadata: Metadata = {
  title: 'Page not found — Smart Wattanapornmongkol',
  description: 'This address has no page.',
}

/**
 * For an address that matches no route. The app has two root layouts (the
 * site and the admin panel), so this file supplies its own document. It reads
 * nothing from the database.
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" className={fontVariables}>
      <body>
        <StatusPage kind="404" />
      </body>
    </html>
  )
}
