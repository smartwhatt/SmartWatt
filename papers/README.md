# Paper pages

Interactive papers live in this folder as code that Next.js builds with the
rest of the site. They are tracked by git and need no upload or bundle. The
first one is [`audio-grounding/`](audio-grounding/README.md).

This is a deliberate change from the earlier bundle-only rule: the page source,
data, and assets now live in the repository so a paper page is reviewable and
deployable with the site. The uploaded-bundle path still exists in
[`docs/paper-bundles.md`](../docs/paper-bundles.md) as a fallback for a page
that cannot live here.

## The structure

Each paper is one folder named by its key:

```txt
papers/
  README.md
  <key>/
    README.md              how the page works and how its data is made
    record.json            the paper record: title, authors, DOI, summary, abstract
    src/
      index.tsx            the page module: { contents, Body, Header?, Credits? }
      ...                  components, data, CSS Modules
    assets/                clips, figures, and other static files
    scripts/               optional data-export scripts for the paper repository
```

`assets/` is copied to `public/papers/<key>/assets/` before `next dev` and
`next build` by `npm run papers:assets`; the copy is generated and ignored by
git. `asset('clips/one.m4a')` in a paper returns
`/papers/<key>/assets/clips/one.m4a`.

## Where it is wired in

1. The CMS **Papers** record sets **Body type** to `Interactive` and
   **Interactive key** to the folder name, for example `audio-grounding`. The
   record still owns the title, authors, abstract, PDF, slides, DOI, and
   citation.
2. `lib/papers/repo-keys.ts` lists the keys that exist in code. The Payload
   config reads this file, so an unknown key is refused when an editor saves.
3. `lib/papers/repo.ts` maps each key to the page module and loads that module
   on the server only when the paper is shown. Next can still put the client
   components and CSS of every in-repo page into the shared `/papers/[slug]`
   route chunk, so a plain paper page can download another paper's client code
   and styles. It never renders another paper's HTML. This is an accepted
   tradeoff until a page gets its own route segment.
4. `components/papers/PaperView.tsx` renders the page's `Body`, `Header`, and
   `Credits` between the site header and the paper end matter.

A paper page never repeats the header, abstract, files, or citation; those come
from the CMS and `PaperEndMatter`. The page body starts after the header and
ends before the abstract.

## Add an interactive paper

1. Make `papers/<key>/src/index.tsx` with a default export typed `RepoPaper`
   (`lib/papers/repo.ts`):

   ```tsx
   import type { RepoPaper } from '@/lib/papers/repo'

   const page: RepoPaper = { contents: [{ id: 'idea', label: 'The idea' }], Body }
   export default page
   ```

   `Body` is the page between the header and the end matter. `Header` (a small
   figure for the header aside) and `Credits` (data credits under the citation)
   are optional.
2. Use the site's styles directly: import `site` from
   `@/components/site/site.module.css` (and `paper` from
   `@/components/papers/paper.module.css` for the credits line). Keep the
   paper's own CSS in its `*.module.css` files.
3. A component that needs state or an event handler is a client component: add
   `'use client'` at the top of its file and render it from the body. Pass only
   JSON data as props. A figure that needs no interaction stays a server
   component.
4. Put clips and figures in `papers/<key>/assets/` and refer to them with
   `paperAsset('<key>', 'clips/one.m4a')` from `lib/papers/asset.ts` (see
   [`audio-grounding/src/asset.ts`](audio-grounding/src/asset.ts)).
5. Add the key to `lib/papers/repo-keys.ts` and its dynamic import to
   `lib/papers/repo.ts`.
6. In `/admin`, set the paper's **Body type** to `Interactive` and
   **Interactive key** to `<key>`. For a new paper, set **Status** to
   `Published` after the page is ready.
7. Run `npm run papers:assets` after an asset change, then `npm run dev` (or
   `npm run build`). Check the page at `/papers/<slug>`, at 1280 px and 375 px,
   and with reduced motion.

## Rules

- Do not set the same CSS property from a site class and a paper class on the
  same element; the order of the two stylesheets is not guaranteed.
- Keep the page's root elements inside the paper's own components. The site
  supplies the outer `<article>`, header, and end matter.
- Use `.woff2` fonts only. Clips and figures go in `assets/`; font files may
  stay in `src/fonts/` next to the `@font-face` CSS. The Audio Grounding page's
  `fonts.css` holds the Noto Serif Thai faces; a new page can reuse them or add
  its own.
- The paper page is built code in this repository, so it is trusted like the
  rest of the site. Review a page's code before you deploy it.
- `npm run papers:assets` is run by `predev` and `prebuild`. If you run
  `next dev` or `next build` directly, run `npm run papers:assets` first.
- Before you commit, confirm that every `id` in `contents` is an `id` in the
  page body and that every asset path that the data names exists under
  `assets/`. The bundle path checks both; the in-repo path relies on this
  step and on the browser check.
- `record.json` is a tracked snapshot of the CMS record (title, authors, DOI,
  and so on). The CMS is the source of truth; update both when the paper
  metadata changes. The page does not read `record.json` at runtime.

## The bundle fallback

A page that cannot live in this repository can still be an uploaded bundle:
see [`docs/paper-bundles.md`](../docs/paper-bundles.md) and
[`paper-kit/`](../paper-kit). On the **Body** tab, leave **Interactive key**
empty and select a bundle. A non-empty key always selects the repo page; clear
the key to switch back to a bundle. A key that is set but has no page in the
build fails the page instead of falling through silently.
