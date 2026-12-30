---
name: paper-page
description: Add or change an interactive paper page on smartwatt.me. Use when a paper needs figures, data, or interaction beyond the abstract, or when an existing page under papers/ must change. In-repo pages are code under papers/<key>/ built by Next.js with the site; an uploaded bundle is only an optional fallback.
---

# Paper pages

Interactive paper pages live **in this repository** under `papers/<key>/` and
are built by Next.js with the site. They are tracked by git, deploy with the
app, and need no upload. Read [`papers/README.md`](../../../papers/README.md)
before you change a page.

The uploaded-bundle path in [`docs/paper-bundles.md`](../../../docs/paper-bundles.md)
exists only for a page that cannot live in this repository. Do not use it for
a new page unless the owner asks for it.

## Workflow

Work from the repository root. Read the paper's `papers/<key>/README.md` and
`src/index.tsx` first.

1. **Write the page.** `papers/<key>/src/index.tsx` default-exports a
   `RepoPaper` (`lib/papers/repo.ts`):

   ```tsx
   const page: RepoPaper = {
     contents: [{ id: 'idea', label: 'The idea' }],
     Body,
   }
   export default page
   ```

   `Body` is rendered between the site header and the paper end matter.
   `Header` (a small figure for the header aside) and `Credits` (data credits
   under the citation) are optional. The site still owns the header, abstract,
   files, DOI, and citation from the CMS; do not repeat them in `Body`.

2. **Style it with the site.** Import `site` from
   `@/components/site/site.module.css`, and `paper` from
   `@/components/papers/paper.module.css` if you need the credits line. Keep
   the paper's own styles in its `*.module.css` files. Never set the same CSS
   property from a site class and a paper class on one element.

3. **Make interactive figures client components.** Add `'use client'` at the
   top of the file, use React state and DOM handlers normally, and pass only
   JSON data as props from the body. A figure that needs no interaction stays
   a server component. There is no `island()` wrapper for in-repo pages.

4. **Static files.** Put clips, images, and fonts under `papers/<key>/assets/`
   (fonts may stay in `src/fonts/` when CSS `@font-face` refers to them).
   `npm run papers:assets` copies `assets/` to
   `public/papers/<key>/assets/`; the copy is generated and ignored by git.
   A small `asset()` helper in the paper returns `/papers/<key>/assets/…`.

5. **Register the page (new papers only).** Add the key to
   `lib/papers/repo-keys.ts` and its loader to `lib/papers/repo.ts`. The
   Payload config reads the keys file, so an unknown CMS key is refused.

6. **Set the CMS record.** In `/admin`, set **Body type** to `Interactive` and
   **Interactive key** to `<key>`. The paper record still holds the title,
   authors, abstract, PDF, slides, DOI, and citation. Drafts are 404 in
   production; use `/dev/paper-preview/<slug>` while signed in during
   development.

7. **Build and look at the page.** Run `npm run papers:assets` after an asset
   change, then `npm run dev` (or `npm run build`). Check the page at 1280 px
   and 375 px, with reduced motion, and use each interactive control. Then run
   `npx tsc --noEmit`, `npm run lint`, and `npm run build`.

8. **Check the contract before a commit.** Each `id` in `contents` must be an
   `id` in the page body, and each asset path named in the data must exist
   under `papers/<key>/assets/`. The in-repo path does not run the bundle
   build's checks, so check both by hand or with the browser.

## Traps

- `public/papers/` is generated from `papers/*/assets/`. Edit the source
  folder, not the copy; a fresh clone needs `npm run papers:assets` or
  `npm run dev`/`build` first.
- Adding `papers/<key>/` without a registry entry does nothing. Adding a key
  without a folder breaks the build.
- `interactiveKey` is validated against `REPO_PAPER_KEYS` when an editor saves.
  A non-empty key always selects the repo page; a key that has no page in the
  build fails the page. Leave the key empty and select a bundle for the
  fallback path; do not fall back to the slug.
- Next can place the client components and CSS of every in-repo page in the
  shared `/papers/[slug]` route chunk. Only the selected page's HTML is
  rendered, but a plain paper page can download another paper's styles and
  client code. This is an accepted tradeoff until a page gets its own route.
- `record.json` is a tracked snapshot of the CMS record, not a runtime input.
  Update it with the CMS when the DOI or authors change.
- The CSS order of two Modules is not guaranteed. Prefer one owner for each
  property on shared elements.
- `.woff2` fonts only.
- A page in this repository is trusted code, like the rest of the site.
  Review it before a deploy. A bundle that is uploaded from outside the repo
  has extra rules and warnings; see `docs/paper-bundles.md`.
