import { Instrument_Sans, Source_Serif_4 } from 'next/font/google'

/**
 * The two site fonts. The site layout and the stand-alone 404 and error pages
 * share this file, so each font loads one time.
 */
export const sourceSerif = Source_Serif_4({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  style: ['normal', 'italic'],
  variable: '--font-source-serif',
  display: 'swap',
})

export const instrumentSans = Instrument_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-instrument',
  display: 'swap',
})

export const fontVariables = `${sourceSerif.variable} ${instrumentSans.variable}`
