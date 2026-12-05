import Quiet from '@/components/designs/quiet/Quiet'
import { getPapers, mergePapersIntoWork } from '@/lib/papers'
import { getSiteData } from '@/lib/site-data'

export const revalidate = 60

export default async function HomePage() {
  const [data, papers] = await Promise.all([getSiteData(), getPapers()])
  // A publication row that has a paper page links to that page.
  return <Quiet data={{ ...data, work: mergePapersIntoWork(data.work, papers) }} />
}
