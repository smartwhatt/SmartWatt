# SmartWatt

Personal site of Smart Wattanapornmongkol. Next.js 16, Payload CMS 3, and Postgres.

The site uses the **Quiet** direction: warm paper, a serif voice, generous space, and one
muted moss accent. Content lives in Payload and is editable at `/admin`.

## Stack

- Next.js 16.4 (App Router, Turbopack)
- Payload CMS 3.92 (admin, REST, GraphQL)
- Postgres 17 (Supabase in this project, schema `payload`)
- React 19.3
- CSS Modules, no UI framework

## Requirements

- Node.js 22.23.4 or newer. Node 24 LTS is a safe choice. Payload warns on older 22.x
  releases.
- Postgres 15+.

## Setup

1. Install dependencies.

   ```bash
   npm install
   ```

2. Copy the environment file.

   ```bash
   cp .env.local.example .env.local
   ```

3. Fill these values in `.env.local`:

   - `DATABASE_URL`: Postgres connection string. For Supabase, use a pooler URL
     (`…pooler.supabase.com`). The direct host (`db.<ref>.supabase.co`) needs IPv6. The
     session pooler (port 5432) allows 15 connections, and a dev server can pass that limit
     after a reload. The transaction pooler (port 6543) does not have that problem.
   - `PAYLOAD_SECRET`: run `openssl rand -hex 32`.
   - `PAYLOAD_PUSH=true` for local schema changes.
   - `NEXT_PUBLIC_SITE_URL=http://localhost:3000`.
   - `DEV_SEED_TOKEN`: any random string. It protects the local content sync route.
   - `BLOB_READ_WRITE_TOKEN`: the token of the Vercel Blob store for paper files. With no
     token, Payload stores uploads on disk in `./paper-files`.

4. Start the app.

   ```bash
   npm run dev
   ```

5. Open <http://localhost:3000>. Open <http://localhost:3000/admin> and sign in.

   This project already has one admin: `smartwattana@gmail.com`. Its password is stored as
   `PAYLOAD_ADMIN_PASSWORD` in `.env.local`. Change the password after the first sign-in.
   For a fresh database, Payload shows a "create first user" form instead.

## Content model

Payload uses the `payload` Postgres schema. It does not touch the old `public` tables.

- Global **Site**: identity, hero copy, about, contact, CV links, SEO.
- Collection **Work**: papers, systems, research, projects.
- Collection **Experience**: appointments, research, teaching.
- Collection **Education**: schools and honours.
- Collection **Papers**: one record for each paper. See [Papers](#papers).
- Collection **Paper files**: uploads for papers (PDF, slides, notebooks, figures, audio).
- Collection **Users**: admin login.

`sourceId` on Work, Experience, and Education makes content sync idempotent. Do not edit it
by hand.

## Papers

`/papers` lists every published paper. `/papers/<slug>` is the page of one paper. Each page
has the header, the abstract, the files, and a BibTeX entry. The page also gives Google
Scholar its `citation_*` tags and a share image.

### Add a paper

1. Open `/admin` and select **Papers**, then **Create new**.
2. Fill the **Paper** tab and the **Authors** tab. Put one affiliation on each line.
3. On **Files and links**, upload the PDF. Add slides or other files as links.
4. On **Body**, keep **Body type** as `None` for a plain paper.
5. Set **Status** to `Published` and save.

The page shows within one minute. No deploy is necessary. A draft gives a 404 page.

### Body types

| Body type     | What you supply                              | Code change   |
| ------------- | -------------------------------------------- | ------------- |
| `None`        | Nothing. The abstract is the body.           | No            |
| `Article`     | Rich text in the CMS.                        | No            |
| `Notebook`    | A Jupyter notebook (`.ipynb`, nbformat 4).   | No            |
| `Interactive` | The key of a page that lives in this repo.   | Yes, one time |

A notebook renders on the server: Markdown, math (KaTeX), code (Shiki), images, tables,
text, and tracebacks. The page runs no code from the notebook. Cell tags `remove-cell`,
`remove-input`, and `remove-output` hide parts of a cell. The size limit is 8 MB.

The CMS checks each file two times. It checks the file extension before the browser gets an
upload token, and it checks the bytes of the file before it saves the record. A file that is
not a valid notebook, or a notebook above 8 MB, does not upload. A published notebook paper
must have a notebook file.

Only a signed-in editor can read a draft through the Payload API. A fault in the database
does not show as an empty list or a 404 page: the paper routes fail, and Next.js keeps the
last good page.

### Add an interactive page

1. Make a folder in `components/papers/interactive/<key>/` with an `index.ts` that exports
   an `InteractivePaper` (see `registry.ts`).
2. Add the key to `components/papers/interactive/keys.ts`.
3. Add one line to `components/papers/interactive/registry.ts`.
4. In the CMS, set **Body type** to `Interactive` and type the key.

A paper page loads the code of its own interactive page only.

### The Audio Grounding page

The key is `audio-grounding`. Its data files are in `content/papers/audio-grounding/`.
Two scripts make them from the paper repository. Run them only when the data changes.

```bash
RANGSITRA_REPO=/path/to/rangsitra-whisper npx tsx scripts/papers/audio-grounding/build-data.ts
```

```bash
RANGSITRA_SRC=/path/to/rangsitra-whisper/src uv run --python 3.12 scripts/papers/audio-grounding/score_clips.py score
```

```bash
RANGSITRA_SRC=/path/to/rangsitra-whisper/src uv run --python 3.12 scripts/papers/audio-grounding/score_clips.py export
```

`score` downloads FLEURS (about 830 MB) and scores the candidates. `export` reads
`picks.json` and writes the audio, the log-Mel images, and `clips.json`.

`score` records the scorer commit and the dataset revision with the scores. `export` stops
when those inputs changed. `export` writes to a staging directory first, so the current
assets stay until the full export succeeds. A cache from before this record needs
`--allow-old-cache`.

### Seed route

`POST /dev/seed-papers` creates the Audio Grounding record and copies each publication row
of "Selected work" to a draft paper. It uses the header `x-seed-token` and works only in
development.

- The route reads files only from the seed directory: `.tmp/seed-files`, or the directory in
  `DEV_SEED_FILE_DIR`. Copy the PDF files there first.
- The JSON body names files in that directory: `{"pdf": "paper.pdf", "slides": "slides.pdf"}`.
  Each file must be a real PDF.
- A request with an error changes nothing. The route answers with status 400.
- On an existing record, the route adds only the files that the record does not have.
- With `"update": true`, it also writes the text fields of the seed file again. It does not
  change the status, the slug, the order, or the "featured" switch.

### Home page

A publication row in "Selected work" links to the paper page when the titles match, or when
**CV source ID** on the paper equals the `sourceId` of the row. A featured paper with no row
joins the top of the list. The CV sync does not change papers.

## Sync from cv-resume

`scripts/sync-cv.ts` reads `locales/en.typ` and `data/common.typ` from
[smartwhatt/cv-resume](https://github.com/smartwhatt/cv-resume), parses the Typst data, and
posts it to the dev-only `/dev/seed` route. That route writes through the Payload local API.

1. Start the dev server: `npm run dev`.
2. Run the sync: `npm run cv:sync`.

Options:

```bash
npm run cv:sync -- --dry                 # print the parsed payload only
npm run cv:sync -- --local ../cv-resume  # read a local clone
npm run cv:sync -- --url http://localhost:3001
```

The route returns 404 in production.

## Design

The homepage is `components/designs/quiet/Quiet.tsx`. Indexing is enabled. The admin and
`/dev/seed` routes stay excluded in `public/robots.txt`.

### 404 and error pages

One component, `components/site/StatusPage.tsx`, draws both pages. It reads no CMS data, so it
also works when the database does not answer.

| File | When it shows |
|---|---|
| `app/(site)/not-found.tsx` | A page calls `notFound()`, for example a paper slug that does not exist. |
| `app/global-not-found.tsx` | No route matches the address. This file needs `experimental.globalNotFound` in `next.config.mjs`, because the app has two root layouts. |
| `app/(site)/error.tsx` | A page throws an error on the server or in the browser. |
| `app/global-error.tsx` | The root layout throws an error. |

To see the error page in development, add a page that throws an error. Delete that page
before you commit.

## Motion

The page stays calm. The movement is small and respects `prefers-reduced-motion`:

- The hero enters in a short stagger: headline lines, intro, now, links, portrait.
- A section's hairline draws left to right, and its content fades up, on first view.
- Experience details open and close with a 220ms height transition.
- A thin tea ring expands from the pointer on press.
- The cup under the portrait has two loops of steam.
- A work title draws a moss underline on hover. The hero arrows shift 2px. The portrait
  scales 1.5% on hover.
- Hover movement only runs on fine pointers. Reduced motion removes movement.

Clients: [QuietMotion.tsx](components/designs/quiet/QuietMotion.tsx) and
[quiet.module.css](components/designs/quiet/quiet.module.css).

## Copy

`docs/site-copy.md` holds the visible site copy. It passes the ASD-STE100 flavored
lint at 0.36 flags per 100 words (3 nominalizations, no long sentences, no passive
voice, no semicolons). The copy layer lives in `scripts/cv-map.ts`, so a CV sync
keeps it.

## Scripts

| Command                 | Action                                                    |
| ----------------------- | --------------------------------------------------------- |
| `npm run dev`           | Start the app and Payload admin                           |
| `npm run build`         | Production build                                          |
| `npm start`             | Serve the production build                                |
| `npm run lint`          | ESLint                                                    |
| `npm run generate:types`| Regenerate `payload-types.ts` from the Payload config     |
| `npm run cv:sync`       | Sync content from the cv-resume repository                |
| `node scripts/preview-push.mjs` | Print the schema changes that a push would make   |

## Database changes

In development, `PAYLOAD_PUSH=true` lets Payload create and change tables.

Payload's CLI (`payload migrate`, `payload generate:types`) currently fails under this
project's Node/tsx/undici combination. `npm run generate:types` works around it with esbuild.
For schema changes, run the dev server with `PAYLOAD_PUSH=true` against the target database,
then deploy. For a controlled migration workflow, run the Payload CLI from a Node 24
environment.

To see a schema change before it reaches the database, run `node scripts/preview-push.mjs`.
It prints each statement and changes nothing. With `--apply`, it runs only the statements
that add a type, a table, a column, a constraint, or an index. It stops when a statement
can remove data.

Production must set `PAYLOAD_PUSH=false`. The tables already exist.

## Deploy to Vercel

Set these environment variables in the Vercel project:

- `DATABASE_URL`
- `PAYLOAD_SECRET`
- `NEXT_PUBLIC_SITE_URL=https://smartwatt.me`
- `PAYLOAD_PUSH=false`
- `BLOB_READ_WRITE_TOKEN` (the Blob store `smartwatt-paper-files` sets it)

Pages use `revalidate = 60`, so an editor save appears within one minute. The seed route is
disabled in production.

## Known limits

- Only papers have file uploads. The portrait is `public/img/profile.png`; work items can
  use URL fields.
- The admin import map is generated by `next dev`. Custom admin components would need a
  manual `importMap.js` update until the CLI issue is resolved.
- Preview routes are excluded from search engines.
