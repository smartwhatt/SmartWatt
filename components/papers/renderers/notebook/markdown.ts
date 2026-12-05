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

type Math = { tex: string; display: boolean; raw: string }

// Code comes first, so a dollar sign in code is not math.
const SEGMENT =
  /(```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]+`)|\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\$\w])\$(?!\s)([^$\n]+?)(?<![\s\\])\$(?![\d$])/g

const SLOT = /KATEXSLOT(\d+)END/g

// One HTML tag, or one slot in the text between tags.
const TAG_OR_SLOT = /<(\/?)([a-zA-Z][\w-]*)\b[^>]*>|KATEXSLOT(\d+)END/g

function token(index: number) {
  return `KATEXSLOT${index}END`
}

function escape(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** `throwOnError: false` makes KaTeX show invalid TeX in red. Any other error is a real fault. */
export function renderMath(tex: string, display: boolean) {
  return katex.renderToString(tex.trim(), { displayMode: display, throwOnError: false, strict: 'ignore' })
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
 *
 * Step 4 puts math only in text. A token that Markdown moved into an attribute
 * (a link address with dollar signs) or into a code block gets its source text
 * back, because KaTeX markup there breaks the link or the code.
 */
export function renderMarkdown(source: string, attachments: Record<string, string> = {}) {
  const math: Math[] = []

  let text = source.replace(SEGMENT, (match, code, block, bracket, paren, inline) => {
    if (code !== undefined) return match
    const tex = block ?? bracket ?? paren ?? inline
    math.push({ tex, display: block !== undefined || bracket !== undefined, raw: match })
    return token(math.length - 1)
  })

  // A notebook can hold an image inside the cell. Markdown names it "attachment:<name>".
  text = text.replace(/\(attachment:([^)\s]+)\)/g, (match, name: string) =>
    attachments[name] ? `(${attachments[name]})` : match,
  )

  const html = sanitize(marked.parse(text, { async: false }) as string)
  const sourceOf = (match: string, index: string) => escape(math[Number(index)]?.raw ?? match)

  // The sanitizer escapes ">" in attribute values, so "<…>" is always one whole tag.
  let codeDepth = 0
  return html.replace(TAG_OR_SLOT, (match, closing: string | undefined, tag: string | undefined, index: string) => {
    if (tag) {
      const name = tag.toLowerCase()
      if (name === 'code' || name === 'pre') codeDepth = Math.max(0, codeDepth + (closing ? -1 : 1))
      return match.replace(SLOT, sourceOf)
    }
    if (codeDepth > 0) return sourceOf(match, index)
    const item = math[Number(index)]
    return item ? renderMath(item.tex, item.display) : match
  })
}
