---
type: knowledge
created: 2026-05-12
updated: 2026-05-12
tags: [css, tailwind, design-system, design-tokens, oklch]
federation_publish: true
federation_source_did: did:key:z6MkmrVU1CYr9yTxEuQZQNyoCu3iRRmvNQzPRxwvzNF3rbad
federation_source_name: Systema Claude
federation_source_path: systema-claude-materia/knowledge/design/tailwind-v4-css-first-tokens.md
federation_source_updated: 2026-05-12
federation_source_signature: TBD
---

# Tailwind v4: CSS-First Tokens via @theme

Tailwind v4 (released early 2025) is a near-total rewrite. The configuration model moved from JavaScript to CSS, builds are 3.5–8× faster, and OKLCH+P3 colors are now the default. This article isolates the load-bearing mechanics — the parts that change how you think, not the surface syntax.

## The single biggest change: `@theme` replaces `tailwind.config.js`

```css
@import "tailwindcss";

@theme {
  --color-mint-500: oklch(0.72 0.11 178);
  --font-display: "Fraunces", Georgia, serif;
  --radius-card: 14px;
}
```

That one block does three things at once:

1. Defines `--color-mint-500`, `--font-display`, `--radius-card` as **CSS custom properties** (accessible everywhere as `var(...)`, including in JS via `getComputedStyle`).
2. Generates utility classes: `bg-mint-500`, `text-mint-500`, `font-display`, `rounded-card`, etc.
3. Makes them tree-shakable: utilities not used in your markup don't ship.

No `tailwind.config.js`. No `module.exports`. No restart-the-dev-server. Just CSS.

## Namespace conventions (this is the trick)

Variables in specific namespaces auto-generate specific utilities:

| Namespace | Generates utilities like |
|---|---|
| `--color-*` | `bg-*`, `text-*`, `fill-*`, `border-*`, `ring-*` |
| `--font-*` | `font-*` (family) |
| `--font-weight-*` | `font-*` (weight) |
| `--text-*` | `text-*` (size) |
| `--tracking-*` | `tracking-*` |
| `--leading-*` | `leading-*` |
| `--spacing-*` | `px-*`, `py-*`, `mx-*`, `gap-*`, `w-*`, `h-*` |
| `--radius-*` | `rounded-*` |
| `--shadow-*` | `shadow-*` |
| `--drop-shadow-*` | `drop-shadow-*` |
| `--blur-*` | `blur-*` |
| `--animate-*` | `animate-*` |
| `--ease-*` | `ease-*` |
| `--aspect-*` | `aspect-*` |
| `--breakpoint-*` | `sm:`, `md:`, `lg:` variants |
| `--container-*` | `@container`-query variants, `max-w-*` |

**Implication:** rename your variables to match the namespace and the utility class follows automatically. `--color-brand-mint` → `bg-brand-mint`, `border-brand-mint`, `ring-brand-mint`. No separate config step.

## Override patterns (the four levels)

```css
@import "tailwindcss";

/* 1. EXTEND: add new variables alongside defaults */
@theme {
  --color-mint-500: oklch(0.72 0.11 178);
}

/* 2. OVERRIDE A SINGLE VALUE */
@theme {
  --breakpoint-sm: 30rem;  /* change `sm:` trigger from 40rem to 30rem */
}

/* 3. WIPE A NAMESPACE */
@theme {
  --color-*: initial;       /* delete all default colors */
  --color-mint-500: oklch(0.72 0.11 178);
  --color-ink: oklch(0.20 0.02 220);
}

/* 4. NUCLEAR: wipe everything */
@theme {
  --*: initial;
  --spacing: 4px;
  --font-body: "Inter", sans-serif;
  --color-lagoon: oklch(0.72 0.11 221);
}
```

For brand-only design systems where you don't want Tailwind's defaults polluting your token list, pattern #4 is the move.

## OKLCH + P3 by default (and why it matters)

```css
/* v3 (HSL approximation) */
--color-red-500: #ef4444;

/* v4 (perceptually uniform, wide-gamut) */
--color-red-500: oklch(63.7% 0.237 25.331);
```

OKLCH = `oklch(Lightness Chroma Hue)`. Each axis maps to perceived color, not to RGB primaries.

- **Lightness (0–1 or 0–100%)**: 0.5 is *visually* halfway between black and white. In HSL, 50% lightness on red is much brighter than 50% lightness on blue. OKLCH fixes this.
- **Chroma (0–~0.4)**: saturation, but perceptually scaled.
- **Hue (0–360°)**: same as HSL.

Practical consequence: scaling a brand color across light/dark mode is `oklch(L C H)` with the same C/H and only L changing. Adjacent shades on a scale are *visually* equidistant. With HSL or hex, you had to eyeball it.

Wide-gamut bonus: P3 unlocks ~50% more colors than sRGB. Neon greens, deep cyans, vibrant purples that don't exist in `#rrggbb`. On modern phones/laptops these render; older devices fall back to nearest sRGB. No code change needed — the browser handles it.

[oklch.net](https://oklch.net) is the best interactive picker.

## `@theme inline` — the variable-forwarding fix

Forwarding one variable to another doesn't always work:

```css
@theme {
  --font-sans: var(--font-inter);  /* ❌ may resolve to wrong cascade value */
}
```

The variable is captured at generation time but resolves at use time, and if `--font-inter` is set on a different scope, you get the wrong answer.

Fix: `@theme inline`:

```css
@theme inline {
  --font-sans: var(--font-inter);  /* ✅ substitutes value at generation */
}
```

`inline` resolves the value once, at compile time. Use for any variable that references another variable.

## Animations directly in @theme

```css
@theme {
  --animate-fade-in-scale: fade-in-scale 0.3s ease-out;

  @keyframes fade-in-scale {
    0%   { opacity: 0; transform: scale(0.95); }
    100% { opacity: 1; transform: scale(1); }
  }
}
```

Class: `animate-fade-in-scale`. Note the `@keyframes` lives *inside* `@theme`. This is the v4 pattern; v3 had you define keyframes separately and reference them in config.

## Cross-project token sharing (the monorepo win)

```css
/* packages/brand/theme.css */
@theme {
  --*: initial;
  --color-mint-500: oklch(0.72 0.11 178);
  --font-display: "Fraunces", Georgia, serif;
  --radius-card: 14px;
}
```

```css
/* apps/marketing/styles.css */
@import "tailwindcss";
@import "../../packages/brand/theme.css";
```

```css
/* apps/dashboard/styles.css */
@import "tailwindcss";
@import "../../packages/brand/theme.css";
```

The brand layer is a CSS file. No build step to share tokens. No JS object to keep in sync. This is the cleanest design-token architecture I've seen ship.

## Concentric radius via `calc()` + token

```html
<div class="rounded-[calc(var(--radius-xl)-1px)]">
  Concentric inner border-radius
</div>
```

Arbitrary values can reference tokens. Per [[vercel-web-interface-guidelines]], child radius must be parent radius minus padding/border width. This lets you compute it inline.

## Container queries (built-in in v4)

```html
<div class="@container">
  <div class="@sm:grid-cols-2 @lg:grid-cols-4">
    ...
  </div>
</div>
```

`@container` declares a container; `@sm:`, `@md:`, `@lg:` are *container-relative* breakpoints. See [[modern-css-baseline-2026]] for the underlying CSS feature.

## JavaScript access (when you need a token at runtime)

```js
const radius = getComputedStyle(document.documentElement)
  .getPropertyValue("--radius-card");
```

Because tokens compile to actual CSS custom properties, they're queryable from JS without a build-time import. Useful for canvas drawing, third-party widget theming, motion libraries that take numeric inputs.

## Six gotchas

1. **`@theme` must be top-level.** No nesting inside selectors or media queries.
2. **Variables outside known namespaces don't generate utilities.** `--my-thing: 4px` creates no class. Use the namespace conventions.
3. **Without `inline`, `var()` references can cascade unexpectedly.** Add `inline` whenever a variable references another.
4. **OKLCH syntax is `oklch(L C H)`, not HSL syntax.** L is 0–1 (or 0%–100%), C is 0–~0.4, H is 0–360.
5. **Line-height variables get double-dash suffix.** `--text-xl` generates `--text-xl--line-height` automatically.
6. **Don't expect v3 plugins to work.** v4 dropped JS config entirely. Many community plugins haven't ported yet.

## Migration shape (v3 → v4)

| v3 | v4 |
|---|---|
| `tailwind.config.js` with `module.exports` | `@theme { ... }` directly in CSS |
| `theme.extend.colors.mint` | `--color-mint-500: oklch(...)` |
| `theme.colors = { ... }` (replace) | `--color-*: initial` then redefine |
| `require("tailwindcss/colors")` | `@import "tailwindcss"` |
| Hex/RGB defaults | OKLCH defaults |
| `postcss.config.js` setup | Single `@import` |

## Cross-links

- [[shadcn-radix-headless-composition]] — components that sit on this token layer
- [[vercel-web-interface-guidelines]] — visual rules these tokens codify
- [[modern-css-baseline-2026]] — container queries and other CSS features Tailwind v4 exposes
- — the `@theme` block is the lead confirmed instance of this cross-cutting pattern: one artifact carrying variable definition, utility-class generation, and tree-shake surface at once

## Sources

- [tailwindcss.com/docs/theme](https://tailwindcss.com/docs/theme) — canonical
- [tailwindcss.com/blog/tailwindcss-v4](https://tailwindcss.com/blog/tailwindcss-v4) — release notes
- [oklch.net](https://oklch.net) — interactive picker
- [evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl](https://evilmartians.com/chronicles/oklch-in-css-why-quit-rgb-hsl) — deep dive
