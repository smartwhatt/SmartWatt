import 'katex/dist/katex.min.css'

import katex from 'katex'

import e from './essay.module.css'

/** One formula, set by KaTeX on the server. */
export default function Equation({ tex, label, block = true }: { tex: string; label?: string; block?: boolean }) {
  const html = katex.renderToString(tex, { displayMode: block, throwOnError: false, strict: 'ignore' })
  if (!block) return <span dangerouslySetInnerHTML={{ __html: html }} />
  return (
    <div className={e.equation}>
      <div dangerouslySetInnerHTML={{ __html: html }} />
      {label ? <span className={e.equationLabel}>{label}</span> : null}
    </div>
  )
}
