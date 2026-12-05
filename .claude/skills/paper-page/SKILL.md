---
name: paper-page
description: Add or change an interactive paper page on smartwatt.me. Use when a paper needs figures, data, or interaction beyond the abstract, when an existing bundled paper page must change, or when a bundle must be published or debugged. The page lives outside this repository and reaches the site as a zip bundle.
---

# Paper pages

An interactive paper page is a small React project in its own folder. It builds
to one zip. Payload stores the zip, unpacks it to the Blob store, and the site
renders its HTML. Read [`docs/paper-bundles.md`](../../../docs/paper-bundles.md)
before you change the kit or the upload path.

**Do not add paper code to this repository.** The repository holds the kit
(`paper-kit/`) and the site side. A paper holds its own components, data, and
assets.

## Workflow

Work from the repository root. Each step must pass before the next one.

1. **Make the project** (only for a new paper):

   ```bash
   npm run paper -- new ../smartwatt-paper-pages/<name> --name <name>
   ```

2. **Write the page.** `src/index.tsx` exports
   `definePaper({ name, contents, Body, Header?, Credits? })`. Use `Section`
   and `Prose` for the layout of the site, `asset('…')` for a file in
   `assets/`, and `island('name', Component)` for the only part that needs
   JavaScript. Export each island from `src/islands.ts`. An island gets its
   props as JSON, so pass no function and no element.

3. **Fill `record.json`.** It supplies the draft paper when the slug is new:
   `title`, `year`, `slug`, `authors`, `summary`, `abstract`, `keywords`,
   `venue`, `venueFull`, `publishedAt`, `copyrightNotice`, `acknowledgment`.

4. **Build:**

   ```bash
   npm run paper -- build ../smartwatt-paper-pages/<name>
   ```

   The build fails with a message that names the file and the rule. Fix the
   project; do not edit `dist/`.

5. **Check the zip:**

   ```bash
   npm run paper -- check ../smartwatt-paper-pages/<name>/dist/<name>.zip
   ```

6. **Publish to the dev server** (the server must run, and `.env.local` must
   have `DEV_SEED_TOKEN` and `BLOB_READ_WRITE_TOKEN`):

   ```bash
   npm run paper -- publish ../smartwatt-paper-pages/<name> [--slug <slug>]
   ```

7. **Look at the page.** A published paper: `http://localhost:3000/papers/<slug>`.
   A draft: `http://localhost:3000/dev/paper-preview/<slug>`. Test 1280 px and
   375 px, and test with reduced motion.

8. **Before you commit site-side work:** `npx tsc --noEmit`, `npm run lint`,
   `npm run build`. Screenshot a change to the page and compare it with the
   page before the change.

## The contract

- One root element for `body`, `header`, and `credits`.
- No `<script>`, `<iframe>`, `<object>`, `<embed>`, `<base>`, `<meta>`, `<link>`,
  or `<form>`. No inline event handler. No `javascript:` address.
- A class of the site is `sw:site.prose` (and the other names in
  `SHARED_CLASSES` of `paper-kit/contract.ts`). A class of the paper is local.
- Do not set the same CSS property from a site class and a paper class on the
  same element. The order of the two stylesheets is not guaranteed.
- `.woff2` fonts only.

## Trust

A bundle runs its own JavaScript in the site's origin, next to `/admin`. Upload
only a bundle that you built or read. Never publish a bundle from an untrusted
source. Only an account in `BUNDLE_EDITOR_EMAILS` (or the first account, when
the variable is empty) can write a bundle; the files of a bundle are public and
unlisted, so a draft bundle is not confidential.

## Traps

- The site keeps the header, the abstract, the files, and the citation. A
  bundle supplies only the body, an optional header figure, and optional data
  credits. Do not repeat the abstract in `Body`.
- `contents` in `definePaper` must match the `id` of each section, or the build
  stops.
- An island cannot use a class of the site (`site.…`), because the browser code
  does not know the real class name. Use a local class inside the island.
- A bundle zip that does not change does not make a new record. Change the
  project, not the manifest.
- `publish` normalizes the slug. If `record.json` has no slug, the bundle name
  is the slug.
- The draft preview asks for a signed-in editor: sign in at `/admin` first.
- The dev route `/dev/paper-bundle` and the preview route exist only in
  development. In production, use `/admin`.
