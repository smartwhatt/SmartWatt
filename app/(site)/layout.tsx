import type { Metadata } from 'next'
import { fontVariables } from '@/app/fonts'
import { getSiteData } from '@/lib/site-data'
import './globals.css'

const BASE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.smartwatt.me'

export async function generateMetadata(): Promise<Metadata> {
  const { profile } = await getSiteData()
  const title = `${profile.name} — ${profile.role || 'Researcher, engineer & teacher'}`

  return {
    metadataBase: new URL(BASE_URL),
    title,
    description: profile.intro,
    alternates: { canonical: '/' },
    openGraph: {
      type: 'profile',
      url: BASE_URL,
      title,
      description: profile.intro,
      siteName: profile.name,
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description: profile.intro,
    },
  }
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getSiteData()

  const sameAs = profile.links.map((link) => link.url).filter(Boolean)

  const person = {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: profile.name,
    url: BASE_URL,
    image: `${BASE_URL}${profile.portraitUrl || '/img/profile.png'}`,
    jobTitle: profile.role,
    email: profile.email ? `mailto:${profile.email}` : undefined,
    address: profile.location ? { '@type': 'PostalAddress', addressLocality: profile.location } : undefined,
    affiliation: [
      { '@type': 'Organization', name: 'Chulalongkorn University' },
      { '@type': 'Organization', name: 'Artificial Intelligence Association of Thailand' },
      { '@type': 'Organization', name: 'CU NEX' },
    ],
    sameAs,
  }

  return (
    <html lang="en" className={fontVariables}>
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(person) }}
        />
      </head>
      <body>{children}</body>
    </html>
  )
}
