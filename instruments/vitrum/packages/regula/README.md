# @vitrum/regula

> *regula* — Latin: the Rule. As a monastic Rule governs the life of an order, this
> package governs the life of an org-system document: which lifecycle transitions are
> legal, and where a file must live.

**regula is the single write/schema/lifecycle authority for the org system.** It is
shared by the Vitrum **CLI** (the agent surface) and the Vitrum **TUI** (the operator
surface) so that a mutation — "complete this task", "resolve this inbox item" — is done
*correctly by construction* from one place, rather than re-encoded per client.

It exists to remove a duplication: the schema and lifecycle logic was previously
re-implemented in the examen MCP (TypeScript) and the Vitrum client (TypeScript)
independently — two write-encoders of the same schema. regula is the one encoder both
now defer to; examen retired once the CLI reached parity (its code is archived).

## Division of authority

- **regula** owns *writes* — schema, legal status transitions, folder placement, lint.
- **The Vitrum daemon** owns *reads* — the index, graph, backlinks, search.

The CLI is hybrid: it mutates through regula (direct-file, daemon-independent) and reads
the index over the daemon's HTTP API.

## Canonical source

The schema's source of truth is the org root's `CLAUDE.md`. This package is a faithful
machine-readable encoding of it — not a competing definition. When CLAUDE.md's schemas
change, regula changes with them.

## Layout

- `src/schema.ts` — the pure spine: document types, status domains, and placement rules
  as total functions with no I/O.
- `src/index.ts` — public entry.
- verbs (create / update / complete / resolve / lint …) build on the spine.

## Test

```
bun test
```
