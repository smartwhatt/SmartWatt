import { existsSync } from 'node:fs'
import { cp, mkdir, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { build as esbuild, type BuildOptions, type Loader, type Plugin } from 'esbuild'
import { zipSync, type Zippable } from 'fflate'

import {
  BUNDLE_FORMAT,
  BUNDLE_LIMITS,
  classTokenPattern,
  isBundlePath,
  parseManifest,
  type BundleManifest,
} from './contract'
import type { RenderedPaper } from './src/server'
import { checkHtml, sha256 } from './verify'

export const KIT = path.dirname(fileURLToPath(import.meta.url))
export const SITE = path.resolve(KIT, '..')

const ASSET_TYPES = ['woff2', 'png', 'jpg', 'jpeg', 'webp', 'avif', 'svg']
const ASSET_FILE = new RegExp(`\\.(${ASSET_TYPES.join('|')})$`)

/** The first of the candidate files that exists. */
function find(root: string, candidates: string[]) {
  return candidates.map((candidate) => path.join(root, candidate)).find((file) => existsSync(file)) ?? null
}

async function walk(directory: string, base = directory): Promise<string[]> {
  if (!existsSync(directory)) return []
  const found: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue
    const full = path.join(directory, entry.name)
    if (entry.isDirectory()) found.push(...(await walk(full, base)))
    else found.push(path.relative(base, full).split(path.sep).join('/'))
  }
  return found.sort()
}

function kb(bytes: number) {
  return `${(bytes / 1024).toFixed(1)} KB`
}

/** A font in an old format. Each browser that the site supports reads WOFF2. */
const legacyFonts: Plugin = {
  name: 'legacy-fonts',
  setup(build) {
    build.onResolve({ filter: /\.(woff|ttf|eot)$/ }, (args) => ({ path: args.path, external: true }))
  },
}

/**
 * A file import in code gives a path that is wrong in the browser, because
 * the address of the bundle is not known in the build. CSS can use `url()`.
 */
const assetsOnlyFromCss: Plugin = {
  name: 'assets-only-from-css',
  setup(build) {
    build.onResolve({ filter: ASSET_FILE }, (args) => {
      if (args.kind === 'url-token') return null
      return { errors: [{ text: `Do not import "${args.path}" in code. Put the file in assets/ and use asset('…').` }] }
    })
  },
}

/** In the browser build, a CSS Module is only its class names. The CSS is in page.css. */
function cssFromServerBuild(maps: Record<string, Record<string, string>>): Plugin {
  return {
    name: 'css-from-server-build',
    setup(build) {
      build.onLoad({ filter: /\.css$/ }, (args) => {
        if (!args.path.endsWith('.module.css')) return { contents: '', loader: 'js' }
        const map = maps[args.path]
        if (!map) return { errors: [{ text: `An island imports ${args.path}, but the page does not render that island.` }] }
        return { contents: `export default ${JSON.stringify(map)}`, loader: 'js' }
      })
    },
  }
}

const loader: Record<string, Loader> = {
  '.module.css': 'local-css',
  '.css': 'css',
  '.json': 'json',
  ...Object.fromEntries(ASSET_TYPES.map((type) => [`.${type}`, 'file' as Loader])),
}

function shared(root: string): BuildOptions {
  return {
    bundle: true,
    absWorkingDir: root,
    // A paper project has no node_modules. Its imports resolve from the site.
    nodePaths: [path.join(SITE, 'node_modules')],
    alias: { '@paper-kit/math': path.join(KIT, 'src/components/Equation.tsx'), '@paper-kit': path.join(KIT, 'src/index.ts') },
    tsconfigRaw: { compilerOptions: { jsx: 'react-jsx' } },
    define: { 'process.env.NODE_ENV': '"production"' },
    logLevel: 'silent',
    legalComments: 'none',
  }
}

export type BuildResult = { name: string; zip: string; directory: string; manifest: BundleManifest; report: string[] }

/**
 * Build one paper project into a bundle.
 *
 * 1. The server build renders the page to HTML and writes the CSS.
 * 2. The browser build writes the code of the islands.
 * 3. The checks stop a bundle that the site cannot show.
 * 4. The result is `dist/<name>.zip` and the same files in `dist/bundle/`.
 */
export async function buildPaper(directory: string): Promise<BuildResult> {
  // One real path for both builds. A symlinked directory would otherwise give
  // the CSS Modules a different key in the class map than in the code.
  const root = await realpath(path.resolve(directory))
  const entry = find(root, ['src/index.tsx', 'src/index.ts'])
  if (!entry) throw new Error(`No src/index.tsx in ${root}.`)
  const islandsFile = find(root, ['src/islands.ts', 'src/islands.tsx'])

  const dist = path.join(root, 'dist')
  const work = path.join(dist, '.build')
  const stage = path.join(dist, 'bundle')
  await rm(work, { recursive: true, force: true })
  await rm(stage, { recursive: true, force: true })
  await mkdir(stage, { recursive: true })

  const serverEntry = (modules: string[]) =>
    [
      `import page from ${JSON.stringify(entry)}`,
      `import { renderPaper } from ${JSON.stringify(path.join(KIT, 'src/server.tsx'))}`,
      islandsFile ? `import * as islandExports from ${JSON.stringify(islandsFile)}` : 'const islandExports = {}',
      ...modules.map((file, index) => `import css${index} from ${JSON.stringify(file)}`),
      `export const cssMaps = {${modules.map((file, index) => `${JSON.stringify(file)}: css${index}`).join(', ')}}`,
      'export const exported = Object.values(islandExports).map((value) => value?.island?.name).filter(Boolean)',
      'export const rendered = renderPaper(page)',
    ].join('\n')

  const serverOptions = (modules: string[]): BuildOptions => ({
    ...shared(root),
    stdin: { contents: serverEntry(modules), resolveDir: root, loader: 'tsx', sourcefile: 'paper-kit-server-entry.tsx' },
    platform: 'node',
    format: 'cjs',
    outdir: work,
    entryNames: 'server',
    assetNames: 'assets/[name]-[hash]',
    outExtension: { '.js': '.cjs' },
    loader,
    plugins: [legacyFonts, assetsOnlyFromCss],
    // Whitespace only. With short names, the two builds can give a class two names.
    minifyWhitespace: true,
    minifySyntax: true,
  })

  // The first pass finds the CSS Modules of the page. The second pass also
  // exports their class names, so the browser build can use the same names.
  const probe = await esbuild({ ...serverOptions([]), write: false, metafile: true })
  const modules = Object.keys(probe.metafile.inputs)
    .filter((input) => input.endsWith('.module.css'))
    .map((input) => path.resolve(root, input))
    .sort()
  await esbuild({ ...serverOptions(modules), write: true })

  const server = createRequire(import.meta.url)(path.join(work, 'server.cjs')) as {
    rendered: RenderedPaper
    cssMaps: Record<string, Record<string, string>>
    exported: string[]
  }
  const { rendered, cssMaps, exported } = server

  // ── islands ────────────────────────────────────────────────────────
  const used = [...new Set(rendered.islands)]
  const missing = used.filter((name) => !exported.includes(name))
  if (missing.length) {
    throw new Error(`Export these islands from src/islands.ts, or the browser cannot start them: ${missing.join(', ')}`)
  }
  const duplicate = exported.find((name, index) => exported.indexOf(name) !== index)
  if (duplicate) throw new Error(`Two islands have the name "${duplicate}". Each island needs its own name.`)

  const files = new Map<string, Uint8Array>()

  if (used.length && islandsFile) {
    const client = await esbuild({
      ...shared(root),
      stdin: {
        contents: [
          `import * as islands from ${JSON.stringify(islandsFile)}`,
          `import { createMount } from ${JSON.stringify(path.join(KIT, 'src/client.tsx'))}`,
          'export const mount = createMount(islands)',
        ].join('\n'),
        resolveDir: root,
        loader: 'tsx',
        sourcefile: 'paper-kit-client-entry.tsx',
      },
      platform: 'browser',
      format: 'esm',
      target: ['es2022'],
      minify: true,
      write: false,
      outfile: 'page.js',
      loader: { '.json': 'json' },
      plugins: [cssFromServerBuild(cssMaps), assetsOnlyFromCss],
    })
    const script = client.outputFiles[0].contents
    if (classTokenPattern().test(Buffer.from(script).toString('utf8'))) {
      throw new Error('An island uses a class of the site (`site.…` or `paper.…`). Only server code can use those classes.')
    }
    files.set('page.js', script)
  }

  // ── CSS ────────────────────────────────────────────────────────────
  const cssFile = path.join(work, 'server.css')
  if (existsSync(cssFile)) {
    const css = (await readFile(cssFile, 'utf8')).replace(/,\s*url\((["']?)[^)"']+\.(?:woff|ttf|eot)\1\)\s*format\((["'])[a-z-]+\2\)/g, '')
    const legacy = css.match(/url\([^)]*\.(?:woff|ttf|eot)["']?\)/)
    if (legacy) throw new Error(`The CSS has a font in an old format: ${legacy[0]}. Use a .woff2 file.`)
    files.set('page.css', Buffer.from(css))
  }

  // ── assets ─────────────────────────────────────────────────────────
  // Files that the CSS refers to. The build adds a hash to each name.
  for (const name of await walk(path.join(work, 'assets'))) {
    files.set(`assets/${name}`, await readFile(path.join(work, 'assets', name)))
  }
  // Files of the project. The names stay.
  for (const name of await walk(path.join(root, 'assets'))) {
    if (files.has(`assets/${name}`)) throw new Error(`Two assets have the name assets/${name}.`)
    files.set(`assets/${name}`, await readFile(path.join(root, 'assets', name)))
  }

  // ── HTML ───────────────────────────────────────────────────────────
  const parts: [keyof RenderedPaper['parts'], string][] = [
    ['body', 'body.html'],
    ['header', 'header.html'],
    ['credits', 'credits.html'],
  ]
  const entries: BundleManifest['entries'] = { body: 'body.html' }
  for (const [part, file] of parts) {
    const html = rendered.parts[part]
    if (html === undefined) continue
    checkHtml(part, html, (file) => files.has(file))
    files.set(file, Buffer.from(html))
    entries[part] = file
  }
  if (files.has('page.css')) entries.css = 'page.css'
  if (files.has('page.js')) entries.js = 'page.js'

  // ── manifest and limits ────────────────────────────────────────────
  let total = 0
  const listed: BundleManifest['files'] = {}
  for (const [name, data] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    if (!isBundlePath(name)) throw new Error(`A bundle cannot hold this file: ${name}. Use a plain name and a known file type.`)
    if (data.byteLength > BUNDLE_LIMITS.fileBytes) throw new Error(`${name} is larger than ${BUNDLE_LIMITS.fileBytes / 1024 / 1024} MB.`)
    total += data.byteLength
    listed[name] = { sha256: sha256(data), bytes: data.byteLength }
  }
  if (files.size > BUNDLE_LIMITS.files) throw new Error(`The bundle has ${files.size} files. The limit is ${BUNDLE_LIMITS.files}.`)
  if (total > BUNDLE_LIMITS.totalBytes) throw new Error(`The bundle is larger than ${BUNDLE_LIMITS.totalBytes / 1024 / 1024} MB.`)

  const manifest = parseManifest({ format: BUNDLE_FORMAT, name: rendered.name, contents: rendered.contents, entries, files: listed })
  for (const item of manifest.contents) {
    if (!rendered.parts.body.includes(`id="${item.id}"`)) {
      throw new Error(`"contents" has the id "${item.id}", but the body has no element with that id.`)
    }
  }
  const manifestData = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`)

  // ── write ──────────────────────────────────────────────────────────
  // The same input gives the same zip, so the site can tell that a bundle is not new.
  const tree: Zippable = { 'manifest.json': manifestData }
  for (const name of Object.keys(listed)) tree[name] = files.get(name)!
  const zipData = zipSync(tree, { level: 9, mtime: new Date(2000, 0, 1) })
  if (zipData.byteLength > BUNDLE_LIMITS.zipBytes) throw new Error(`The zip is larger than ${BUNDLE_LIMITS.zipBytes / 1024 / 1024} MB.`)

  for (const [name, data] of [['manifest.json', manifestData] as const, ...files]) {
    await mkdir(path.dirname(path.join(stage, name)), { recursive: true })
    await writeFile(path.join(stage, name), data)
  }
  const zip = path.join(dist, `${manifest.name}.zip`)
  await writeFile(zip, zipData)
  await rm(work, { recursive: true, force: true })

  const size = (name: string) => (files.has(name) ? kb(files.get(name)!.byteLength) : 'none')
  return {
    name: manifest.name,
    zip,
    directory: stage,
    manifest,
    report: [
      `bundle   ${manifest.name} (format ${BUNDLE_FORMAT})`,
      `body     ${size('body.html')}   header ${size('header.html')}   credits ${size('credits.html')}`,
      `css      ${size('page.css')}`,
      `js       ${size('page.js')}   islands: ${used.join(', ') || 'none'}`,
      `assets   ${[...files.keys()].filter((name) => name.startsWith('assets/')).length} files`,
      `zip      ${path.relative(process.cwd(), zip)}   ${kb(zipData.byteLength)}   sha256 ${sha256(zipData).slice(0, 16)}`,
    ],
  }
}

export async function copyTemplate(target: string, name: string) {
  const directory = path.resolve(target)
  if (existsSync(directory) && (await readdir(directory)).length) throw new Error(`${directory} is not empty.`)
  await cp(path.join(KIT, 'template'), directory, { recursive: true })

  const kit = path.relative(directory, KIT).split(path.sep).join('/')
  const site = path.relative(directory, SITE).split(path.sep).join('/')
  for (const file of ['tsconfig.json', 'src/index.tsx', 'README.md', 'record.json']) {
    const full = path.join(directory, file)
    const text = await readFile(full, 'utf8')
    await writeFile(full, text.replaceAll('__KIT__', kit).replaceAll('__SITE__', site).replaceAll('__NAME__', name))
  }
  return directory
}
