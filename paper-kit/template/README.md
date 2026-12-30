# __NAME__

The interactive page of one paper on smartwatt.me. It builds into a bundle
that the site stores in Payload. This is the fallback path: an interactive page
that can live in the site repository belongs in `papers/<key>/` instead. See
`papers/README.md` in the site repository.

The build kit is in the site repository: `__SITE__/paper-kit`. Read
`__SITE__/docs/paper-bundles.md` first.

## Commands

Run each command from the site directory.

```bash
npm run paper -- build <this directory>
```

```bash
npm run paper -- publish <this directory>
```

`build` writes `dist/__NAME__.zip`. `publish` builds the bundle and sends it to
the dev server. The paper record stays a draft until you publish it in the
admin panel.

## Files

| Path | Content |
|---|---|
| `src/index.tsx` | The page: `definePaper({ name, contents, Body, Header, Credits })`. |
| `src/islands.ts` | Each interactive component. |
| `assets/` | Files that the page refers to with `asset('…')`. |
| `record.json` | The paper record. `publish` makes a draft from it when no paper has the slug. |
