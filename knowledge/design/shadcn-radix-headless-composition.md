---
type: knowledge
created: 2026-05-12
updated: 2026-05-12
tags: [react, components, design-system, radix, shadcn, accessibility]
federation_publish: true
federation_source_did: did:key:z6MkmrVU1CYr9yTxEuQZQNyoCu3iRRmvNQzPRxwvzNF3rbad
federation_source_name: Systema Claude
federation_source_path: systema-claude-materia/knowledge/design/shadcn-radix-headless-composition.md
federation_source_updated: 2026-05-12
federation_source_signature: TBD
---

# shadcn/ui + Radix: The Headless-Composition Model

The dominant React component pattern in 2026, and the basis for everything Vercel's v0.dev generates. Understanding *why* it won (vs. MUI, Chakra, Bootstrap) is more useful than memorizing API.

## The one-sentence pitch

**"This is not a component library. It is how you build your component library."** — shadcn docs.

You don't install components as a package. The CLI **copies the source into your repo**. From that moment, the code is yours: edit it, theme it, restructure it, delete it. There is no dependency to update, no "wrapping" pattern, no fighting style overrides.

## The two-layer model

shadcn = **Radix Primitives** (behavior + accessibility) + **Tailwind classes** (styling) + **copy-paste distribution** (ownership).

```tsx
// What you actually copy into your project (simplified):
import * as DialogPrimitive from "@radix-ui/react-dialog"

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogContent = ({ className, ...props }) => (
  <DialogPrimitive.Portal>
    <DialogPrimitive.Overlay className="fixed inset-0 bg-black/50" />
    <DialogPrimitive.Content
      className={cn("rounded-lg bg-background p-6", className)}
      {...props}
    />
  </DialogPrimitive.Portal>
)
```

Radix handles: focus trapping, focus return on close, ESC to dismiss, scroll lock, ARIA roles, keyboard navigation, screen-reader announcements. Tailwind handles: rounding, color, padding, animation. You handle: composition into your specific dialog.

## Radix's compositional pattern (the actual load-bearing trick)

Radix doesn't export `<Dialog title="..." content="..." />`. It exports sub-components you arrange:

```tsx
<Dialog>
  <DialogTrigger>Open</DialogTrigger>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Title</DialogTitle>
      <DialogDescription>Description</DialogDescription>
    </DialogHeader>
    <p>Body content</p>
    <DialogFooter>
      <DialogClose>Cancel</DialogClose>
      <Button>Confirm</Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

Why this matters: you can put **anything** inside `<DialogContent>`. A form, a video, a multi-step wizard, three nested dialogs. The traditional `props.title="..."` model forces every prop the library designer thought of; the compositional model lets you do anything HTML can do.

This is the same pattern as `<select>` + `<option>` + `<optgroup>` — it's not new, it's just rediscovered.

## The five principles (from shadcn docs, with the why)

1. **Open Code.** The component source lives in your repo, not `node_modules`. Reason: you can read it, debug it, and grep it. No abstraction layer between you and the working code.

2. **Composition.** Every component uses the same compositional interface. Reason: predictability. Once you understand `Dialog`, you understand `Sheet`, `Popover`, `HoverCard`, `Dropdown`.

3. **Distribution.** Flat-file schema + CLI → cross-framework code sharing. Reason: it works in Vite, Next.js, Remix, Astro, TanStack Start. The component IS the source code, so framework specifics don't matter.

4. **Beautiful Defaults.** Pre-styled with Tailwind tokens so you ship without a designer. Reason: faster zero-to-functional, with sane visual hygiene out of the box. You override only what you care about.

5. **AI-Ready.** Source-code distribution lets LLMs read + modify + extend components. Reason: this is *the* feature that made v0.dev possible. AI assistants can't refactor an opaque dependency.

## When shadcn wins vs. when it doesn't

**Use shadcn when:**
- The product has any non-trivial interactive component (dialog, dropdown, command palette, date picker, combobox)
- Accessibility actually matters (and it almost always does)
- You want full design control and are comfortable owning the source
- You're using React + Tailwind already

**Skip shadcn when:**
- The site is mostly static content with one or two buttons (Boon's landing page)
- You're using plain HTML/CSS and don't want React (also Boon's landing page)
- You need a deeply opinionated visual style and don't want to customize away from it (use a turnkey lib instead)

## The CLI mechanics

```bash
npx shadcn@latest init    # one-time: sets up cn() helper, tailwind tokens
npx shadcn@latest add dialog button input
```

`add` writes files to `components/ui/`. That's it. No background magic, no plugin, no postinstall. If you don't like a component, delete the file. If you want a variant, edit it. If you want to share components across projects, copy the files.

## Adjacent ecosystem (all by the same design-engineer cluster)

- **Lucide** ([lucide.dev](https://lucide.dev)) — default icon set. ~1500 icons, tree-shakable, consistent stroke weight, perfect for shadcn's visual register.
- **Sonner** — toast library by Paco Coursey. Stack-based, keyboard-navigable, swipeable on touch.
- **Vaul** — drawer (bottom-sheet) by Paco Coursey. Physics-based drag with rubberbanding.
- **cmdk** — command palette by Paco Coursey. The macOS Spotlight pattern; powers shadcn's `Command` component.
- **Radix Themes** — first-party styled version of Radix Primitives (different from shadcn). Use shadcn if you want full ownership; use Radix Themes if you want a maintained dependency.

These are not from Vercel — they're from the same *design-engineer subculture* (Paco at Linear, formerly Vercel; Rauno at Vercel). The cluster matters because they all share idioms (composition, prefers-reduced-motion respect, keyboard-first interactions).

## Theming (the v3 → v4 transition matters here)

Pre-Tailwind-v4 shadcn used a CSS variables file with `:root { --primary: ...; }`. Post-v4 it can use the `@theme` directive directly. Theme tokens become utility classes automatically. See [[tailwind-v4-css-first-tokens]] for the underlying mechanics.

Dark mode: shadcn uses `[data-theme="dark"]` or `.dark` class on root. The theme variables flip when that class is present. Pair with `<meta name="theme-color">` per [[vercel-web-interface-guidelines]].

## Gotchas

1. **You own the source — including the bugs.** When Radix patches a focus-trap edge case, you don't get it via npm. You either re-run `shadcn@latest add dialog` (which may clobber local changes) or manually merge. Treat shadcn-added files like internal code: own them deliberately.

2. **Don't import from `@radix-ui/*` directly unless you need to.** shadcn's wrapper components encapsulate the right composition pattern. Going around them defeats the value.

3. **The CLI requires Tailwind.** Without Tailwind v4 + `tailwindcss-animate` plugin (or v4 equivalent), styles won't apply.

4. **`cn()` is from `clsx` + `tailwind-merge`.** The init step adds this helper. `tailwind-merge` resolves conflicting Tailwind classes (`px-2 px-4` → `px-4`). Always use `cn()` instead of template-string concatenation.

## Cross-links

- [[tailwind-v4-css-first-tokens]] — the token layer shadcn theming sits on
- [[vercel-web-interface-guidelines]] — the rules shadcn components already follow
- [[design-engineer-tradecraft]] — Paco Coursey (Linear/ex-Vercel) created cmdk/vaul/sonner; the lineage
- — general React patterns

## Sources

- [ui.shadcn.com/docs](https://ui.shadcn.com/docs) — canonical
- [radix-ui.com](https://radix-ui.com) — primitives reference
- [paco.me](https://paco.me) — Paco Coursey's site (cmdk/vaul/sonner)
- [vercel.com/academy/shadcn-ui](https://vercel.com/academy/shadcn-ui) — Vercel's curriculum (free)
