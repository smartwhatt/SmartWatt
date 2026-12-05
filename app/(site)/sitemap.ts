import type { MetadataRoute } from 'next'

import { getPapers } from '@/lib/papers'

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.smartwatt.me'

// A paper added in the CMS reaches the sitemap within one hour.
export const revalidate = 3600

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const papers = await getPapers()

  return [
    {
      url: BASE_URL,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 1,
    },
    {
      url: `${BASE_URL}/papers`,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 0.8,
    },
    ...papers.map((paper) => ({
      url: `${BASE_URL}/papers/${paper.slug}`,
      lastModified: paper.updatedAt ? new Date(paper.updatedAt) : new Date(),
      changeFrequency: 'yearly' as const,
      priority: paper.bodyType === 'none' ? 0.6 : 0.8,
    })),
  ]
}
