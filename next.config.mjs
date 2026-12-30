import { withPayload } from '@payloadcms/next/withPayload'

/**
 * The address of the Blob store. A paper bundle keeps its files there: the
 * stylesheet, the script of the interactive figures, the fonts, and the clips.
 */
const BLOB = process.env.STORAGE_VERCEL_BLOB_BASE_URL?.replace(/\/+$/, '') || 'https://*.public.blob.vercel-storage.com'

/**
 * A paper page shows HTML from a bundle. The upload hook refuses a script
 * element, an inline event handler, and a script address. This policy is the
 * second line of defence: a page of a paper can load code only from this site
 * and from its Blob store.
 *
 * `'unsafe-inline'` is necessary: Next.js puts the page data in an inline
 * script, and KaTeX writes inline styles.
 */
const PAPER_CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' ${BLOB}`,
  `style-src 'self' 'unsafe-inline' ${BLOB}`,
  // A notebook may show a figure from another host. An image cannot run code.
  `img-src 'self' data: blob: https: ${BLOB}`,
  `font-src 'self' data: ${BLOB}`,
  `media-src 'self' ${BLOB}`,
  `connect-src 'self' ${BLOB}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  experimental: {
    // app/global-not-found.tsx serves an address that matches no route.
    globalNotFound: true,
  },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
  async headers() {
    // The dev server needs its own inline scripts and its socket. Check a paper
    // page in a production build or a preview deployment.
    if (process.env.NODE_ENV !== 'production') return []
    return [
      { source: '/papers/:path*', headers: [{ key: 'Content-Security-Policy', value: PAPER_CSP }] },
      {
        // Paper assets are copied under their plain names, not a content hash.
        // Revalidate them so a changed clip or figure is not held by a browser
        // or CDN for hours after a deploy. They are small and change rarely.
        source: '/papers/:slug/assets/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
    ]
  },
}

export default withPayload(nextConfig)
