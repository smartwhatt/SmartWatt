/**
 * The public address of a static file in an in-repo paper.
 *
 * `npm run papers:assets` copies `papers/<key>/assets/` to
 * `public/papers/<key>/assets/`. A paper's local `asset()` helper should call
 * this with its own key.
 */
export function paperAsset(key: string, path: string) {
  return `/papers/${key}/assets/${path.replace(/^\/+/, '')}`
}
