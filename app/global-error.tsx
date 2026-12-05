'use client'

import { useEffect } from 'react'

import StatusPage from '@/components/site/StatusPage'

import { fontVariables } from './fonts'
import './(site)/globals.css'

/**
 * For an error in a root layout. The site layout reads the CMS, so this page
 * shows when the database does not answer. It supplies its own document.
 */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  const digest = error instanceof Error ? ((error as Error & { digest?: string }).digest ?? '') : ''

  return (
    <html lang="en" className={fontVariables}>
      <body>
        <title>Server error — Smart Wattanapornmongkol</title>
        <StatusPage kind="500" digest={digest} onRetry={retry} />
      </body>
    </html>
  )
}
