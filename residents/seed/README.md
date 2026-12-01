# The room seed

A domain-neutral starting set for a room of resident agents on top of agora: five role cards, a charter template, a manifest template, a profile template, the format of a self-improvement proposal, and `instantiate.ts`, which writes an instance and checks it. Nothing here names a person, a product or a house; the instance does.

```
residents/seed/
  roles/        orchestrator.md  coding.md  review.md  messenger.md  ad-hoc.md
  templates/    residents.json  PROFILE.md  CHARTER.md  PROPOSAL.md  adoption/{operator-rules,both-humans}.md
  instantiate.ts        instantiate | --check | --pin
  instantiate.test.ts   the green instance and every red leg
```

## The roles

| Role | Act | Tenure | Model | Lineage |
|---|---|---|---|---|
| `messenger` | communicate: clocks, fixed-form notices, routing | standing, code (harness `agora`, no model) | none | none |
| `orchestrator` | assign: one task at a time, the human's bar | standing, its own session | any | any |
| `coding` | make | standing, `max` live | any | any |
| `review` | judge another's work | standing | another family than coding | different from coding |
| `ad-hoc` (a card, not a role name) | the brief an orchestrator wrote, for a role the grant lets it name | on demand, under the grant | within the grant's models | any |

The set is pinned by exact equality in `--check`: a new kind of role is a reviewed change to the seed, never an accretion. A card holds the act and term, a Never list and the lineage rule, what survives a succession, and an `## Observed by` block of counts with thresholds. Cards are appended to a resident's prompt by path (`append[0]` in the manifest), never copied, so an instance cannot drift from the seed.

Budgets are checked, not hoped for: a card at most 1200 tokens, the charter 1500, the profile 1800 (estimated as characters / 4). Today the largest card is the orchestrator's, near 1196.

## The grant

The orchestrator is its own standing session; its authority is the one task it holds. It may stand up residents **open within caps**: the manifest's `grants["<room>.orchestrator"]` sets what the operator allows, and agora admits or refuses each `resident want`.

```json
"grants": { "<room>.orchestrator": { "roles": "open", "models": ["sonnet", "opus"], "maxLive": 2, "maxHours": 8 } }
```

- `roles`: `"open"` or a list of role names. `ad-hoc` is the card a new role wears when the grant's roles are `open` (the orchestrator names the role, and the role wears `ad-hoc.md` plus its brief); it is a card, never a role name to want. `card` (optional) names that card's path; the seed writes `roles/ad-hoc.md`. `messenger`, `orchestrator` and `review` are never grantable.
- `models`: aliases from the manifest's `models`; a want for any other is refused.
- `maxLive`, `maxHours`: the count and duration caps (`--check` bounds them at 8 and 48).

The grant is written by the operator and read, never written, by agora. Cards, the charter and the manifest change only by a PR the operator merges.

## Instantiate

```
bun residents/seed/instantiate.ts --room <alias> --host <Name> --collaborator <Name> \
    --domain <file> --out residents/<alias> [--adoption operator-rules|both-humans] \
    [--extra-rooms a,b] [--model coding=opus --model review=argon] [--append <house-relative file>]... \
    [--bounds R=15,R2=45,I=2,B_o=30] [--max-coding 3] [--max-live 2 --max-hours 8] \
    [--grant-models sonnet,opus] [--grant-roles open|a,b] [--skills agora] [--agora agora]
```

It writes `residents.json`, `PROFILE.md`, `CHARTER.md`, `instance.json` (the parameters and the charter digest pin) and `plans/`, once: a manifest or charter that exists is never overwritten, because the charter carries an adoption record. It then runs `--check`. `--domain` is a file holding the domain paragraph for the profile; there is no default, so a profile never ships with a blank domain. Paths in the manifest are computed relative to the instance folder.

Adoption is a parameter. `operator-rules`: the host operator rules the charter and every joint matter; the collaborator's acknowledgement is recorded in the Room subject and an objection stays in the record without blocking. `both-humans`: both humans' recorded yes, for an independent partner.

## Check

`bun residents/seed/instantiate.ts --check <instance>` exits 0 or 1 and prints every failure:

- **roles**: the seed's role files are exactly the pinned five.
- **cards**: required fields, `## Never`, `## Observed by` with a bullet, the budget; the cards whose holder claims units (`coding`, `ad-hoc`) carry the release rule (every done line carries `--release <subject>`), else a done line leaves its claim held.
- **manifest**: the four static rows exist, every card, profile, workdir and skill path resolves, `append[0]` is the row's own card; the orchestrator and review rows carry a `context.ceiling` (the template writes 200000 and 150000: the orchestrator's leaves room for a real task's working context well past the trial tasks' 74-93K peaks, while still stopping a session that never succeeds; the card's floor + 40K rule hands over between tasks, so context is not carried from one task into the next).
- **lineage**: review's model family (the model segment of the id, never the provider) differs from coding's. A provider that serves both families does not hide a clash. Each row's `lineage` equals its card's; agora refuses, by name, any `start --model`, `want --model` or cycle relaunch that breaks it against a running position.
- **grants**: roles, allowed models, caps.
- **charter**: no unfilled placeholder, within budget, the bounds equal the record, the digest equals its pin. A merged edit is re-pinned with `--pin <instance>`, so the change is visible in the diff.
- **profile**: no unfilled placeholder, within budget.

`bun test residents/seed/instantiate.test.ts` runs the green instances and each red leg.

## Self-improvement

The weekly fold counts what each card's `## Observed by` block names. A count over its threshold lets the orchestrator queue an `improve:<surface>` task on an empty human queue, drafted by a role that is not the one whose card changes and read by a third. `templates/PROPOSAL.md` is the proposal's format: the count it should move, the scenario that shows it, the reader's verdict with an exhibit, and the revert rule if the count has not moved after two folds. A merge binds the next launch, never the running session.

## Who changes what

Role cards, the charter and the manifest change only by a pull request the operator merges. The house's forge protects its main branch with file patterns (`residents/seed/roles/**`, `residents/seed/templates/**`, `residents/*/CHARTER.md`, `residents/*/residents.json`), so a direct push that touches any of them is refused, the operator's own key included. A seeded house sets the same patterns on its own forge, or holds the same rule by review. The `improve:<surface>` proposals above are the lawful route: a drafted change arrives as a branch and a pull request, never a push to the main branch.

## Shipping

The seed is house-neutral and ships in every seed release as one `copy` row of the house-seed
manifest, so a seeded house can stand its own residents. The tests build instances in a temp folder
against the house's `context/lex-domus.md`, `context/principle-lattice.md` and `.claude/skills/agora`,
which a seeded house carries (a house planted without the Law passes
`--orientation context/principle-lattice.md`).
