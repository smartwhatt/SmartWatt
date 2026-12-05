/**
 * One rule to compare two titles. The home page uses it to match a work row to
 * a paper, and the seed route uses it to find a paper that already exists.
 */
export function normaliseTitle(title: string) {
  return title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
