---
type: knowledge
created: 2026-05-12
updated: 2026-05-12
tags: [css, design, accessibility, interaction, performance, vercel]
federation_publish: true
federation_source_did: did:key:z6MkmrVU1CYr9yTxEuQZQNyoCu3iRRmvNQzPRxwvzNF3rbad
federation_source_name: Systema Claude
federation_source_path: systema-claude-materia/knowledge/design/vercel-web-interface-guidelines.md
federation_source_updated: 2026-05-12
federation_source_signature: TBD
---

# Vercel Web Interface Guidelines — Distilled Rules

Vercel publishes a canonical web interface ruleset at [vercel.com/design/guidelines](https://vercel.com/design/guidelines). It's a working document maintained by their Design Engineering team, not a marketing page — every rule has a specific reason behind it. This article condenses the *load-bearing* rules with the reasoning. Read the source for full context.

## The eight rules that catch the most bugs

1. **Hit targets ≥ 24px (44px on mobile), even when the visual is smaller.** Expand the clickable area with padding; don't grow the icon. Reason: Fitts' Law + thumb ergonomics. Visual size and target size are decoupled deliberately.

2. **Input font-size ≥ 16px on mobile, or constrain the viewport.** Anything smaller triggers iOS Safari's auto-zoom on focus, which jolts your layout. The 16px floor is not aesthetic — it's a Safari quirk.

3. **Loading-spinner timing has a window.** Show after **150–300ms** of pending state (avoids flash for fast actions); keep visible for **at least 300–500ms** once shown (avoids flicker if the action completes mid-render). Show a spinner *and keep the original label* on buttons.

4. **`prefers-reduced-motion` is mandatory, not a polish item.** Every animation needs a fallback. The Web Interface Guidelines treat this as a baseline, not an enhancement.

5. **Never `transition: all`. List the properties.** `all` animates layout-affecting properties (`width`, `height`, `border-radius` changes) by accident, costs CPU/main-thread, and surfaces reflow bugs late. Always: `transition: opacity 200ms, transform 200ms`.

6. **Prefer CSS > Web Animations API > JS libraries.** Specifically: use `transform` and `opacity` over `width`/`height`/`top`/`left`. The GPU handles transform/opacity on the compositor thread; layout properties trigger main-thread reflow.

7. **Concentric radius:** child `border-radius` must never exceed parent radius; curves should align (parent radius = child radius + padding). A 16px parent with 8px child looks correct; an 8px parent with 16px child looks broken.

8. **Two-layer shadows for depth.** One ambient (large blur, low opacity, no offset) + one direct (small blur, slightly higher opacity, small Y offset) approximates how light works in the real world. A single shadow always reads as fake.

## Typography (the easy-to-skip details that compound)

- **Curly quotes (`"` `"`), not straight (`"`).** Inline; in CSS use `font-feature-settings: "kern", "liga", "calt"` to enable the OpenType features.
- **Tabular nums for any comparable numbers.** `font-variant-numeric: tabular-nums` on tables, pricing, dashboards. Otherwise the 1 and 9 occupy different widths and columns dance.
- **Ellipsis character (`…`), not three periods (`...`).** Same family of decisions: small, consistent, professional.
- **Non-breaking spaces for linked units.** `10&nbsp;MB`, `Vercel&nbsp;SDK`, `Boon&nbsp;Gift&nbsp;Card`. Prevents "10" on one line and "MB" on the next.
- **Optical adjustment ±1px when geometry lies.** Sometimes a circle inside a square *needs* to be 1px off-center to *look* centered. Accept the geometric "wrongness" for visual rightness.

## Form rules with concrete bugs they prevent

- **Don't pre-disable submit buttons.** Allow submission of incomplete forms — *then* show validation feedback adjacent to the failing fields, and focus the first error. Disabling causes "why isn't this clickable?" confusion.
- **Never block typing.** Even if the field is numeric, accept any input and validate on blur or submit. Blocking input violates expectation; validation messages don't.
- **Enter submits when a text input is the only control.** In a textarea, ⌘/⌃+Enter submits, plain Enter creates newlines. Match user expectation across contexts.
- **`autocomplete` and `name` attributes on everything.** Browser autofill is a primary input method; not annotating fields breaks 30+% of mobile flows.
- **Disable spellcheck on emails, codes, usernames** (`spellcheck="false"`). Avoids "this isn't a word" red underlines on legitimate input.
- **Allow pasting one-time codes.** Some apps split OTPs across 6 inputs and prevent paste — terrible UX. One input with `autocomplete="one-time-code"` solves it.

## State (the URL-as-truth principle)

- **Persist state in the URL** so share, refresh, and back/forward all work. Query parameters or `pushState`. Most apps fail this on filter UI, sort columns, and modal open state.
- **Skeletons must mirror final content layout exactly.** If the skeleton is taller than the final state, you cause CLS (cumulative layout shift) when content lands. Build skeleton blocks at the actual sizes.
- **`<title>` reflects current context.** Tab title is your most-visible state surface for users with many tabs open.
- **Destructive actions need confirmation OR undo.** Confirmation interrupts flow; undo with a 5-10s window is usually better.

## Accessibility floor (above legal minimum)

- **`:focus-visible` over `:focus`.** Avoids the "everything is outlined" effect on pointer users while still ringing keyboard users.
- **`:focus-within` on grouped controls.** A search input + clear button + dropdown should ring as a unit, not three separate rings.
- **Native semantics first.** `<button>`, `<a>`, `<label>`, `<table>` before any ARIA. ARIA is a patch for when you genuinely can't use native — not a starting point.
- **Skip to content link.** First focusable element on the page, hidden until focused, jumps to main content. Required for keyboard nav on long pages.
- **Icons need text labels.** Either visible or via `aria-label`. Never icon-only without context.
- **Color is not the only signal.** Red error states need a text label or icon too — color-blind users get nothing otherwise.
- **APCA over WCAG 2 for contrast.** WCAG 2's algorithm is perceptually wrong in known ways (dark mode worst); APCA models actual readability. Both pass = certain pass; APCA-only-pass is usually fine.

## Performance (the bug-and-budget rules)

- **POST/PATCH/DELETE complete in < 500ms.** Anything slower needs a loading state and offline-tolerant UX. If you can't meet this consistently, optimistic updates + reconciliation is the pattern.
- **Test with iOS Low Power Mode.** Throttles CPU + reduces frame rate. Surfaces bottlenecks that don't show on desktop Chrome.
- **Preload only above-the-fold images.** Lazy-load everything else with `loading="lazy"`. Set explicit `width`/`height` to prevent CLS.
- **Font subsetting + `unicode-range`.** Latin-1 subset is ~20KB vs 200KB+ for full coverage. Variable axes: only load weights you use.
- **`content-visibility: auto` on long lists** that aren't immediately visible. Browser skips render until they're in viewport.
- **Web Workers for expensive computation.** Anything > 16ms on main thread drops a frame.

## Dark mode + theme

- **`<meta name="theme-color">` matches background.** Otherwise mobile browser chrome (URL bar, system UI) clashes with your background color. Use two metas with `media="(prefers-color-scheme: ...)"` for both modes.
- **`color-scheme: dark` on `<html>`.** Tells the browser to render native UI (scrollbars, form controls, autofill backgrounds) in dark mode. Without it: light scrollbars on dark backgrounds.

## Animation specifics

- **Animations respond to user input.** Idle animations are decoration; user-driven animations are feedback. Prioritize the latter.
- **Animations must be interruptible.** If the user moves before the animation finishes, redirect mid-flight rather than queuing.
- **Animations serve clarity.** "Where did that element go?" / "what just changed?" — answer it visually, don't add motion as decoration.
- **`translateZ(0)` or `will-change: transform`** to promote to a compositor layer. Use sparingly; over-promoting costs memory.
- **Animate the wrapper, not the text.** Scaling text mid-animation triggers font smoothing recomputation = flicker. Wrap and scale the box.

## Voice (Vercel-specific but generalizable)

- **Active voice, second person.** "Install the CLI" not "The CLI will be installed."
- **Title Case for headings/buttons in product** (Chicago style); sentence case for marketing pages.
- **"Don't just state what went wrong — tell the user how to fix it."** Every error message must have a verb the user can act on.
- **Currency consistency.** Either 0 decimals or 2 decimals throughout a context — never both. `$20` and `$20.00` shouldn't appear adjacent.

## Cross-links

- [[design-engineer-tradecraft]] — micro-interaction principles that build on this baseline
- [[modern-css-baseline-2026]] — the new CSS primitives that make many of these rules cheaper to implement
- [[tailwind-v4-css-first-tokens]] — token system that codifies these decisions
- [[shadcn-radix-headless-composition]] — components that already follow these rules out of the box
- — this cluster's index

## Source

[vercel.com/design/guidelines](https://vercel.com/design/guidelines) — read the original. It's longer, more specific, and worth bookmarking. Maintained by Vercel's Design Engineering team (Rauno Freiberg et al.) and updated as web platform features mature.
