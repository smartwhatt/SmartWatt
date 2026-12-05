import type { Paper } from '@/lib/papers'

const STOP_WORDS = new Set(['a', 'an', 'the', 'when', 'does', 'do', 'is', 'are', 'on', 'of', 'for', 'in', 'to', 'and'])

function ascii(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[^\x20-\x7e]/g, '')
    .toLowerCase()
}

function citeKey(paper: Paper) {
  const first = paper.authors[0]?.name ?? 'paper'
  const family = ascii(first.trim().split(/\s+/).pop() ?? 'paper').replace(/[^a-z]/g, '')
  const word =
    ascii(paper.title)
      .split(/[^a-z0-9]+/)
      .find((part) => part && !STOP_WORDS.has(part)) ?? ''
  return `${family || 'paper'}${paper.year}${word}`
}

/**
 * A BibTeX entry for the paper. The CMS field `bibtex` wins when it has text,
 * for example the entry that the publisher gives.
 */
export function bibtexFor(paper: Paper) {
  if (paper.bibtex.trim()) return paper.bibtex.trim()

  const fields: [string, string][] = [
    ['title', `{${paper.title}}`],
    ['author', paper.authors.map((author) => author.name).join(' and ')],
  ]
  const venue = paper.venueFull || paper.venue
  if (venue) fields.push(['booktitle', venue])
  if (paper.year) fields.push(['year', paper.year])
  if (paper.doi) fields.push(['doi', paper.doi])
  if (paper.externalUrl) fields.push(['url', paper.externalUrl])

  const width = Math.max(...fields.map(([name]) => name.length))
  const body = fields.map(([name, value]) => `  ${name.padEnd(width)} = {${value}}`).join(',\n')
  return `@inproceedings{${citeKey(paper)},\n${body}\n}`
}
