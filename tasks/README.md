---
type: index
created: 2026-02-02
updated: 2026-07-07
---
# Tasks

Task management with semantic status tracking. Frontmatter is the single source of truth.

## Status Taxonomy

| Status | Meaning | Folder |
|--------|---------|--------|
| `active` | Current focus, can proceed | `tasks/` |
| `blocked` | Has external dependency blocker | `tasks/` |
| `review` | Needs decision/input to proceed | `tasks/review/` |
| `backlog` | Committed work, not prioritized | `tasks/backlog/` |
| `incubating` | Speculative, exploring viability | `tasks/incubating/` |
| `paused` | Deliberately shelved, will resume | `tasks/paused/` |
| `complete` | Done | `tasks/completed/` |

### Key Distinctions

- **blocked vs review**: `blocked` = waiting on external dependency (person, system, other task); `review` = needs *our* decision before proceeding
- **backlog vs incubating**: `backlog` = will do this work; `incubating` = *might* do this work
- **paused vs backlog**: `paused` = was active, deliberately stepped away; `backlog` = never started as priority work

### `blocked-on` Taxonomy (structured classifier, added 2026-05-11)

Optional field alongside free-text `blocked-by`, for `blocked` status:

| Value | Meaning |
|-------|---------|
| `decision` | Waiting on operator judgment to unblock |
| `peer` | Waiting on a federation peer's countersignature / implementation / response |
| `corpus` | Waiting on data collection / measurement run / benchmark to complete |
| `hardware` | Waiting on physical access, install window, equipment ship date |
| `external` | Waiting on a third party (vendor, API maintainer, regulatory) outside operator's reach |

## State Machine

```
┌─────────────┐
│ incubating  │──── validated ───→┌─────────┐
│ (exploring) │                   │ backlog │
└──────┬──────┘                   │ (queue) │
       │                          └────┬────┘
       │ rejected                      │ prioritized
       ▼                               ▼
┌─────────────┐               ┌────────────┐
│  (deleted)  │               │   active   │◄────────┐
└─────────────┘               │ (working)  │         │
                              └─────┬──────┘         │
                    ┌───────────────┼───────────────┐│
                    │               │               ││
              needs decision   has blocker    step away
                    │               │               ││
                    ▼               ▼               ▼│
              ┌──────────┐   ┌─────────┐     ┌────────┐
              │  review  │   │ blocked │     │ paused │
              │(deciding)│   │(waiting)│     │(shelved)│
              └────┬─────┘   └────┬────┘     └───┬────┘
                   │              │              │
                   └──────────────┴──────────────┘
                              │ resolved
                              ▼
                        ┌──────────┐
                        │ complete │
                        │  (done)  │
                        └──────────┘
```

## Frontmatter Schema

```yaml
---
type: task
status: active | blocked | review | backlog | incubating | paused | complete
created: 2026-01-26
completed: null          # date when done (for complete status)
tags: []
blocked-by: []           # free-text who/what is blocking (for blocked status)
blocked-on: null          # optional structured classifier: decision | peer | corpus | hardware | external
review-needed: ""        # what decision is needed (for review status)
paused: null              # date paused, when status: paused
paused-reason: null       # why, when status: paused
trigger-to-unpause: null  # named falsifiable trigger, when status: paused
incubating: null          # date moved to incubating
incubating-reason: null
---
```

### Required Fields

- `type: task`
- `status`: one of the valid status values
- `created`: date created

### Status-Specific Fields

- **blocked**: should have `blocked-by` (free-text) and may have `blocked-on` (taxonomy classifier, see above)
- **review**: should have `review-needed` explaining the decision needed
- **complete**: should have `completed` date
- **paused**: should have `paused`, `paused-reason`, and `trigger-to-unpause`
- **incubating**: should have `incubating` and `incubating-reason`

## Folder Structure

```
tasks/
├── README.md           # This file
├── *.md                # active, blocked (current work)
├── review/             # Needs decision/input
├── backlog/            # Committed but not prioritized
├── incubating/         # Speculative, exploring
├── paused/             # Deliberately shelved
└── completed/          # Done
```

**Rule**: Folder must match status category. Enforced by `regula lint`.

## Working with Tasks

### Creating Tasks

Use the `regula` CLI (handles frontmatter + folder placement automatically):
```
regula task create <title> [--status ...] [--tags ...]
```

Or create manually with proper frontmatter.

### Status Transitions

| From | To | Trigger |
|------|-----|---------|
| incubating | backlog | Validated as worth doing |
| incubating | (delete) | Determined not worth pursuing |
| backlog | active | Prioritized for current work |
| active | blocked | External dependency identified |
| active | review | Decision needed before proceeding |
| active | paused | Deliberately stepping away |
| active | complete | Work finished |
| blocked | active | Blocker resolved |
| review | active | Decision made |
| paused | active | Resuming work |

### Filtering Tasks

By status in Obsidian (Dataview):
```dataview
TABLE status, tags
FROM "tasks"
WHERE status = "active"
```

By status via the `regula` CLI:
```
regula task list --status review
```

## Related

- [[CLAUDE.md]] - Frontmatter schema reference
- [[skill://regula]] - Organization & continuity CLI operating discipline
