import { Source_Code_Pro } from 'next/font/google'

// Code and BibTeX on paper pages. It is the mono companion of Source Serif 4.
const sourceCode = Source_Code_Pro({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-source-code',
  display: 'swap',
})

export default function PapersLayout({ children }: { children: React.ReactNode }) {
  return <div className={sourceCode.variable}>{children}</div>
}
