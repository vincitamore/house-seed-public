#!/usr/bin/env python3
"""Write Hermes's model-catalog overlay: the upstream curated manifest plus the house's extra ids.

Hermes's Nous Portal and OpenRouter pickers show only ids in the curated manifest
(https://hermes-agent.nousresearch.com/docs/api/model-catalog.json), not every live model, and
upstream lags new releases (Gemini 4 Carbon and Neon were live on both providers for days before
the manifest listed them). Hermes reads a per-provider override from
`model_catalog.providers.<provider>.url`, so this script copies the upstream manifest, appends
each extra id after its anchor model, and writes the result to
<HERMES_HOME>/cache/model-catalog-overlay.json. Both providers' overrides point at that file
with a file:/// URL.

The overlay rebuilds from upstream on each run, so models upstream adds still show up. An id
that upstream lists itself is not added twice, so an extra becomes a no-op once upstream lists
it, and can then be removed from EXTRAS. If upstream cannot be fetched, the existing overlay is
kept: a stale list beats an empty one. Exit 1 on failure so the cron run records it.

Wiring (once per profile that should see the extras):
    hermes config set model_catalog.providers '{"nous": {"url": "file:///<HERMES_HOME>/cache/model-catalog-overlay.json"}, "openrouter": {"url": "file:///<HERMES_HOME>/cache/model-catalog-overlay.json"}}'
Refreshed by the `model-catalog-overlay` cron job (no agent) via <HERMES_HOME>/scripts/model-catalog-overlay.py.
"""
from __future__ import annotations

import json
import os
import sys
import tempfile
import urllib.request
from pathlib import Path

UPSTREAM = (
    "https://hermes-agent.nousresearch.com/docs/api/model-catalog.json",
    "https://raw.githubusercontent.com/NousResearch/hermes-agent/main/website/static/api/model-catalog.json",
)

# provider -> [(id, anchor id to insert after)]. OpenRouter rows also carry a description.
EXTRAS: dict[str, list[tuple[str, str]]] = {
    "nous": [("google/gemini-4-carbon", "google/gemini-4-argon"),
             ("google/gemini-4-neon", "google/gemini-4-carbon"),
             ("qwen/qwen4-max", "^qwen/qwen3.8-max-0902")],
    "openrouter": [("google/gemini-4-carbon", "google/gemini-4-argon"),
                   ("google/gemini-4-neon", "google/gemini-4-carbon"),
                   ("qwen/qwen4-max", "^qwen/qwen3.8-max-0902")],
}
# An anchor starting with "^" inserts BEFORE that id instead of after it.


def hermes_home() -> Path:
    env = os.environ.get("HERMES_HOME")
    if env:
        return Path(env)
    if os.name == "nt":
        return Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local")) / "hermes"
    return Path.home() / ".hermes"


def fetch_upstream() -> dict:
    errors = []
    for url in UPSTREAM:
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/json",
                                                       "User-Agent": "hermes-house-overlay"})
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            if isinstance(data, dict) and isinstance(data.get("providers"), dict):
                return data
            errors.append(f"{url}: no providers block")
        except Exception as exc:  # noqa: BLE001 -- try the next mirror
            errors.append(f"{url}: {exc}")
    raise RuntimeError("; ".join(errors))


def apply_extras(manifest: dict) -> list[str]:
    added = []
    for provider, rows in EXTRAS.items():
        block = manifest["providers"].get(provider)
        if not isinstance(block, dict) or not isinstance(block.get("models"), list):
            continue
        models = block["models"]
        for mid, anchor in rows:
            ids = [m.get("id") for m in models]
            if mid in ids:
                continue
            entry = {"id": mid, "description": ""} if provider == "openrouter" else {"id": mid}
            before = anchor.startswith("^")
            anchor = anchor.lstrip("^")
            pos = (ids.index(anchor) + (0 if before else 1)) if anchor in ids else len(models)
            models.insert(pos, entry)
            added.append(f"{provider}:{mid}")
    return added


def main() -> int:
    out = hermes_home() / "cache" / "model-catalog-overlay.json"
    try:
        manifest = fetch_upstream()
    except RuntimeError as exc:
        kept = "kept the existing overlay" if out.is_file() else "no overlay exists yet"
        print(f"model-catalog-overlay: upstream fetch failed ({exc}); {kept}", file=sys.stderr)
        return 1
    added = apply_extras(manifest)
    meta = manifest.setdefault("metadata", {})
    meta["house_overlay"] = {"script": __file__, "added": added}
    out.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=out.parent, prefix=".overlay-", suffix=".json")
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as fh:
        json.dump(manifest, fh, indent=2)
        fh.write("\n")
    os.replace(tmp, out)
    print(f"model-catalog-overlay: upstream {manifest.get('updated_at')}, added {added or 'nothing'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
