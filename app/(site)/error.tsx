'use client'

import { useEffect } from 'react'

import StatusPage from '@/components/site/StatusPage'

/** For an error in a page of the site. The site layout stays in place. */
export default function SiteError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  const digest = error instanceof Error ? ((error as Error & { digest?: string }).digest ?? '') : ''

  return (
    <>
      <title>Server error — Smart Wattanapornmongkol</title>
      <StatusPage kind="500" digest={digest} onRetry={retry} />
    </>
  )
}
