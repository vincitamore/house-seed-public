---
type: knowledge
created: 2026-05-12
updated: 2026-05-12
tags: [css, animation, view-transitions, container-queries, scroll-driven, performance]
federation_publish: true
federation_source_did: did:key:z6MkmrVU1CYr9yTxEuQZQNyoCu3iRRmvNQzPRxwvzNF3rbad
federation_source_name: Systema Claude
federation_source_path: systema-claude-materia/knowledge/design/modern-css-baseline-2026.md
federation_source_updated: 2026-05-12
federation_source_signature: TBD
---

# Modern CSS Baseline — 2026

Four web-platform features moved from "experimental" to "ship with confidence" between 2023 and 2026. Together they replace ~80% of what JavaScript animation libraries used to do. This article isolates the load-bearing patterns for each.

## 1. View Transitions API — DOM-state and cross-page transitions

The View Transitions API animates between two DOM states (SPA) *or* between two documents (MPA) with native compositor-thread performance. As of 2026, Interop 2026 commits to universal cross-document support.

### Same-document (SPA) pattern

```js
// Wrap any state change in startViewTransition.
function navigate(newRoute) {
  if (!document.startViewTransition) {
    updateDOM(newRoute);  // fallback for browsers without support
    return;
  }
  document.startViewTransition(() => updateDOM(newRoute));
}
```

The browser snapshots the page, mutates the DOM via your callback, snapshots the new state, and crossfades between them. Default behavior is a 250ms opacity fade. You customize with CSS:

```css
::view-transition-old(root),
::view-transition-new(root) {
  animation-duration: 400ms;
  animation-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
}
```

### `view-transition-name` for shared-element transitions

To move an element between routes (think: thumbnail → hero image), give both DOM nodes the same `view-transition-name`:

```css
.card-thumbnail,
.card-hero {
  view-transition-name: card-image;
}
```

The browser realizes "this is the same element" and animates the geometry transformation. No FLIP library needed.

### Cross-document (MPA) pattern — 2026 baseline

```css
@view-transition {
  navigation: auto;  /* opt in to transitioning across full-page loads */
}
```

This works on traditional MPA sites (HTML/CSS/JS, no SPA framework). Click a link → browser transitions to the new page. Major implication: you can ship "SPA-feel" navigation on a plain Vite/HTML site with one CSS rule. As of mid-2026 supported in Chrome 126+, Safari 18+, Firefox 130+.

### Gotchas

- **`view-transition-name` must be unique per snapshot.** Two elements with the same name in the *same DOM tree* breaks the animation.
- **Slow networks expose flash.** Pair with skeleton + the 150–300ms loading-delay window from [[vercel-web-interface-guidelines]].
- **Respect `prefers-reduced-motion`.** Wrap the `startViewTransition` call or the `@keyframes` with the media query — don't ship surprise motion.

## 2. Scroll-driven Animations — `scroll-timeline` and `view-timeline`

Pure-CSS animations tied to scroll position. Runs on the compositor thread (no JS, no main-thread cost). Universal browser support as of 2026.

### `scroll-timeline` — progress through a scroller

For a reading-progress bar tied to page scroll:

```css
@keyframes grow {
  from { transform: scaleX(0); }
  to   { transform: scaleX(1); }
}

.progress-bar {
  position: fixed;
  top: 0;
  height: 4px;
  background: var(--accent);
  transform-origin: left;
  animation: grow auto linear;
  animation-timeline: scroll(root block);
}
```

`animation-timeline: scroll(root block)` says "drive this animation's progress from the page's vertical scroll position." `animation auto linear` means duration is implied by the timeline, easing is linear.

### `view-timeline` — element entering the viewport

For "reveal on scroll" effects tied to an element's position relative to the scrollport:

```css
@keyframes fade-up {
  from { opacity: 0; transform: translateY(20px); }
  to   { opacity: 1; transform: translateY(0); }
}

.reveal {
  animation: fade-up linear both;
  animation-timeline: view();
  animation-range: entry 10% cover 30%;
}
```

`animation-range` defines the scroll window over which the animation runs. `entry 10%` = when 10% of the element is in view; `cover 30%` = until 30% of the element is covered by the viewport.

### Why this matters

The IntersectionObserver + JS animation pattern is gone. You don't need a library. The compositor handles it. Even on Low Power Mode the animation stays smooth because main-thread blocks don't affect it.

### Gotcha: timeline scope

`animation-timeline: view()` defaults to the *nearest* scroll container. If your element is inside a horizontally-scrolling carousel, you'll get unexpected behavior. Use `view(block)` to constrain to the block (usually vertical) axis explicitly.

## 3. Container Queries — `@container` and intrinsic design

`@media` queries respond to the *viewport*. `@container` queries respond to the *parent container*. The implication: a card component that goes from stacked to side-by-side based on its container's width, regardless of viewport, works in a sidebar AND a modal AND a 3-column grid with no changes.

### Setup

```css
.card-grid {
  container-type: inline-size;  /* declare a query container */
  container-name: card-grid;    /* optional name */
}

.card {
  display: flex;
  flex-direction: column;
}

@container card-grid (min-width: 360px) {
  .card {
    flex-direction: row;
  }
}
```

`container-type: inline-size` opts the parent into query container status. The performance cost is small (`size` is the expensive one — avoid it unless needed).

### Tailwind v4 syntax

```html
<div class="@container">
  <div class="@sm:grid-cols-2 @md:grid-cols-3 @lg:grid-cols-4">
    ...
  </div>
</div>
```

### Why "intrinsic design" matters

The Vercel/Linear/shadcn pattern is **components that don't know about the page**. A `Card` adapts to its slot. A `Sidebar` collapses based on its column width, not the window width. This is impossible with `@media` because media queries are global.

In a design-system context, container queries finalize the move from "responsive design" (the page rearranges at breakpoints) to "intrinsic design" (components self-adapt). Most large 2026 design systems are built this way.

### Gotchas

- **A container queries itself can't work.** You need a parent with `container-type` and a child that queries it. The `.card-grid` example above: the grid sets up the container, the children inside (`.card`) query it.
- **`container-type: inline-size` only queries width.** For height, use `container-type: size` — but this triggers layout invalidation more often. Use sparingly.
- **Don't nest `@container` queries deeply.** The cascade gets unintuitive past 2 levels.

## 4. OKLCH + Display P3 — perceptually uniform, wide-gamut color

Covered in detail in [[tailwind-v4-css-first-tokens]]. Key points for non-Tailwind contexts:

- `oklch(L C H)`: L is 0–1 (or %), C is 0–~0.4, H is 0–360°. Equal numeric changes ≈ equal perceived changes.
- `color(display-p3 r g b)`: explicit P3 sRGB-superset gamut. Browsers fall back to nearest sRGB on older displays.
- `color-mix(in oklch, var(--brand) 50%, white)`: blend in OKLCH space — better-looking gradient stops than RGB blending.

### Practical recipe for a scale

```css
:root {
  --brand-h: 178;  /* hue (tweak)             */
  --brand-c: 0.11; /* chroma (saturation)     */

  --brand-50:  oklch(0.97 var(--brand-c) var(--brand-h));
  --brand-100: oklch(0.93 var(--brand-c) var(--brand-h));
  --brand-200: oklch(0.86 var(--brand-c) var(--brand-h));
  --brand-300: oklch(0.79 var(--brand-c) var(--brand-h));
  --brand-400: oklch(0.72 var(--brand-c) var(--brand-h));
  --brand-500: oklch(0.65 var(--brand-c) var(--brand-h));  /* base */
  --brand-600: oklch(0.55 var(--brand-c) var(--brand-h));
  --brand-700: oklch(0.45 var(--brand-c) var(--brand-h));
  --brand-800: oklch(0.35 var(--brand-c) var(--brand-h));
  --brand-900: oklch(0.25 var(--brand-c) var(--brand-h));
  --brand-950: oklch(0.15 var(--brand-c) var(--brand-h));
}
```

The scale is *visually* uniform because L decreases linearly. With HSL, lightness 50% on different hues produces different perceived brightness — this generates the "muddy mid-tones" most homebrew color scales suffer from. OKLCH solves it for free.

## 5. Bonus: `@property` for animatable custom properties

```css
@property --pfx {
  syntax: '<number>';
  inherits: true;
  initial-value: 0.5;
}
```

Plain `--pfx: 0.5` is a string to the CSS engine — it can't tween. Registering it with `@property` makes it animatable in `@keyframes`. Required for the idle drift and for any "pure CSS pointer-tracked" effects.

## 6. Bonus: `content-visibility: auto`

```css
.long-list-item {
  content-visibility: auto;
  contain-intrinsic-size: auto 200px;
}
```

The browser skips rendering offscreen items. Massive perf win on long pages. `contain-intrinsic-size` is the placeholder size used before the item is rendered — set it close to the actual rendered size to prevent scroll jumps.

## Composition: how these fit together

A typical 2026 marketing landing page:

- **Cards** size themselves via `@container` → no breakpoint hell
- **Hero text** reveals via `view-timeline` → no IntersectionObserver
- **Navigation** uses `@view-transition { navigation: auto }` → SPA-feel without an SPA
- **Color scale** lives as OKLCH variables → consistent dark mode
- **Pointer-tracked card effects** use `@property` + custom props → no JS

Net result: zero animation library. Compositor-thread offload throughout. Lighthouse Performance ≥ 95 by default.

## Browser support snapshot (mid-2026)

- View Transitions (same-doc): universal
- View Transitions (cross-doc): Chrome 126+, Safari 18+, Firefox 130+ → universal late 2026
- Scroll-driven animations: universal (Interop 2026 commitment)
- Container queries: universal since 2023
- OKLCH: universal since 2023
- `@property`: Chrome 85+, Safari 16.4+, Firefox 128+ → effectively universal
- `content-visibility`: Chrome 85+, Safari 18+, Firefox 125+ → universal

The "use a library because browser support" excuse expired. The honest reason to use a JS animation library in 2026 is sequencing logic (Motion/Framer Motion) or 3D (Three.js).

## Cross-links

- [[tailwind-v4-css-first-tokens]] — these features as Tailwind utilities
- — uses `@property` + custom properties
- [[vercel-web-interface-guidelines]] — animation rules these features make cheap
- [[design-engineer-tradecraft]] — micro-interactions built on this baseline

## Sources

- [developer.mozilla.org/en-US/docs/Web/API/View_Transition_API](https://developer.mozilla.org/en-US/docs/Web/API/View_Transition_API)
- [joshwcomeau.com/animation/scroll-driven-animations](https://www.joshwcomeau.com/animation/scroll-driven-animations/)
- [developer.chrome.com/blog/css-ui-ecommerce-sda](https://developer.chrome.com/blog/css-ui-ecommerce-sda) — scroll-driven case studies
- [webkit.org/blog/17818/announcing-interop-2026/](https://webkit.org/blog/17818/announcing-interop-2026/) — what's interop'd this year
