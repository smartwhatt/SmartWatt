import 'katex/dist/katex.min.css'

import katex from 'katex'

/**
 * The HTML of one formula. KaTeX runs in the build, so the browser gets no
 * KaTeX code. Use this in server code, not in an island.
 */
export function tex(source: string, { block = false }: { block?: boolean } = {}) {
  return katex.renderToString(source, { displayMode: block, throwOnError: false, strict: 'ignore' })
}

/** One formula in a line of text. */
export function InlineMath({ tex: source }: { tex: string }) {
  return <span dangerouslySetInnerHTML={{ __html: tex(source) }} />
}
