---
type: knowledge
created: 2026-05-12
updated: 2026-05-12
tags: [design, interaction, animation, ux, design-engineering, vercel, linear]
federation_publish: true
federation_source_did: did:key:z6MkmrVU1CYr9yTxEuQZQNyoCu3iRRmvNQzPRxwvzNF3rbad
federation_source_name: Systema Claude
federation_source_path: systema-claude-materia/knowledge/design/design-engineer-tradecraft.md
federation_source_updated: 2026-05-12
federation_source_signature: TBD
---

# Design Engineer Tradecraft — Rauno's Eight Principles

The "design engineer" role at Vercel/Linear sits between visual design and frontend engineering. The defining quality is *polish at the interaction layer*: how things move, how they respond, what they communicate while loading. The most legible source for the discipline is Rauno Freiberg's [Devouring Details](https://devouringdetails.com) — an interactive reference manual with 20 chapters and downloadable React components.

This article distills the eight principles into action.

## 1. Infer intent before requiring instruction

Don't make the user state things the interface could deduce.

**Examples:**
- A search input that auto-focuses when the user starts typing a letter anywhere on the page (Notion, Linear, GitHub).
- A drag handle that becomes a resize cursor *only* when within 4–8px of the edge — implicit affordance.
- "Open in new tab" inferred from cmd-click, not a dropdown.
- Form field that knows whether you're entering a phone number or email from the first three characters.

The principle: *the interface knows what you probably want; default to that, and provide an explicit override for when it's wrong.*

## 2. Interaction metaphors should map to physical experience

The best digital interactions feel like manipulating an object that exists in space.

**Examples:**
- Pull-to-refresh = a rubber band you stretch. The release returns it. The further you pull, the harder it resists.
- A drawer that drags up from the bottom (Vaul's pattern) feels right because drawers in real life work that way.
- A card flip on hover — only "right" if the rotation axis matches the gesture. Hover on the right edge → rotate around the left edge.

When users say "this feels intuitive," they usually mean "the metaphor maps to something I already know." When they can't articulate why something feels wrong: the metaphor is broken.

## 3. Ergonomic interactions respect the body

Mouse and touch hands are not equal. Keyboard navigation is not optional.

**Examples:**
- Menus that open downward by default but flip up when near the bottom edge of the viewport (don't make the user mouse off-screen).
- Bottom navigation on mobile, top navigation on desktop — thumb reach matters.
- Cmd-K for command palette — keyboards are faster than mice for navigation past a certain task complexity.
- Hit targets that expand on hover to make adjacent buttons easier to click (the Fitts' Law special).

This is the principle the [[vercel-web-interface-guidelines]] hit-target rules codify (24px minimum, 44px on mobile).

## 4. Simulating physics — even cheap simulation reads as quality

A button that scales 0.98 on press feels better than no animation. A button with spring-physics scale-and-overshoot feels *premium*. The difference is ~20 lines of code.

**Examples:**
- Spring animations (overshoot + settle) > linear easing for state changes.
- Mass-and-velocity drag interactions (Vaul drawer continues briefly after release based on swipe velocity).
- Inertial scroll on touch — built into the platform, but you have to NOT prevent it.
- Card stack interactions where the back card peeks based on the front card's drag position.

The cheap version: `transition: transform 200ms cubic-bezier(0.16, 1, 0.3, 1)` — a slight overshoot built into the curve. The premium version: actual spring physics via Motion (Framer Motion) or hand-rolled requestAnimationFrame.

## 5. Motion choreography — animation has narrative

Multiple animations should sequence, not collide.

**Examples:**
- A modal opens: overlay fades in (150ms), then dialog scales up (200ms, 50ms delay). Not simultaneous — the overlay establishes the spatial frame *first*.
- A page reveal: container fades up (300ms), then text within fades up (200ms, staggered 50ms per line). The hierarchy becomes spatial.
- A delete confirmation: the row turns red and shrinks (250ms), the surrounding rows fall into place (200ms, 100ms delay). Cause precedes effect.

The principle: *animations are sentences, not interjections.* They have subject-verb-object structure: what changed, how it changed, what happened next.

Tooling: `animation-delay`, `animation-timeline`, FLIP technique. Use the [[modern-css-baseline-2026]] scroll-driven animations to choreograph based on viewport position.

## 6. Responsive interfaces — to *input*, not just *viewport*

"Responsive design" usually means width breakpoints. The deeper meaning: *the interface responds to whatever the user is doing right now*.

**Examples:**
- A button that shows a loading spinner *and* keeps its original label (from [[vercel-web-interface-guidelines]]).
- Optimistic updates: the row appears in the list immediately on submit; if the network call fails, it reverts with an explanation.
- Cursor changes that telegraph what's clickable, draggable, resizable.
- Hover states that fade in (100ms) but fade out fast (50ms) — feels responsive without lingering.

The principle: *every user action should produce visible feedback within 100ms, ideally immediately.* Slower than that and the user re-clicks.

## 7. Contained gestures — every interaction has a scope

A drag inside a list should not interfere with a drag-to-refresh on the page. A swipe to dismiss a card should not swipe the whole stack. A scroll inside a modal should not scroll the body behind it (this is what `overscroll-behavior: contain` solves).

**Examples:**
- `overscroll-behavior: contain` on scrollable regions inside modals.
- `pointer-events: none` on decorative overlays so they don't intercept clicks.
- Stopping event propagation when a child handles an event the parent also listens for.
- Focus traps inside dialogs (Radix handles this).

The principle: *interactions should have a clear "subject" — what they're affecting. If the subject is ambiguous, the user feels the interface is fighting them.*

## 8. Drawing inspiration — from outside software

The interesting interaction patterns are rarely from other apps. They're from physical products, video games, mechanical interfaces, vehicles.

**Examples Rauno cites:**
- A camera shutter — fast, decisive, single-purpose. Translate to: a "send" button that visibly fires.
- Vinyl record needles — physical contact required to play. Translate to: a "press and hold" interaction for destructive actions.
- A car turn signal — clicks, then sustains, then auto-cancels. Translate to: ephemeral notifications with predictable lifecycles.

The principle: *if every app you see looks the same, copy from outside the medium.*

## The principles in practice: a checklist for a polished interaction

When you're building or reviewing an interaction, ask:

- [ ] Is the user's intent inferred where possible, or does it require explicit instruction?
- [ ] Does the metaphor map to something physical or familiar?
- [ ] Does it work for keyboard-only users? Touch? One-handed?
- [ ] Does motion respond to the user's velocity, not just trigger on/off?
- [ ] If there are multiple animations, do they sequence in narrative order?
- [ ] Does the user get feedback within 100ms of every action?
- [ ] Is the gesture's scope clear (what does this affect)?
- [ ] Is there a non-software inspiration that could improve it?

## The wider canon

These names ship the patterns this article describes:

- **Rauno Freiberg** ([raunofreiberg.com](https://raunofreiberg.com), Vercel, [Devouring Details](https://devouringdetails.com)) — interaction design, motion choreography. Created the Vercel Ship conference site's ray-marching prism gradient.
- **Paco Coursey** ([paco.me](https://paco.me), Linear, ex-Vercel) — creator of [cmdk](https://cmdk.paco.me), [vaul](https://vaul.emilkowal.ski/), [sonner](https://sonner.emilkowal.ski/). The "Linear feel" component vocabulary.
- **Emil Kowalski** ([emilkowal.ski](https://emilkowal.ski)) — animations, micro-interaction details. Maintains vaul and sonner.
- **Maggie Appleton** ([maggieappleton.com](https://maggieappleton.com/design-engineers)) — taxonomy of the "design engineer" role; readable index of who's in the field.
- **Linear's design team** (linear.app/blog) — public-facing writing on the interaction patterns that define the product.

Following any of these on social media is one of the cheapest ways to see new techniques as they emerge.

## What about hand-rolling vs. libraries?

For the eight principles above, a *small* dependency is usually right:

| Use case | Recommendation |
|---|---|
| Spring physics for hover/press/drag | [Motion](https://motion.dev) (renamed Framer Motion) — ~30KB, the lingua franca |
| Drawer (bottom-sheet) | [Vaul](https://vaul.emilkowal.ski/) — Paco's pattern, hard to beat |
| Command palette (Cmd-K) | [cmdk](https://cmdk.paco.me) — same lineage |
| Toast notifications | [Sonner](https://sonner.emilkowal.ski/) — same lineage |
| Page transitions | View Transitions API (see [[modern-css-baseline-2026]]) — no library |
| Scroll-tied animations | Scroll-driven CSS — no library |
| Pointer-tracked effects | `@property` + custom props — no library |

The pattern: *use a library for sequencing logic; use the platform for the actual animation.*

## Cross-links

- [[vercel-web-interface-guidelines]] — the rules these principles operate within
- [[shadcn-radix-headless-composition]] — components that already follow these (cmdk, vaul, sonner all in the ecosystem)
- [[modern-css-baseline-2026]] — platform features that make hand-rolling cheap
- — concrete application of physics-simulating pointer interaction

## Sources

- [devouringdetails.com](https://devouringdetails.com) — Rauno's interactive reference (the primary source for this article)
- [raunofreiberg.com](https://raunofreiberg.com) — blog and portfolio
- [paco.me](https://paco.me) — Paco Coursey
- [maggieappleton.com/design-engineers](https://maggieappleton.com/design-engineers) — design engineer index
- [vercel.com/blog/design-engineering-at-vercel](https://vercel.com/blog/design-engineering-at-vercel) — the role description
