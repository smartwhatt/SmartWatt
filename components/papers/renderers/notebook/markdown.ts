import katex from 'katex'
import { Marked } from 'marked'
import sanitizeHtml from 'sanitize-html'

const marked = new Marked({ gfm: true })

const SAFE_IMAGE = /^data:image\/(png|jpeg|gif|webp|svg\+xml);base64,[a-z0-9+/=\s]+$/i

/** One rule set for all HTML that comes from a notebook. */
export function sanitize(html: string) {
  return sanitizeHtml(html, {
    allowedTags: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'blockquote', 'pre', 'code', 'kbd', 'samp',
      'em', 'strong', 'b', 'i', 'u', 's', 'del', 'sub', 'sup', 'small', 'mark', 'abbr', 'cite', 'span', 'div',
      'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'a', 'img', 'figure', 'figcaption',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'caption', 'details', 'summary',
    ],
    allowedAttributes: {
      a: ['href', 'title', 'target', 'rel'],
      img: ['src', 'alt', 'title', 'width', 'height'],
      th: ['colspan', 'rowspan', 'scope'],
      td: ['colspan', 'rowspan'],
      ol: ['start'],
    },
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { img: ['http', 'https', 'data'] },
    allowProtocolRelative: false,
    transformTags: {
      a: (tagName, attribs) => {
        const external = /^https?:\/\//.test(attribs.href ?? '')
        return {
          tagName,
          attribs: external ? { ...attribs, target: '_blank', rel: 'noreferrer' } : attribs,
        }
      },
    },
    exclusiveFilter: (frame) =>
      frame.tag === 'img' && (frame.attribs.src ?? '').startsWith('data:') && !SAFE_IMAGE.test(frame.attribs.src),
  })
}

type Math = { tex: string; display: boolean }

// Code comes first, so a dollar sign in code is not math.
const SEGMENT =
  /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\$\w])\$(?!\s)([^$\n]+?)(?<![\s\\])\$(?![\d$])/g

function token(index: number) {
  return `KATEXSLOT${index}END`
}

export function renderMath(tex: string, display: boolean) {
  try {
    return katex.renderToString(tex.trim(), { displayMode: display, throwOnError: false, strict: 'ignore' })
  } catch {
    return `<code>${sanitizeHtml(tex, { allowedTags: [], allowedAttributes: {} })}</code>`
  }
}

/**
 * Markdown to safe HTML with math.
 *
 * 1. Take the math out and leave a plain token in its place.
 * 2. Run the Markdown parser.
 * 3. Sanitize the HTML.
 * 4. Put the KaTeX output in the place of each token.
 *
 * KaTeX output goes in after the sanitize step, because the sanitizer removes
 * the attributes that KaTeX needs.
 */
export function renderMarkdown(source: string, attachments: Record<string, string> = {}) {
  const math: Math[] = []

  let text = source.replace(SEGMENT, (match, code, block, bracket, paren, inline) => {
    if (code !== undefined) return match
    const tex = block ?? bracket ?? paren ?? inline
    math.push({ tex, display: block !== undefined || bracket !== undefined })
    return token(math.length - 1)
  })

  // A notebook can hold an image inside the cell. Markdown names it "attachment:<name>".
  text = text.replace(/\(attachment:([^)\s]+)\)/g, (match, name: string) =>
    attachments[name] ? `(${attachments[name]})` : match,
  )

  const html = sanitize(marked.parse(text, { async: false }) as string)

  return html.replace(/KATEXSLOT(\d+)END/g, (match, index: string) => {
    const item = math[Number(index)]
    return item ? renderMath(item.tex, item.display) : match
  })
}
