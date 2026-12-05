/**
 * Show the SQL that a Payload schema push will run, before it runs.
 *
 * Payload pushes the schema on the first request of a dev server and prints
 * no statements. This script prints them first. It reads the same database as
 * the dev server (DATABASE_URL in .env.local).
 *
 *   node scripts/preview-push.mjs           # print the statements, change nothing
 *   node scripts/preview-push.mjs --apply   # print, then run them
 *
 * `--apply` runs only statements that add things: new types, tables, columns,
 * constraints, and indexes. It stops when the push has a warning, a possible
 * data loss, or a statement that can change existing data.
 */
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

import dotenv from 'dotenv'
import { build } from 'esbuild'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
dotenv.config({ path: path.join(root, '.env.local') })

// The adapter must not push by itself while this script starts Payload.
process.env.PAYLOAD_PUSH = 'false'

const apply = process.argv.includes('--apply')
const bundled = path.join(root, '.tmp', 'payload.config.preview.mjs')

await mkdir(path.dirname(bundled), { recursive: true })
await build({
  entryPoints: [path.join(root, 'payload.config.ts')],
  outfile: bundled,
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  logLevel: 'error',
})

const { default: config } = await import(`${pathToFileURL(bundled).href}?v=${Date.now()}`)
const { getPayload } = await import('payload')

const payload = await getPayload({ config: await config })
const adapter = payload.db
const { pushSchema } = adapter.requireDrizzleKit()

const result = await pushSchema(
  adapter.schema,
  adapter.drizzle,
  adapter.schemaName ? [adapter.schemaName] : undefined,
  adapter.tablesFilter,
  undefined,
)

const statements = result.statementsToExecute ?? []
console.log(`\n${statements.length} statement(s):\n`)
for (const statement of statements) console.log(`${statement}\n`)
console.log(`warnings: ${result.warnings.length ? `\n${result.warnings.join('\n')}` : 'none'}`)
console.log(`possible data loss: ${result.hasDataLoss ? 'YES' : 'no'}`)

// Three groups. Additive statements make new things and leave existing rows alone.
// Drizzle also repeats `SET DEFAULT` for numeric columns on every push, even when
// the default is already the same. Anything else can change existing data.
const isAdditive = (statement) =>
  /^\s*CREATE (TYPE|TABLE|INDEX|UNIQUE INDEX)\b/i.test(statement) ||
  /^\s*ALTER TABLE \S+ ADD (COLUMN|CONSTRAINT)\b/i.test(statement)
const isDefaultRepeat = (statement) => /^\s*ALTER TABLE \S+ ALTER COLUMN \S+ SET DEFAULT\b/i.test(statement)

const additive = statements.filter(isAdditive)
const repeats = statements.filter((statement) => !isAdditive(statement) && isDefaultRepeat(statement))
const risky = statements.filter((statement) => !isAdditive(statement) && !isDefaultRepeat(statement))

console.log(`\nadditive: ${additive.length}, repeated defaults: ${repeats.length}, other: ${risky.length}`)
if (repeats.length) {
  console.log('\nRepeated defaults (this script does not run them):\n')
  for (const statement of repeats) console.log(`  ${statement}`)
}
if (risky.length) {
  console.log('\nStatements that can change existing data:\n')
  for (const statement of risky) console.log(`  ${statement}`)
}

if (apply) {
  if (result.warnings.length || result.hasDataLoss || risky.length) {
    console.error('\nStopped. The push has a warning or a statement that can change existing data. Nothing changed.')
    process.exit(1)
  }
  if (!additive.length) {
    console.log('\nNo additive statement to run.')
  } else {
    const { eq, sql } = await import('@payloadcms/db-postgres/drizzle')
    const migrations = adapter.tables.payload_migrations

    // One transaction holds the schema change and the bookkeeping. A fault in
    // either part leaves the database as it was, so a second run starts clean.
    await adapter.drizzle.transaction(async (tx) => {
      for (const statement of additive) await tx.execute(sql.raw(statement))

      // Same bookkeeping as Payload's own dev push: one row with batch -1.
      const marker = await tx.select({ id: migrations.id }).from(migrations).where(eq(migrations.batch, -1))
      if (marker.length) {
        await tx.update(migrations).set({ updatedAt: sql`CURRENT_TIMESTAMP` }).where(eq(migrations.batch, -1))
      } else {
        await tx.insert(migrations).values({ name: 'dev', batch: -1 })
      }
    })
    console.log(`\nApplied ${additive.length} additive statement(s) in one transaction.`)
  }
}

process.exit(0)
