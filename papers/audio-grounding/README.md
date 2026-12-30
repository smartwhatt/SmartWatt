# Audio Grounding

The source of the interactive page for *When Does Audio Grounding Help? A
Fixed-Update Study of Speech Data Selection* (iSAI-NLP 2026). The page is
compiled with the site by Next.js; it is not uploaded as a bundle.

Read [`../README.md`](../README.md) for the convention that the other papers
use, and [`../../docs/paper-bundles.md`](../../docs/paper-bundles.md) only if
you need the alternate uploaded-bundle path.

## Where it is wired in

| Piece | Path |
|---|---|
| Page module | `src/index.tsx` |
| Key in the CMS | `interactiveKey: audio-grounding` on the paper record |
| Registry | `lib/papers/repo.ts` |
| Static assets | `assets/` (copied to `public/papers/audio-grounding/assets/` by `npm run papers:assets`) |
| Paper metadata | `record.json` |

## Commands

Run these from the site root.

```bash
npm run dev            # copies assets, then starts the dev server
npm run build          # copies assets, then builds the site
npm run papers:assets  # only copies assets after a change under assets/
```

The page is at `/papers/audio-grounding` when the paper record is published.

## Data and scripts

The chart data in `src/data/` is written by `scripts/build-data.ts` from the
paper repository. The swap figure uses real FLEURS clips scored with the frozen
Whisper-small scorer; `scripts/score_clips.py` writes `assets/clips/` and
`src/data/clips.json`.

```bash
RANGSITRA_REPO=/path/to/rangsitra-whisper npx tsx papers/audio-grounding/scripts/build-data.ts
```

`score_clips.py` has two passes. A fresh clone has no `.work/` cache, so run
`score` first: it downloads FLEURS (about 830 MB), needs the paper repository
and a machine that can run Whisper-small, and takes a while. Then run `export`
to write the picked clips and the JSON. `--allow-old-cache` is only for an
existing cache whose inputs you know did not change.

```bash
export RANGSITRA_SRC=/path/to/rangsitra-whisper/src
uv run --python 3.12 papers/audio-grounding/scripts/score_clips.py score
uv run --python 3.12 papers/audio-grounding/scripts/score_clips.py export
```

After either script changes `assets/`, run `npm run papers:assets` (or restart
the dev server). `.work/`, `dist/`, and `__pycache__/` are ignored by git.

## Files

| Path | Content |
|---|---|
| `src/index.tsx` | The page: `{ contents, Body, Header?, Credits? }`. |
| `src/Essay.tsx` | The page body. `Swap` and `Results` are client components. |
| `src/data.ts` | Types and accessors for the JSON data. |
| `src/essay.module.css` | The styles of the page. |
| `src/fonts.css`, `src/fonts/` | Noto Serif Thai for the Thai transcripts. |
| `assets/` | Clips and log-Mel images. `asset('…')` gives the public URL. |
| `scripts/` | Data export and clip scoring for the paper repository. |
| `record.json` | A tracked snapshot of the CMS paper record, including the DOI and authors. The CMS is the source of truth. |

The PDF and slides are paper files in the CMS (Vercel Blob); they are not
committed here.
