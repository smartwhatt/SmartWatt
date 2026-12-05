import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { getPayload } from 'payload'

import config from '@payload-config'
import PaperView from '@/components/papers/PaperView'
import SiteShell from '@/components/site/SiteShell'
import { getPaperAnyStatus } from '@/lib/papers'
import { getSiteData } from '@/lib/site-data'

export const dynamic = 'force-dynamic'

/**
 * A paper page of any status, for local work on a bundle. It is not available
 * in a production build.
 *
 * A draft paper has no public page. Use this route to look at it before you
 * set it to published:
 *
 *   http://localhost:3000/dev/paper-preview/<slug>
 */
export default async function PaperPreview(props: PageProps<'/dev/paper-preview/[slug]'>) {
  if (process.env.NODE_ENV === 'production') notFound()

  // A draft is not public. Only a signed-in editor can look at one.
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  if (!user) notFound()

  const { slug } = await props.params
  const [paper, { profile }] = await Promise.all([getPaperAnyStatus(slug), getSiteData()])
  if (!paper) notFound()

  return (
    <SiteShell profile={profile} current="papers">
      <PaperView paper={paper} />
    </SiteShell>
  )
}
