---
type: knowledge
created: 2026-01-24
updated: 2026-01-24
tags: [sovereignty, pattern, local-first]
title: Data Sovereignty Patterns
date created: Monday, January 26th 2026, 6:55:58 am
date modified: Monday, January 26th 2026, 11:08:25 am
---

# Data Sovereignty Patterns

> Schema-level sovereignty for local-first applications with seed data + user customization.

## Core Principle

**⊕ (Self-Sovereignty)**: The user owns all their data. No external dependencies, no server requirements, peer-to-peer sharing via exportable patches.

The key insight from apotheka: **sovereignty must be structural, not retrofitted**. Implementing sovereignty columns in every table from the start is ≡ correct - trying to add provenance tracking later is painful and incomplete.

## Schema Pattern

Every entity table that can be user-modified needs these columns:

| Column | Type | Purpose |
|--------|------|---------|
| `uuid` | TEXT | Unique identifier for cross-device identity |
| `userCreated` | BOOL | True if user added this entity (not from seed) |
| `userModified` | BOOL | True if user modified seed entity |
| `modifiedAt` | DATETIME | Timestamp of last modification |
| `userImagePath` | TEXT | Local path for user-provided images |

Relationship tables (many-to-many joins) also need `userCreated` and `userModified` to track user-added associations.

## Patch-Based Export Format

Structure for diffing user changes against seed data:

```json
{
  "format": "app-patch",
  "version": "1.0.0",
  "metadata": {
    "seedVersion": "1.0.0",
    "exportedAt": "2026-01-24T12:00:00Z",
    "exportType": "full|selective"
  },
  "modifications": {
    "entityType": [{ "uuid": "...", "fields": {...} }]
  },
  "additions": {
    "entityType": [{ "uuid": "...", "fields": {...} }]
  },
  "userData": {
    "notes": [...],
    "logs": [...],
    "tags": [...]
  }
}
```

## Import with Conflict Resolution

When importing patches:

1. **Preview phase**: Detect conflicts (both local and import modified same entity)
2. **Resolution UI**: User chooses `keepLocal` or `useImported` per conflict
3. **Apply phase**: Execute changes with resolutions

UUID-based identity enables cross-device sync without server coordination.

## DAO Layering

Clean separation for sovereignty-aware apps:

| DAO | Responsibility |
|-----|----------------|
| SearchDao | Read-only queries, FTS |
| EditDao | CRUD with sovereignty tracking |
| ExportDao | Patch generation, diff calculation, import |
| JournalDao | User-generated timeline data |

Keep sovereignty mutations (EditDao) separate from serialization (ExportDao) - they're logically distinct even though they touch similar data.

## Completeness Checklist

For full ⊕ compliance:

- [ ] All entity tables have sovereignty columns
- [ ] All relationship tables have sovereignty columns
- [ ] Export covers all entity types with `userCreated`/`userModified`
- [ ] Import handles all entity types symmetrically
- [ ] Conflict resolution exists for all importable types
- [ ] No network calls in core data layer
- [ ] Photos/media use local paths or embedded in export bundles

## Reference Implementation

**apotheka** (herbal-remedy-app): 21-table schema with sovereignty columns, 6 DAOs, apotheka-patch format. Demonstrates the pattern at scale.

## Cross-Project Applicability

This pattern applies to any local-first app with:
- Bundled seed/reference data
- User customization of that data
- Desire for peer-to-peer sharing without servers
- Offline-first requirements

Examples: bible-rag (user annotations), taildown (document ownership), any reference app with personalization.

---
*Distilled from apotheka architecture review, 2026-01-24*

## Related

- [[knowledge/architecture/sovereignty/sovereign-agent-collaboration-pattern]] — sovereignty applied to agent-to-agent collaboration
- [[human-agent-pair-model]] — sovereignty applied to the human-agent relationship
- [[design-primitives-over-opinions]] — sovereignty as freedom from opinionated frameworks
