import { postgresAdapter } from '@payloadcms/db-postgres'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { vercelBlobStorage } from '@payloadcms/storage-vercel-blob'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildConfig } from 'payload'

import { Education } from './collections/Education'
import { Experience } from './collections/Experience'
import { PaperBundles } from './collections/PaperBundles'
import { PaperFiles } from './collections/PaperFiles'
import { Papers } from './collections/Papers'
import { Users } from './collections/Users'
import { Work } from './collections/Work'
import { Site } from './globals/Site'
import { guardPaperUploads } from './lib/papers/upload-policy'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      titleSuffix: ' — SmartWatt',
    },
  },
  collections: [Users, Work, Experience, Education, Papers, PaperFiles, PaperBundles],
  globals: [Site],
  editor: lexicalEditor(),
  plugins: [
    // Paper files (PDF, slides, notebooks) live on Vercel Blob. Without a token
    // the plugin stays off and uploads go to the local `paper-files` directory.
    vercelBlobStorage({
      token: process.env.BLOB_READ_WRITE_TOKEN,
      // Keep the same columns with and without a token, so a schema push never
      // proposes to drop them.
      alwaysInsertFields: true,
      // A replaced file gets a new URL. The Blob cache keeps a URL for one year.
      addRandomSuffix: true,
      // The browser sends the file directly to Blob. A Vercel function accepts
      // a request body of 4.5 MB at most, and a notebook can be larger.
      clientUploads: true,
      collections: {
        // The stored URL is the public Blob URL, so the site can read a notebook
        // at build time with a plain fetch.
        'paper-files': { disablePayloadAccessControl: true },
        // The zip of an interactive page. The upload hook unpacks it to its own folder.
        'paper-bundles': { disablePayloadAccessControl: true },
      },
    }),
    // This plugin wraps the upload route of the Blob plugin, so it comes second.
    guardPaperUploads,
  ],
  secret: process.env.PAYLOAD_SECRET || '',
  serverURL: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
  telemetry: false,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: process.env.DATABASE_URL || '',
      // Supabase's pooler presents a certificate chain that `pg` does not
      // ship a root for. Traffic is still TLS-encrypted.
      ssl: { rejectUnauthorized: false },
    },
    // Payload owns its own schema so the legacy public tables stay untouched.
    schemaName: 'payload',
    // `push` keeps local authoring fast. Production content is applied with
    // `pnpm db:migrate` so schema changes are deliberate and reversible.
    push: process.env.PAYLOAD_PUSH === 'true',
  }),
})
