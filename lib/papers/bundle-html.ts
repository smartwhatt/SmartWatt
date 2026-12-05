import type { CSSProperties } from 'react'

/**
 * The root element of one HTML part, ready for React.
 *
 * The page renders the root element itself and puts the inner HTML in it.
 * A wrapper element would change the CSS selectors that use `>` or `+`.
 */
export type RootElement = { tag: string; props: Record<string, unknown>; inner: string }

const TAGS = new Set(['div', 'section', 'figure', 'aside', 'article', 'p', 'span', 'header', 'footer', 'nav', 'ul', 'ol', 'dl', 'table'])

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

function decode(value: string) {
  return value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const point = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return Number.isFinite(point) ? String.fromCodePoint(point) : match
    }
    return ENTITIES[code.toLowerCase()] ?? match
  })
}

/** `-webkit-mask-image` → `WebkitMaskImage`. A custom property keeps its name. */
function styleKey(name: string) {
  if (name.startsWith('--')) return name
  return name.replace(/^-ms-/, 'ms-').replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
}

function parseStyle(value: string): CSSProperties {
  const style: Record<string, string> = {}
  // A value can hold a URL with a semicolon in quotes or brackets.
  for (const declaration of value.match(/(?:[^;("']|\([^)]*\)|"[^"]*"|'[^']*')+/g) ?? []) {
    const colon = declaration.indexOf(':')
    if (colon === -1) continue
    const name = declaration.slice(0, colon).trim()
    const rule = declaration.slice(colon + 1).trim()
    if (name && rule) style[styleKey(name.toLowerCase().startsWith('--') ? name : name.toLowerCase())] = rule
  }
  return style as CSSProperties
}

const RENAMED: Record<string, string> = { class: 'className', for: 'htmlFor', tabindex: 'tabIndex', colspan: 'colSpan', rowspan: 'rowSpan' }

/** Split an HTML part into its root element and its inner HTML. */
export function splitRoot(html: string): RootElement {
  const match = html.match(/^<([a-z][a-z0-9]*)((?:\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*(?:="[^"]*")?)*)\s*>([\s\S]*)<\/\1>$/)
  if (!match || !TAGS.has(match[1])) throw new Error('A bundle part must have one root element.')
  const [, tag, attributes, inner] = match

  const props: Record<string, unknown> = {}
  for (const [, name, value = ''] of attributes.matchAll(/\s+([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:="([^"]*)")?/g)) {
    const lower = name.toLowerCase()
    if (lower.startsWith('on')) continue
    const text = decode(value)
    if (lower === 'style') props.style = parseStyle(text)
    else props[RENAMED[lower] ?? (lower.startsWith('data-') || lower.startsWith('aria-') ? lower : name)] = text
  }
  return { tag, props, inner }
}
