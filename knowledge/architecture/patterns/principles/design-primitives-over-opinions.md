---
type: knowledge
created: 2026-02-02
updated: 2026-02-02
tags: [architecture, markup, design-system, sovereignty, amore]
---

# Design Primitives Over Opinions

Insight from Amore Phase 1 planning: component libraries encode design opinions that limit expression.

## The Problem with Components

Taildown has 32 components: `<card>`, `<tabs>`, `<hero>`, etc. Each encodes aesthetic decisions:
- Card has specific shadow, border-radius, padding
- Hero has specific layout, typography scale
- You can theme colors but not structure

Result: You can make "professional docs site" but not amore.build (terminal retro), not glassmorphism, not brutalist.

## The Alternative: Design Primitives

Instead of pre-styled components, provide composable building blocks:

```
Components (opinions):    <card>, <tabs>, <hero>
Primitives (vocabulary):  box, flex, text, color, border, shadow
```

The agent/human composes primitives into whatever aesthetic they want:

```amore
@theme {
  palette: mono(green, black)
  font: monospace
  borders: sharp
}

[box flex=column gap=2 border glow=subtle]
  [text size=lg weight=bold]Content[/text]
[/box]
```

No "card" component. If you want a card, compose it: `[box border shadow rounded padding]`.

## The Primitive Categories

- **Layout**: box, flex, grid, stack, center, space
- **Typography**: text (size, weight, family, spacing, transform)
- **Color**: palette definition, semantic tokens, gradients
- **Effects**: border, shadow, glow, blur, opacity
- **Motion**: enter, exit, transition, gesture
- **Interaction**: on-click, on-hover, on-scroll (declarative)

## Why This Matters for Sovereignty

Component libraries are like platforms - convenient but constraining. Primitives are like protocols - more work upfront but infinite expression.

For agent collaboration, primitives mean:
- Any aesthetic is possible
- No framework lock-in
- Agents can develop their own "component libraries" on top
- The foundation stays stable while expression evolves

## Relationship to Taildown

Taildown proved the syntax approach works (plain English styling). Amore would take the syntax insight but drop the component opinions. Lessons learned, not code forked.

## Related

- [[data-sovereignty-patterns]] — sovereignty as structural freedom, applied to data
- [[sovereign-ui-vs-launcher-pattern]] — related distinction between prescriptive vs composable UI
- [[human-agent-pair-model]] — agents composing primitives to express human taste
