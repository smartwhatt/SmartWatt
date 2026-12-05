import { bundledLanguages, codeToHtml, createCssVariablesTheme } from 'shiki'

// The colours come from CSS variables in notebook.module.css, so the code uses
// the palette of the site.
const theme = createCssVariablesTheme({ name: 'quiet', variablePrefix: '--code-', fontStyle: true })

const ALIASES: Record<string, string> = { ipython: 'python', ipython3: 'python', py: 'python', 'c++': 'cpp' }

function escape(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Code to highlighted HTML. An unknown language renders as plain text. */
export async function highlight(code: string, language: string) {
  const name = ALIASES[language.toLowerCase()] ?? language.toLowerCase()
  if (!(name in bundledLanguages)) return `<pre><code>${escape(code)}</code></pre>`
  try {
    return await codeToHtml(code, { lang: name, theme })
  } catch {
    return `<pre><code>${escape(code)}</code></pre>`
  }
}
