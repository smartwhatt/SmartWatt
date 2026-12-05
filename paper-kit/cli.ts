/**
 * The command line of the paper kit. Run it from the site directory:
 *
 *   npm run paper -- new <directory> --name <name>
 *   npm run paper -- build <directory>
 *   npm run paper -- check <bundle.zip>
 *   npm run paper -- publish <directory> [--slug <slug>] [--url http://localhost:3000]
 *
 * See docs/paper-bundles.md.
 */
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

import { config as loadEnv } from 'dotenv'

import { buildPaper, copyTemplate, SITE } from './build'
import { openBundle } from './verify'

function option(args: string[], name: string) {
  const index = args.indexOf(name)
  return index === -1 ? undefined : args[index + 1]
}

function positional(args: string[]) {
  return args.filter((arg, index) => !arg.startsWith('--') && !args[index - 1]?.startsWith('--'))
}

async function commandNew(args: string[]) {
  const [directory] = positional(args)
  const name = option(args, '--name') ?? (directory ? path.basename(path.resolve(directory)) : '')
  if (!directory || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(name)) {
    throw new Error('Use: new <directory> --name <name>. The name uses lower-case letters, digits, and hyphens.')
  }
  const target = await copyTemplate(directory, name)
  console.log(`Made ${target}`)
  console.log(`Next: edit src/index.tsx, then run: npm run paper -- build ${path.relative(process.cwd(), target)}`)
}

async function commandBuild(args: string[]) {
  const [directory] = positional(args)
  if (!directory) throw new Error('Use: build <directory>')
  const result = await buildPaper(directory)
  for (const line of result.report) console.log(line)
}

async function commandCheck(args: string[]) {
  const [file] = positional(args)
  if (!file) throw new Error('Use: check <bundle.zip>')
  const bundle = openBundle(await readFile(file))
  console.log(`ok  ${bundle.manifest.name}  ${bundle.files.size} files  ${(bundle.bytes / 1024).toFixed(1)} KB  sha256 ${bundle.sha256.slice(0, 16)}`)
}

/**
 * Build the project, then send the zip to the dev server. The dev route
 * stores the bundle in Payload and attaches it to the paper.
 */
async function commandPublish(args: string[]) {
  const [directory] = positional(args)
  if (!directory) throw new Error('Use: publish <directory> [--slug <slug>] [--url http://localhost:3000]')

  loadEnv({ path: path.join(SITE, '.env.local') })
  const token = process.env.DEV_SEED_TOKEN
  if (!token) throw new Error('DEV_SEED_TOKEN is not set in .env.local.')

  const result = await buildPaper(directory)
  for (const line of result.report) console.log(line)

  // The record of the project holds the slug of the paper. The name of the
  // bundle can be different.
  const recordFile = path.join(path.resolve(directory), 'record.json')
  let record: { slug?: unknown } = {}
  if (existsSync(recordFile)) {
    try {
      record = JSON.parse(await readFile(recordFile, 'utf8')) as { slug?: unknown }
    } catch {
      throw new Error(`${recordFile} is not valid JSON.`)
    }
  }

  const slug = option(args, '--slug') ?? (typeof record.slug === 'string' ? record.slug : result.name)
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) {
    throw new Error(`The slug "${slug}" must use lower-case letters, digits, and hyphens.`)
  }

  const form = new FormData()
  form.set('bundle', new Blob([await readFile(result.zip)], { type: 'application/zip' }), path.basename(result.zip))
  form.set('slug', slug)
  if (existsSync(recordFile)) form.set('record', await readFile(recordFile, 'utf8'))

  const url = option(args, '--url') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'
  const response = await fetch(new URL('/dev/paper-bundle', url), { method: 'POST', headers: { 'x-seed-token': token }, body: form })
  const text = await response.text()
  let body: Record<string, unknown>
  try {
    body = JSON.parse(text)
  } catch {
    throw new Error(`The dev server answered ${response.status} with no JSON. Is it running at ${url}?`)
  }
  if (!response.ok) throw new Error(`The dev server refused the bundle (${response.status}): ${body.error ?? text}`)
  for (const [key, value] of Object.entries(body)) if (key !== 'ok') console.log(`${key.padEnd(8)} ${value}`)
}

const commands: Record<string, (args: string[]) => Promise<void>> = {
  new: commandNew,
  build: commandBuild,
  check: commandCheck,
  publish: commandPublish,
}

const [name, ...rest] = process.argv.slice(2)
const command = commands[name]
if (!command) {
  console.error('Use: npm run paper -- <new | build | check | publish> …   See docs/paper-bundles.md.')
  process.exit(2)
}
command(rest).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
