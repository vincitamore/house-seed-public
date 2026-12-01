---
type: knowledge
created: 2026-09-07
updated: 2026-09-07
tags: [git, commits, trailers, provenance, verification]
---

# Git trailers must form one contiguous final paragraph

Git recognizes commit trailers from one contiguous block at the end of the message. Supplying each footer through a separate `git commit -m` argument creates separate paragraphs. The text looks like metadata in `git show`, but only the final paragraph may be returned by Git's trailer parser.

This failed during the sigillum reconciliation: `Canonical: both` and `Co-Authored-By: Sol` were each passed with their own `-m`. The blank line between them made `Canonical:` body text rather than machine-readable provenance, violating [[knowledge/architecture/sovereignty/dual-canonical-reconciliation-discipline-for-extracted-substrate]].

Write the footer as one block, preferably through a message file:

```text
Subject

Body.

Canonical: both
Co-Authored-By: Sol
```

Then commit with `git commit -F message.txt`. A single `-m` containing both footer lines or repeated `--trailer` arguments also preserves the block; separate `-m` arguments do not.

Do not verify trailers by sight. Ask Git to parse them:

```bash
git show -s --format=%B HEAD | git interpret-trailers --parse
git log -1 --format='%(trailers:key=Canonical,valueonly)' HEAD
```

The first command must print every required footer, and the second must print the canonical direction. This check belongs before the first push because repairing already-pushed metadata otherwise requires rewritten history or a replacement branch.
