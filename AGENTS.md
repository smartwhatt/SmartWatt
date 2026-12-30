<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Paper pages

Interactive paper pages live in this repository under `papers/<key>/` and are
built by Next.js with the site. Do not put a paper's page code in
`components/papers/` or load it from an external project.

- Read [`papers/README.md`](papers/README.md) before you add or change a paper
  page. The page module is `papers/<key>/src/index.tsx`; clips and figures go
  in `papers/<key>/assets/` (fonts may stay in `src/fonts/` next to the
  `@font-face` CSS).
- Register a new page in `lib/papers/repo-keys.ts` and `lib/papers/repo.ts`.
- The CMS paper record uses `bodyType: interactive` and `interactiveKey: <key>`.
- `npm run dev` and `npm run build` copy `papers/*/assets` to
  `public/papers/*/assets` first (`npm run papers:assets`).
- The agent skill is
  [`.claude/skills/paper-page/SKILL.md`](.claude/skills/paper-page/SKILL.md).
- Uploaded bundles (`paper-kit/`, `collections/PaperBundles.ts`, and
  [`docs/paper-bundles.md`](docs/paper-bundles.md)) remain as an optional
  fallback for a page that cannot live in this repository.
