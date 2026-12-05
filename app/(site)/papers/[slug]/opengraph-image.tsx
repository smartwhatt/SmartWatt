import { ImageResponse } from 'next/og'

import { plainHeadline } from '@/lib/headline'
import { loadTtfFont, OG_SIZE } from '@/lib/og'
import { authorLine, getPaper, paperLabel } from '@/lib/papers'

export const size = OG_SIZE
export const contentType = 'image/png'
export const alt = 'Paper title, authors, and venue'

const INK = '#1c1c18'
const MUTED = '#6b6961'
const RULE = '#dedbd2'
const MOSS = '#5c6a55'

// Heights of the stems under the title. They are decoration, not data.
const STEMS = [18, 30, 22, 44, 26, 58, 34, 20, 48, 28, 66, 38, 24, 52, 30, 18, 42, 60, 26, 36, 22, 50, 32, 20]

export default async function PaperOgImage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [paper, serif, sans] = await Promise.all([
    getPaper(slug),
    loadTtfFont('Source Serif 4', 600),
    loadTtfFont('Instrument Sans', 400),
  ])

  const title = paper ? plainHeadline(paper.title).replace(/\n/g, ' ') : 'Paper'
  const fontSize = title.length > 90 ? 44 : title.length > 60 ? 52 : 60

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: '#f8f7f3',
          borderTop: `4px solid ${MOSS}`,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '52px 64px 36px',
          color: INK,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            paddingBottom: 14,
            borderBottom: `1px solid ${RULE}`,
            fontFamily: 'Instrument Sans',
            fontSize: 13,
            letterSpacing: '0.18em',
            textTransform: 'uppercase',
            color: MUTED,
          }}
        >
          <span>smartwatt.me / papers</span>
          <span style={{ color: MOSS }}>{paper ? paperLabel(paper) : ''}</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
          <span
            style={{
              fontFamily: 'Source Serif 4',
              fontSize,
              fontWeight: 600,
              lineHeight: 1.08,
              letterSpacing: '-0.022em',
            }}
          >
            {title}
          </span>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 9, height: 66 }}>
            {STEMS.map((height, index) => (
              <div
                key={index}
                style={{ width: 2, height, background: index % 5 === 3 ? MOSS : INK, opacity: index % 5 === 3 ? 1 : 0.55 }}
              />
            ))}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 40,
            paddingTop: 14,
            borderTop: `1px solid ${RULE}`,
            fontFamily: 'Instrument Sans',
            fontSize: 17,
            color: MUTED,
          }}
        >
          <span>{paper ? authorLine(paper, 4) : ''}</span>
          <span style={{ flexShrink: 0 }}>{paper?.venue || paper?.year || ''}</span>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: 'Source Serif 4', data: serif, weight: 600, style: 'normal' },
        { name: 'Instrument Sans', data: sans, weight: 400, style: 'normal' },
      ],
    },
  )
}
