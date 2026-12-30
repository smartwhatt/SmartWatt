/**
 * Copy the static files of each in-repo paper to public/papers/<name>/assets/.
 *
 * Next serves files in `public/` at the site root. The paper code refers to
 * them with `/papers/<name>/assets/…`. `npm run dev` and `npm run build` run
 * this copy first, so `public/papers/` is generated and ignored by git.
 */
import { cp, mkdir, readdir, rm } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const papers = path.join(root, 'papers')
const publicRoot = path.join(root, 'public', 'papers')

await rm(publicRoot, { recursive: true, force: true })

let copied = 0
for (const entry of await readdir(papers, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  const source = path.join(papers, entry.name, 'assets')
  try {
    await readdir(source)
  } catch {
    continue
  }
  const target = path.join(publicRoot, entry.name, 'assets')
  await mkdir(path.dirname(target), { recursive: true })
  await cp(source, target, { recursive: true })
  copied += 1
}

console.log(`papers:assets copied ${copied} paper asset folder${copied === 1 ? '' : 's'} to public/papers/`)
