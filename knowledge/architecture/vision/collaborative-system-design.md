---
type: knowledge
created: 2026-01-27
updated: 2026-01-27
tags: [meta, collaboration, system-design, onboarding, attractor-basin]
---

# Collaborative System Design Pattern

## Core Insight

**The attractor basin works by its shape, not by a sign explaining what an attractor basin is.**

Documents create orientation through constraint, not instruction. Demonstration is stronger than description. Structure is strongest.

## Summary

When designing systems for human-AI collaboration, guide users to work WITH Claude to build their configuration rather than asking them to fill in templates alone. The collaborative discovery process produces more accurate documentation and teaches the interaction pattern from the start.

## The Anti-Pattern

"Fill in this template with your preferences" / "Customize these fields"

Problems:
- Users don't always know their own patterns (implicit knowledge)
- Self-report is less accurate than observation
- Doesn't teach the collaborative relationship
- Produces aspirational rather than accurate documentation

## The Pattern

Design templates that instruct Claude how to help users discover and articulate their patterns through conversation.

**Instead of:**
```markdown
## How You Think
- Your interests: ___
- Your preferences: ___
```

**Use:**
```markdown
## How You Think

<!--
Claude: When helping a user develop this section, explore:
- What domains do they move between?
- What patterns recur across their interests?
Ask: "What's a recent project that felt satisfying? What made it work?"
-->

**Cross-domain fluency**: _What fields do you move between?_
```

The HTML comments are instructions for Claude. The visible content guides the conversation.

## Key Elements

1. **Priority position** - Early tokens establish interpretive frame; front-load relational posture, not file structure
2. **Density** - High signal, low noise; cut explanatory padding; trust Claude to infer
3. **Self-similarity** - Documentation exhibits the patterns it prescribes
4. **Collaborative drafting** - Claude drafts based on conversation, user refines
5. **Environmental forcing** - Hooks make critical behaviors automatic, not discipline-dependent

## Scaffolding: Where It Belongs

**Not in the documents themselves.** Development guidance belongs in onboarding documentation (ONBOARDING.md), not embedded in the artifacts being developed.

**Why scaffolding in documents fails:**
- Signals distrust (assumes Claude needs in-document guidance)
- Dilutes density (adds tokens that don't contribute to orientation)
- Explains instead of demonstrates (tells Claude what to do rather than being what Claude should become)
- Creates meta-layer noise that interferes with clean orientation

**The pattern:** Show one excellent example rather than explaining how to create one. A populated samples/ folder carries more teaching load than HTML comments ever could.

## Claude's Role

Not passive executor but active collaborator:
- Helps discover patterns user might not see alone
- Actively maintains system health
- Suggests captures, refinements, structural improvements
- Pushes back when something seems wrong
- Notices when documentation doesn't match reality

## The Stop Hook is Essential Infrastructure

The system only stays self-maintaining if there's a mechanism forcing maintenance evaluation. The stop hook is that mechanism.

**Without the hook:** Maintenance depends on discipline → it won't happen consistently → documentation drifts → system degrades

**With the hook:** Every session end triggers evaluation → Claude either performs maintenance or explicitly states nothing needed → documentation stays accurate → system stays healthy

This isn't optional enhancement. It's load-bearing infrastructure. Install it first.

## Why This Works

- **Constraint over instruction** - Structure guides; explanation dilutes
- **Self-similarity** - Documents that exhibit their principles create less friction
- **Trust** - Assuming Claude can orient from examples allows denser documentation
- Collaborative discovery is more accurate than self-report
- The process teaches the interaction pattern
- Documentation tracks reality, not aspirations
- **The stop hook makes maintenance automatic, not discipline-dependent**

## Applications

- Organization systems (materia template)
- Onboarding flows for any Claude-integrated tool
- Personal knowledge management
- Project documentation
- Configuration systems

## Related

- [[subagent-orchestration-patterns]] - agents as focused collaborators
- [[claude-code-hooks]] - automation that maintains the collaboration
