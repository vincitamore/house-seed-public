# Upgrading

This house was seeded from the public house-seed. Improvements can reach it as **seed releases**
when you add the seed as a read-only remote.

## Remotes (suggested)

- **`origin`**: this house's own repository. Day-to-day work happens on its default branch.
- **`seed`** (optional): the public house-seed remote. Read-only. Releases land as commits you merge.

```sh
git remote add seed <url-of-public-house-seed>
git fetch seed
git merge seed/main -m "seed: merge release <date>"
python3 scripts/sync-agents-md.py
python3 scripts/sync-cursor-orientation-rules.py
python3 scripts/sync-grok-orientation-rules.py
qmd update && qmd embed
```

A house planted with `--no-law` then re-runs `bun scripts/house-init.ts --house <name> --operator
<name> --no-law`, which removes again whatever of the Law the release brought back: its files, its
block in `CLAUDE.md`, the Codex hook that loads it, and its citations in the skills and subagents.

Then re-check each seat this machine runs: its installer with `--check`, and without it when that
exits non-zero (`CLAUDE.md`, "Seats", has each harness's line).

**What a release may touch:** lattice, curated `knowledge/`, `memory/claude-code/`, skills,
`scripts/`, `instruments/`, forge recipes, harness adapters. **What it must not overwrite:** your
`tasks/`, `inbox/`, `context/current-state.md`, `context/voice.md`, and your project history.

When template surfaces change (`CLAUDE.md`, the Law template), port by hand: a merge conflict that
keeps your lived state is the right outcome.
