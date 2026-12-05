# /// script
# requires-python = ">=3.11,<3.13"
# dependencies = [
#   "torch>=2.4",
#   "transformers==4.52.4",
#   "numpy",
#   "scipy",
#   "soundfile",
#   "huggingface_hub",
#   "pyarrow",
#   "pillow",
#   "omegaconf>=2.3,<2.4",
#   "hydra-core>=1.3.2,<1.4",
# ]
# ///
"""Score real FLEURS clips with the frozen scorer from the paper.

This script gives the swap figure on /papers/audio-grounding its data. It
imports the scorer code from the paper repository, so the numbers use the same
definitions as the paper: the same labels, the same content-token mask, the
same zero-feature condition, and the same rule for matched negatives.

It never writes to the paper repository.

  export RANGSITRA_SRC=/path/to/rangsitra-whisper/src

  # Pass 1: score candidates into .tmp/audio-grounding/
  uv run --python 3.12 scripts/papers/audio-grounding/score_clips.py score

  # Pass 2: export the picked clips for the site
  uv run --python 3.12 scripts/papers/audio-grounding/score_clips.py export
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
WORK = ROOT / ".tmp" / "audio-grounding"
CONTENT = ROOT / "content" / "papers" / "audio-grounding"
PUBLIC = ROOT / "public" / "papers" / "audio-grounding"
PICKS = Path(__file__).resolve().parent / "picks.json"

MODEL_ID = "openai/whisper-small"
MODEL_REVISION = "973afd24965f72e36ca33b3055d56a652f456b4d"
NEGATIVE_SEED = 17
NEGATIVE_COUNT = 2
SPLIT = "validation"

# FLEURS config, Whisper language code, and the text policy from the paper.
LANGS = {
    "th": {"fleurs": "th_th", "policy": "thai-gigaspeech2-v1", "label": "Thai"},
    "id": {"fleurs": "id_id", "policy": "gs2-id-official-v1", "label": "Indonesian"},
    "en": {"fleurs": "en_us", "policy": "gs2-id-official-v1", "label": "English"},
}


def paper_src() -> Path:
    value = os.environ.get("RANGSITRA_SRC")
    if not value:
        sys.exit("Set RANGSITRA_SRC to the src directory of the paper repository.")
    path = Path(value).expanduser().resolve()
    if not (path / "rangsitra" / "scoring" / "whisper.py").exists():
        sys.exit(f"No rangsitra scorer in {path}")
    return path


def paper_commit(src: Path) -> str:
    """The commit of the paper repository. The scores are valid only for this commit."""
    out = subprocess.run(
        ["git", "-C", str(src.parent), "rev-parse", "--short", "HEAD"],
        capture_output=True, text=True,
    )
    commit = out.stdout.strip()
    if out.returncode != 0 or not commit:
        sys.exit(f"Could not read the git commit of {src.parent}. The script must record it with the scores.")
    return commit


def fleurs_file(lang: str) -> Path:
    """The parquet file of one FLEURS split. The file stays in the HF cache."""
    from huggingface_hub import hf_hub_download

    return Path(hf_hub_download(
        repo_id="google/fleurs",
        repo_type="dataset",
        revision="refs/convert/parquet",
        filename=f"{LANGS[lang]['fleurs']}/{SPLIT}/0000.parquet",
    ))


def fleurs_revision(lang: str) -> str:
    """The dataset commit of the file. A row index is valid only for this commit.

    The HF cache keeps each file in `snapshots/<commit>/`.
    """
    parts = fleurs_file(lang).parts
    if "snapshots" not in parts:
        sys.exit(f"Could not read the dataset revision from the cache path of FLEURS ({lang}).")
    return parts[parts.index("snapshots") + 1]


def load_fleurs(lang: str):
    """Return the pyarrow table of one FLEURS split."""
    import pyarrow.parquet as pq

    return pq.read_table(fleurs_file(lang))


def provenance(src: Path, lang: str) -> dict[str, Any]:
    """The inputs that fix the meaning of a cached score."""
    return {
        "scorerCommit": paper_commit(src),
        "datasetRevision": fleurs_revision(lang),
        "modelRevision": MODEL_REVISION,
        "negativeSeed": NEGATIVE_SEED,
    }


def decode_audio(cell: dict[str, Any]):
    import numpy as np
    import soundfile as sf

    audio, rate = sf.read(io.BytesIO(cell["bytes"]), dtype="float32")
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if rate != 16000:
        from scipy.signal import resample_poly

        audio = resample_poly(audio, 16000, rate).astype(np.float32)
        rate = 16000
    return audio, rate


def stable_order(sample_id: str) -> str:
    return hashlib.sha256(f"candidates:{sample_id}".encode()).hexdigest()


class Scorer:
    """One frozen model, one processor per language."""

    def __init__(self) -> None:
        import torch
        from transformers import WhisperForConditionalGeneration

        from rangsitra.data.collator import WhisperCollator
        from rangsitra.scoring.whisper import FrozenWhisperScorer, WhisperScorerConfig, build_processor

        torch.set_grad_enabled(False)
        self.torch = torch
        self.model = WhisperForConditionalGeneration.from_pretrained(
            MODEL_ID, revision=MODEL_REVISION, torch_dtype=torch.float32
        )
        self.model.eval()
        self._config_cls = WhisperScorerConfig
        self._build_processor = build_processor
        self._scorer_cls = FrozenWhisperScorer
        self._collator_cls = WhisperCollator
        self._by_lang: dict[str, Any] = {}
        self._zero_state = None
        self._zero_checked = False

    def for_lang(self, lang: str):
        if lang not in self._by_lang:
            config = self._config_cls(model_id=MODEL_ID, model_revision=MODEL_REVISION, language=lang, task="transcribe")
            processor = self._build_processor(config)
            scorer = self._scorer_cls(self.model, processor, config)
            self._by_lang[lang] = (config, processor, scorer, self._collator_cls(processor))
        return self._by_lang[lang]

    def features(self, lang: str, audio, text: str) -> dict[str, Any]:
        _, processor, _, _ = self.for_lang(lang)
        encoded = processor.feature_extractor(audio, sampling_rate=16000, return_attention_mask=True)
        labels = processor.tokenizer(text).input_ids
        if len(labels) > int(self.model.config.max_target_positions):
            raise ValueError("text is longer than the model limit")
        return {"input_features": encoded.input_features[0], "attention_mask": encoded.attention_mask[0], "labels": labels}

    def encode(self, lang: str, item: dict[str, Any]):
        _, _, scorer, collator = self.for_lang(lang)
        batch = collator([{**item, "sample_id": "x", "duration_s": 1.0}])
        state = scorer.encode(batch["input_features"], batch["attention_mask"])
        return state, batch

    def zero_state(self, lang: str, batch: dict[str, Any]):
        """The zero-feature encoder state. The paper replaces the log-Mel tensor with zeros.

        The Whisper encoder ignores the attention mask, so this state is the same
        for every clip. The second call checks that claim, then the cache serves it.
        """
        _, _, scorer, _ = self.for_lang(lang)
        if self._zero_checked:
            return self._zero_state
        state = scorer.encode(self.torch.zeros_like(batch["input_features"]), batch["attention_mask"])
        if self._zero_state is not None:
            if not self.torch.allclose(state.last_hidden_state, self._zero_state.last_hidden_state, atol=1e-6):
                raise AssertionError("zero-feature state depends on the clip")
            self._zero_checked = True
        self._zero_state = state
        return state

    def token_nll(self, lang: str, state, batch: dict[str, Any]) -> tuple[list[int], list[float]]:
        """Per-token negative log likelihood at the content positions the paper scores."""
        import torch.nn.functional as F

        from rangsitra.scoring.base import score_mask_from_labels
        from rangsitra.scoring.whisper import control_prefix_lengths

        config, processor, scorer, _ = self.for_lang(lang)
        labels, label_mask = batch["labels"], batch["label_attention_mask"]
        output = self.model(encoder_outputs=state, labels=labels, return_dict=True)
        valid = labels.ne(-100)
        targets = labels.masked_fill(~valid, 0)
        nll = -F.log_softmax(output.logits.float(), dim=-1).gather(-1, targets.unsqueeze(-1)).squeeze(-1)
        prefixes = control_prefix_lengths(processor.tokenizer, language=config.language, task=config.task, labels=labels, label_attention_mask=label_mask)
        mask = score_mask_from_labels(labels, label_mask, prefix_tokens=prefixes, eos_token_id=processor.tokenizer.eos_token_id)
        ids = labels[0][mask[0]].tolist()
        values = nll[0][mask[0]].tolist()
        # Parity check against the scorer that produced the numbers in the paper.
        reference = scorer._loss(state, labels, label_mask)[0]
        if abs(reference.nll_sum - sum(values)) > 1e-3 or reference.token_count != len(values):
            raise AssertionError("per-token loss does not match the paper scorer")
        return ids, values


def mean(values: list[float]) -> float:
    return sum(values) / len(values)


def cmd_score(args: argparse.Namespace) -> None:
    src = paper_src()
    sys.path.insert(0, str(src))
    from rangsitra.data.normalization import normalize_text
    from rangsitra.scoring.negatives import assign_negatives

    WORK.mkdir(parents=True, exist_ok=True)
    scorer = Scorer()
    langs = args.langs.split(",")

    gloss: dict[int, str] = {}
    if any(lang != "en" for lang in langs):
        table = load_fleurs("en").select(["id", "raw_transcription"]).to_pylist()
        gloss = {int(row["id"]): row["raw_transcription"] for row in table}

    for lang in langs:
        policy = LANGS[lang]["policy"]
        table = load_fleurs(lang)
        meta = table.select(["id", "num_samples", "transcription", "raw_transcription", "gender"]).to_pylist()

        rows = []
        seen_sentences: set[int] = set()
        indexed = sorted(enumerate(meta), key=lambda pair: stable_order(f"{lang}-{pair[1]['id']}-{pair[0]}"))
        for index, row in indexed:
            duration = row["num_samples"] / 16000
            if not (args.min_s <= duration <= args.max_s):
                continue
            if int(row["id"]) in seen_sentences:
                continue
            text = normalize_text(row["transcription"], policy=policy)
            if not text:
                continue
            seen_sentences.add(int(row["id"]))
            rows.append({
                "sample_id": f"{lang}-{row['id']}-{index}",
                "row_index": index,
                "sentence_id": int(row["id"]),
                "language": lang,
                "duration_s": round(duration, 3),
                "text_normalized": text,
                "raw_text": row["raw_transcription"],
                "gloss": gloss.get(int(row["id"])) if lang != "en" else None,
                "split": "train",
                "eligibility_status": "eligible",
            })
            if len(rows) >= args.per_lang:
                break

        assignments = {item.sample_id: item for item in assign_negatives(rows, seed=NEGATIVE_SEED, count=NEGATIVE_COUNT)}
        audio_column = table.column("audio")
        by_id = {row["sample_id"]: row for row in rows}

        states: dict[str, Any] = {}
        batches: dict[str, Any] = {}
        for count, row in enumerate(rows, 1):
            audio, _ = decode_audio(audio_column[row["row_index"]].as_py())
            item = scorer.features(lang, audio, row["text_normalized"])
            states[row["sample_id"]], batches[row["sample_id"]] = scorer.encode(lang, item)
            if count % 20 == 0:
                print(f"[{lang}] encoded {count}/{len(rows)}", flush=True)

        results = []
        for count, row in enumerate(rows, 1):
            sample_id = row["sample_id"]
            batch = batches[sample_id]
            assignment = assignments[sample_id]
            ids, own = scorer.token_nll(lang, states[sample_id], batch)
            _, zero = scorer.token_nll(lang, scorer.zero_state(lang, batch), batch)
            negatives = []
            for negative_id in assignment.negative_sample_ids:
                _, values = scorer.token_nll(lang, states[negative_id], batch)
                negatives.append({"sample_id": negative_id, "row_index": by_id[negative_id]["row_index"], "duration_s": by_id[negative_id]["duration_s"], "nll": values})
            if len(negatives) != NEGATIVE_COUNT:
                continue
            L, Z = mean(own), mean(zero)
            B = mean([mean(item["nll"]) for item in negatives])
            results.append({
                **{key: row[key] for key in ("sample_id", "row_index", "sentence_id", "language", "duration_s", "text_normalized", "raw_text", "gloss")},
                "fallback": assignment.fallback,
                "token_ids": ids,
                "own": own,
                "zero": zero,
                "negatives": negatives,
                "scores": {"L": L, "Z": Z, "B": B, "G": B - L, "R": L / (Z + 1e-8), "zero_gain": Z - L},
            })
            if count % 20 == 0:
                print(f"[{lang}] scored {count}/{len(rows)}", flush=True)

        out = WORK / f"candidates-{lang}.json"
        out.write_text(json.dumps(
            {"language": lang, "count": len(results), "provenance": provenance(src, lang), "candidates": results},
            ensure_ascii=False,
        ))
        print(f"[{lang}] wrote {out} ({len(results)} clips)", flush=True)


def is_mark(char: str) -> bool:
    return unicodedata.category(char) in ("Mn", "Mc", "Me")


def display_units(tokenizer, token_ids: list[int], lang: str) -> list[dict[str, Any]]:
    """Group tokens into units that a reader can see.

    Whisper splits Thai text into byte fragments. A fragment can be half of a
    character, so tokens join until the text decodes with no broken character.
    Latin-script text joins into whole words.
    """
    groups: list[list[int]] = []
    current: list[int] = []
    for index in range(len(token_ids)):
        current.append(index)
        text = tokenizer.decode([token_ids[i] for i in current])
        if "\ufffd" in text:
            continue
        groups.append(current)
        current = []
    if current:
        if groups:
            groups[-1].extend(current)
        else:
            groups.append(current)

    merged: list[list[int]] = []
    for group in groups:
        text = tokenizer.decode([token_ids[i] for i in group])
        starts_word = text.startswith(" ")
        joins_previous = (
            bool(merged)
            and (
                (lang == "th" and (not text or is_mark(text[0])))
                or (lang != "th" and not starts_word)
            )
        )
        if joins_previous:
            merged[-1].extend(group)
        else:
            merged.append(list(group))

    return [{"indexes": group, "t": tokenizer.decode([token_ids[i] for i in group]).strip()} for group in merged]


def write_audio(audio, path: Path) -> None:
    import soundfile as sf

    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as handle:
        wav = Path(handle.name)
    try:
        sf.write(wav, audio, 16000, subtype="PCM_16")
        subprocess.run(
            ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-ac", "1", "-c:a", "aac", "-b:a", "48k", "-movflags", "+faststart", str(path)],
            check=True,
        )
    finally:
        wav.unlink(missing_ok=True)


def write_mel(features, frames: int, path: Path) -> list[int]:
    """Write the real log-Mel input as a PNG whose alpha channel holds the energy.

    The page tints it with CSS, so the file holds no colour. Returns [width, height].
    """
    import numpy as np
    from PIL import Image

    mel = np.asarray(features)[:, :frames]
    pooled = mel[:, : (mel.shape[1] // 2) * 2].reshape(mel.shape[0], -1, 2).mean(axis=2)
    low, high = float(pooled.min()), float(pooled.max())
    scaled = (pooled - low) / max(high - low, 1e-6)
    alpha = (np.clip(scaled, 0, 1) ** 1.35 * 255).astype("uint8")[::-1]
    image = Image.merge("LA", (Image.new("L", (alpha.shape[1], alpha.shape[0]), 0), Image.fromarray(alpha, "L")))
    image.save(path, optimize=True)
    return [int(alpha.shape[1]), int(alpha.shape[0])]


def cmd_export(args: argparse.Namespace) -> None:
    src = paper_src()
    sys.path.insert(0, str(src))
    from rangsitra.data.normalization import normalize_text

    picks = json.loads(PICKS.read_text())

    # Read and check the cached scores first. A fault here must cost nothing.
    candidates: dict[str, dict[str, Any]] = {}
    pools: dict[str, list[dict[str, Any]]] = {}
    for lang in LANGS:
        path = WORK / f"candidates-{lang}.json"
        if not path.exists():
            continue
        cache = json.loads(path.read_text())
        recorded = cache.get("provenance")
        if recorded is None:
            if not args.allow_old_cache:
                sys.exit(
                    f"{path.name} does not record the scorer commit and the dataset revision. "
                    "Run `score` again, or pass --allow-old-cache if you know that the inputs did not change."
                )
            print(f"[{lang}] warning: the cache has no record of its inputs", flush=True)
        else:
            current = provenance(src, lang)
            changed = [key for key in current if recorded.get(key) != current[key]]
            if changed:
                sys.exit(
                    f"{path.name} comes from other inputs ({', '.join(changed)} changed). "
                    "The cached row indices and scores are not valid now. Run `score` again."
                )
        pools[lang] = cache["candidates"]
        for item in pools[lang]:
            candidates[item["sample_id"]] = item

    missing = [pick["id"] for pick in picks["clips"] if pick["id"] not in candidates]
    if missing:
        sys.exit(f"No cached score for: {', '.join(missing)}. Run `score` for these languages first.")

    # Write to a staging directory. The current assets stay until the full export succeeds.
    stage = WORK / "export-stage"
    shutil.rmtree(stage, ignore_errors=True)
    stage.mkdir(parents=True)

    scorer = Scorer()

    tables: dict[str, Any] = {}
    clips = []
    for number, pick in enumerate(picks["clips"], 1):
        item = candidates[pick["id"]]
        lang = item["language"]
        if lang not in tables:
            tables[lang] = load_fleurs(lang).column("audio")
        _, processor, _, _ = scorer.for_lang(lang)
        slug = f"{lang}-{number}"

        def export_audio(row_index: int, name: str) -> dict[str, Any]:
            audio, _ = decode_audio(tables[lang][row_index].as_py())
            encoded = processor.feature_extractor(audio, sampling_rate=16000, return_attention_mask=True)
            frames = int(encoded.attention_mask[0].sum())
            write_audio(audio, stage / f"{name}.m4a")
            size = write_mel(encoded.input_features[0], frames, stage / f"{name}.png")
            return {"audio": f"/papers/audio-grounding/{name}.m4a", "mel": f"/papers/audio-grounding/{name}.png", "melSize": size}

        own_files = export_audio(item["row_index"], slug)
        negatives = []
        for letter, negative in zip("ab", item["negatives"]):
            files = export_audio(negative["row_index"], f"{slug}-{letter}")
            negatives.append({**files, "durationS": negative["duration_s"], "ce": round(mean(negative["nll"]), 4)})

        units = []
        for unit in display_units(processor.tokenizer, item["token_ids"], lang):
            idx = unit["indexes"]
            units.append({
                "t": unit["t"],
                "n": len(idx),
                "own": round(sum(item["own"][i] for i in idx), 4),
                "zero": round(sum(item["zero"][i] for i in idx), 4),
                "negA": round(sum(item["negatives"][0]["nll"][i] for i in idx), 4),
                "negB": round(sum(item["negatives"][1]["nll"][i] for i in idx), 4),
            })

        # The unit sums must reproduce the clip scores.
        tokens = sum(unit["n"] for unit in units)
        assert tokens == len(item["token_ids"])
        assert abs(sum(unit["own"] for unit in units) / tokens - item["scores"]["L"]) < 1e-3

        clips.append({
            "id": slug,
            "lang": lang,
            "language": LANGS[lang]["label"],
            "role": pick.get("role", ""),
            "text": item["raw_text"],
            "scoredText": item["text_normalized"],
            "gloss": item.get("gloss"),
            "durationS": item["duration_s"],
            "fleursId": item["sentence_id"],
            "fallback": item["fallback"],
            "tokens": tokens,
            **own_files,
            "negatives": negatives,
            "units": units,
            "scores": {key: round(value, 4) for key, value in item["scores"].items()},
        })
        print(f"exported {slug} ({item['sample_id']})", flush=True)

    # A text-only reference from the talk. Zero features need no audio, so this
    # score depends on the transcript alone.
    _, processor, _, _ = scorer.for_lang("en")
    import numpy as np

    silence = np.zeros(16000 * 2, dtype="float32")
    phrase_scores = []
    for phrase in picks.get("phrases", []):
        text = normalize_text(phrase, policy=LANGS["en"]["policy"])
        state, batch = scorer.encode("en", scorer.features("en", silence, text))
        ids, zero = scorer.token_nll("en", scorer.zero_state("en", batch), batch)
        phrase_scores.append({"text": phrase, "tokens": len(ids), "Z": round(mean(zero), 4)})

    def summary(lang: str) -> dict[str, Any] | None:
        pool = pools.get(lang)
        if not pool:
            return None
        out: dict[str, Any] = {"clips": len(pool)}
        for key in ("L", "Z", "B", "G", "R"):
            values = sorted(item["scores"][key] for item in pool)
            out[key] = {
                "p10": round(values[int(0.1 * (len(values) - 1))], 4),
                "median": round(values[len(values) // 2], 4),
                "p90": round(values[int(0.9 * (len(values) - 1))], 4),
            }
        return out

    payload = {
        "model": MODEL_ID,
        "modelRevision": MODEL_REVISION[:12],
        # The check above stops the export when the cache comes from another commit,
        # so this value is also the commit at scoring time. An old cache has no record.
        "scorerCommit": paper_commit(src),
        "negativeSeed": NEGATIVE_SEED,
        "unit": "nats per token",
        "source": {"dataset": "google/fleurs", "split": SPLIT, "license": "CC BY 4.0", "url": "https://huggingface.co/datasets/google/fleurs"},
        "pools": {lang: summary(lang) for lang in LANGS if summary(lang)},
        "phrases": phrase_scores,
        "clips": clips,
    }
    (stage / "clips.json").write_text(json.dumps(payload, ensure_ascii=False, indent=1) + "\n")

    # The export is complete. Only now replace the assets of the site.
    CONTENT.mkdir(parents=True, exist_ok=True)
    PUBLIC.mkdir(parents=True, exist_ok=True)
    for old in PUBLIC.glob("*"):
        if old.suffix in (".m4a", ".png"):
            old.unlink()
    for new in sorted(stage.iterdir()):
        target = CONTENT / new.name if new.name == "clips.json" else PUBLIC / new.name
        shutil.move(str(new), str(target))
    stage.rmdir()
    print(f"wrote {CONTENT / 'clips.json'} and the assets in {PUBLIC}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = parser.add_subparsers(dest="command", required=True)
    score = sub.add_parser("score", help="score FLEURS candidates")
    score.add_argument("--langs", default="th,id,en")
    score.add_argument("--per-lang", type=int, default=120)
    score.add_argument("--min-s", type=float, default=3.5)
    score.add_argument("--max-s", type=float, default=11.0)
    score.set_defaults(run=cmd_score)
    export = sub.add_parser("export", help="export the picked clips")
    export.add_argument(
        "--allow-old-cache",
        action="store_true",
        help="accept cached scores that do not record the scorer commit and the dataset revision",
    )
    export.set_defaults(run=cmd_export)
    args = parser.parse_args()
    args.run(args)


if __name__ == "__main__":
    main()
