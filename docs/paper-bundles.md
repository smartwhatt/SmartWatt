# Paper bundles (optional fallback)

Interactive paper pages now live in this repository under
[`papers/`](../papers/README.md) and are built by Next.js with the site. This
document describes the older uploaded-bundle path, which remains for a page
that cannot live in this repository.

A bundle is a small React project in its own folder that builds to one `.zip`
file. Payload stores that zip and unpacks it to the Vercel Blob store. The site
then puts the HTML of the bundle into the paper page and loads the stylesheet
and the script of the bundle.

The kit that makes a bundle is in [`paper-kit/`](../paper-kit): the build
command, the page API, shared components, and the starter template. The Audio
Grounding page does not use this path; it lives in
[`papers/audio-grounding/`](../papers/audio-grounding/README.md).

## Quick start

Run every command from this repository.

```bash
# 1. Make a project beside this repository.
npm run paper -- new ../smartwatt-paper-pages/my-paper --name my-paper

# 2. Edit the page, then build and check the zip.
npm run paper -- build ../smartwatt-paper-pages/my-paper

# 3. With the dev server running, store the bundle and attach it to the paper.
npm run paper -- publish ../smartwatt-paper-pages/my-paper
```

`publish` builds again, then sends the zip to `/dev/paper-bundle`. The route
needs `DEV_SEED_TOKEN` in `.env.local`, and it works only in development.

- An existing paper with the same slug gets the new bundle. Its text fields and
  its published state do not change.
- A missing paper becomes a **draft** made from the `record.json` of the
  project.
- A zip that the site already has is used again, not stored twice.
- If publishing fails, Payload rolls back the database changes. Blob writes
  are separate and can leave unused files behind.

Look at the page at `/papers/<slug>` when the paper is published, or at
`/dev/paper-preview/<slug>` when it is a draft. The preview route exists only
in development, and it asks for a signed-in editor: sign in at `/admin` first.

To go back to an older bundle, open the paper in `/admin`, clear the
**Interactive key** on the **Body** tab, select the older bundle, and save. A
non-empty key always selects the in-repo page.

## The project

```txt
my-paper/
  src/index.tsx        the page: definePaper({ name, contents, Body, Header, Credits })
  src/islands.ts       each interactive component, for the browser
  src/*.module.css     the styles of the page
  src/fonts.css        optional @font-face rules
  assets/              files that the page reads with asset('…')
  record.json          the paper record: title, authors, abstract, files
  dist/                build output (not committed)
```

Imports resolve from this repository, so the project needs no `node_modules`
and no install step.

### The page API

```tsx
import { asset, definePaper, island, paper, site, Prose, Section, Switch } from '@paper-kit'
import { InlineMath, tex } from '@paper-kit/math'
import s from './page.module.css'
```

- `definePaper({ name, contents, Body, Header?, Credits? })` — `name` is the
  bundle name (lower-case letters, digits, hyphens). `contents` lists the
  section links of the page header. Each `id` must be the `id` of a section in
  `Body`.
- `Section({ id, mark, title, children })` — one section in the style of the
  site: hairline, small mark, serif heading.
- `Prose` — running text in the measure and the type of the site.
- `site.prose`, `site.section`, `site.sectionRule`, `site.eyebrow`,
  `site.eyebrowAccent`, `paper.ack` — the classes of the site. Use them in
  server code only.
- `island('name', Component)` — mark the only part of the page that gets
  JavaScript. Props go to the browser as JSON, so pass only plain data. Export
  each island from `src/islands.ts`. An island gets a wrapper with
  `display: contents`; style it from the inside.
- `asset('clips/one.m4a')` — the address of a file in `assets/`. Call it in
  server code and pass the result to an island as a prop. In CSS, use a
  relative `url()`.
- `Switch` — the two-state control of the site.
- `ticks`, `niceDomain`, `percent`, `fixed`, `signed`, `vennDistance` — number
  and chart helpers.
- `tex(source)` and `InlineMath` — KaTeX in the build, so the browser gets no
  KaTeX code. Use them in server code, not in an island.

The page is rendered to static HTML in the build. A figure that needs no
interaction needs no island.

### Fonts

Put `.woff2` files in `assets/` and write the `@font-face` rules in
`src/fonts.css`, which the page imports. The build refuses `.woff`, `.ttf`, and
`.eot`. The site provides `--font-source-serif`, `--font-instrument`, and
`--font-source-code`; use `var(--font-source-serif)` and so on for its type.

## Rules of a bundle

The build checks these rules. The site checks them again on each upload.

- The bundle has `manifest.json`, one `body.html`, an optional `header.html`
  and `credits.html`, an optional `page.css` and `page.js`, and `assets/`.
- Each HTML part has **one root element**. The site renders that root element
  itself, with no wrapper, so a CSS selector with `>` keeps its meaning.
- An HTML part has no `<script>`, `<iframe>`, `<object>`, `<embed>`, `<base>`,
  `<meta>`, `<link>`, or `<form>`, no inline event handler, and no
  `javascript:` or `data:text/html` address.
- A class of the site is written `sw:site.prose`, never the real class name.
  The build refuses a token that is not in `SHARED_CLASSES` of
  [`paper-kit/contract.ts`](../paper-kit/contract.ts).
- A path in the zip is plain: letters, digits, `.`, `_`, `-`, and `/`. No `..`.
- The root element is one of `article`, `aside`, `div`, `dl`, `figure`, `footer`,
  `header`, `main`, `nav`, `ol`, `p`, `section`, `span`, `table`, or `ul`.
  The build removes the image preload links that React adds, so an `<img>` does
  not break the one-root rule.
- File types: `html`, `css`, `js`, `json`, `csv`, `png`, `jpg`, `jpeg`, `webp`,
  `avif`, `svg`, `m4a`, `mp3`, `woff2`.

Limits (from `BUNDLE_LIMITS` in `paper-kit/contract.ts`):

| Limit                    | Value |
| ------------------------ | ----- |
| Zip                      | 40 MB |
| All files after unpack   | 80 MB |
| One file                 | 20 MB |
| One HTML part            | 3 MB  |
| Files                    | 500   |

The build is deterministic: the same input gives the same zip, so the hash of
a bundle does not change without a change to the project.

## CSS

The site loads its own CSS before `page.css`. The order of two CSS Modules
inside each side is not part of the contract. Do not set the same property on
the same element from both sides. An element that has a class of the site and a
class of the paper is such an element.

This bit the Audio Grounding page: `.back` and `.affiliations` of
`components/papers/paper.module.css` set a property that `.links` and `.details`
of the site also set, and the page moved by a few pixels when the order of the
CSS chunks changed. The rules now have one owner each.

## Security

A bundle is **code**. Its script runs in the origin of this site, which is also
the origin of `/admin` and of the Payload API. A script in an uploaded bundle
can therefore act as a signed-in editor: it can call the API with the session
cookie of the reader. Upload only a bundle that you built, or that you read.

The checks below reduce the risk. They do not remove it.

- The upload hook refuses a script element, an inline event handler, a script
  address, and any external element in the HTML. The script of a bundle is
  `page.js` from the bundle itself.
- A production Content-Security-Policy header on `/papers` allows code, styles,
  fonts, images, and media only from this site, the Blob store, and, for
  images, any HTTPS host.
- Only an editor can list the bundles. A bundle URL from the Blob store is
  **unlisted, not confidential**. The ZIP and every unpacked file are public
  objects: anyone who has the URL can read them, including a draft's files, and
  they stay public after a paper returns to draft. The folder name holds the
  hash of the zip, so nobody can guess the URL without the zip. Do not put
  confidential material in a bundle.
- Set `BUNDLE_EDITOR_IDS` to the Payload user IDs you trust to deploy code. Only
  those accounts can write bundles or manage other accounts in `/admin`. An
  empty list grants neither permission. Give `DEV_SEED_TOKEN` only to people
  you trust to publish bundles from the development server.

A full separation needs a second origin: serve `/papers` on its own domain, so
the admin cookie of this site does not reach it. That is a deployment change
(a domain in Vercel and DNS), not a code change.

## How the site makes the page

1. **Upload.** The `paper-bundles` collection takes a `.zip` and checks it with
   `openBundle` in [`paper-kit/verify.ts`](../paper-kit/verify.ts): the
   manifest, the hash and the size of each file, the file list, and the HTML.
2. **Store.** `storeBundle` in [`lib/papers/bundle-store.ts`](../lib/papers/bundle-store.ts)
   writes each file to `paper-bundles/<name>-<hash16>/` in the Blob store. A
   folder never changes after the upload, so a file can be cached for a year.
3. **Render.** `loadBundle` in [`lib/papers/bundle.ts`](../lib/papers/bundle.ts)
   reads `body.html`, `header.html`, and `credits.html` on the server, checks
   each hash against the manifest, replaces the `sw:` class tokens with the real
   class names, and replaces `__BUNDLE_BASE__` with the folder address.
4. **Hydrate.** `BundleAssets` adds the stylesheet and preloads the script with
   an `integrity` hash. `BundleBoot` imports the script, then calls `mount` on
   the part of the page. Without JavaScript each figure keeps its first state.

No code from a bundle runs on the server. A fault in a bundle throws, so Next.js
keeps the last good page instead of showing a paper with no body.

In a production build, `/papers/:path*` sends a Content-Security-Policy header
(from `next.config.mjs`) that allows code, styles, fonts, images, and media only
from this site and its Blob store.

## Collection and fields

- **Paper bundles** (`paper-bundles`): the zip, plus the values that the upload
  hook writes (`name`, `sha256`, `base`, `manifest`, `fileCount`) and an
  optional note. An anonymous reader cannot list this collection; a draft
  paper stays private. Delete a record to remove its folder from the Blob store, when
  no other record has the same zip. A bundle that a paper uses cannot be
  deleted: select another bundle on that paper first.
- **Papers**: on the **Body** tab, set **Body type** to `Interactive`. Set
  **Interactive key** to a page in `papers/`, or leave it empty and select a
  bundle for the fallback path. A published interactive paper needs one of the
  two. When both are set, the in-repo page wins.

## Checks before a deploy

```bash
npx tsc --noEmit
npm run lint
npm run build
```

## Troubleshooting

| Symptom | Cause and fix |
| ------- | ------------- |
| `The site does not share that class` | The HTML uses a `sw:` token that is not in `SHARED_CLASSES`. Use a local class, or add the name to the list and rebuild the site. |
| `must render one root element` | Wrap the part in one `<div>`, `<figure>`, or `<section>`. |
| `The hash of … does not agree` | The zip changed after the manifest was written. Build again; do not edit `dist/`. |
| A bundle upload fails with 400 | Read the message: it names the file and the rule. `npm run paper -- check dist/<name>.zip` gives the same check without an upload. |
| `A paper bundle needs the Blob store` | `BLOB_READ_WRITE_TOKEN` is not set in `.env.local`. |
| A browser upload fails with `The upload has no file data` | The zip did not reach a temp file. Try again, or use `npm run paper -- publish`. |
| A PDF upload is refused after it reaches the store | The bytes do not agree with the name. The record is removed. Upload the correct file. |
| The page shows the old figures | The paper record points to an older bundle, or the zip hash did not change. Build again, publish again, and check the bundle on the paper record. |
| The figures do not move | Open the browser console. Check that the component is exported from `src/islands.ts`, that its props are JSON, and, in production, that the CSP header allows the Blob host. |
| A draft has no page | A draft gives 404 in production by design. Use `/dev/paper-preview/<slug>` in development, or set the paper to published. |

## Notes on the upload path

- A browser upload goes to the Blob store before a Payload hook runs. Payload
  downloads the bytes of an image and of a file that has a MIME allow list, but
  not of another file. So the check of a paper file (`.pdf`, `.csv`, `.ipynb`)
  can happen after the file is in the store. If a new file fails the content
  check, Payload rejects its record and removes the file. If the storage read
  fails, Payload rejects the record but does not delete the file.
- `publish` normalizes the slug with the same rule as the CMS, so a second
  publish finds the paper that the first publish made.
- A symlinked project directory works: the build uses the real path for both
  its passes.

## Format version

`BUNDLE_FORMAT` in `paper-kit/contract.ts` is part of the manifest. Bump it when
a change stops old bundles from working. Then rebuild and publish each paper
again; the site refuses a bundle of another format with a clear message.
