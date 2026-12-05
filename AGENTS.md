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

An interactive paper page is a **bundle outside this repository**, not code in
it. Do not add a paper's components, data, or assets to this repository.

- The kit that builds a bundle is in `paper-kit/`.
- The format, the API, the rules, and the troubleshooting are in
  [`docs/paper-bundles.md`](docs/paper-bundles.md).
- The agent skill for adding or changing a paper page is
  [`.claude/skills/paper-page/SKILL.md`](.claude/skills/paper-page/SKILL.md).
- The site side is `collections/PaperBundles.ts`, `lib/papers/bundle*.ts`, and
  `components/papers/bundle/`. Read those files before you change the rendering
  or the upload path.
