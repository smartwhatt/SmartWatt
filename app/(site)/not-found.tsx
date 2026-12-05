import type { Metadata } from 'next'

import StatusPage from '@/components/site/StatusPage'

export const metadata: Metadata = { title: 'Page not found — Smart Wattanapornmongkol' }

/** For a page of the site that calls notFound(), for example a draft paper. */
export default function NotFound() {
  return <StatusPage kind="404" />
}
