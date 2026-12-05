/**
 * Fonts for Open Graph images. The legacy Google Fonts CSS endpoint returns
 * TTF URLs, which is the format that the image renderer needs.
 */
export async function loadTtfFont(family: string, weight: number, italic = false): Promise<ArrayBuffer> {
  const variant = italic ? `${weight}italic` : `${weight}`
  const css = await fetch(
    `https://fonts.googleapis.com/css?family=${encodeURIComponent(family)}:${variant}&subset=latin`,
    { headers: { 'User-Agent': 'Mozilla/4.0' } },
  ).then((response) => response.text())

  const url = css.match(/src:\s*url\(([^)]+\.ttf)\)/)?.[1]
  if (!url) throw new Error(`Could not extract TTF URL for ${family} ${variant}`)
  return fetch(url).then((response) => response.arrayBuffer())
}

export const OG_SIZE = { width: 1200, height: 630 }
