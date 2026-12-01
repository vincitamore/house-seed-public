---
type: knowledge
created: 2026-08-27
updated: 2026-08-27
tags:
  - design
  - css
  - print
  - artifacts
  - verification
---

# A page with no print rules prints the screen's layout

Screen spacing is built for scrolling: generous top padding, wide gaps between cards, big
air above section headings. On paper all of that becomes waste, and the reader's first
impression is a mostly empty first sheet.

Exhibited 2026-08-27. A report artifact printed to **seven sheets**, page one opening with
roughly half a page of nothing before the first section. The page was well designed for a
browser and had no `@media print` block at all, so 56px of wrapper padding, 26px card gaps,
52px above every `h2` and 16px body type all went straight onto letter paper. Adding a
print stylesheet took it to **five sheets** with the masthead at the top of page one.

## What a print block has to cover

- **Kill the screen's breathing room.** Wrapper padding to zero, section margins to roughly
  a third, body type to about 10.5pt on a 13-14mm `@page` margin. The page box supplies the
  margin; the layout should not supply it twice.
- **Force the light palette.** A theme-aware page prints whatever the viewer's theme is, so
  a reader in dark mode prints a black rectangle and empties a cartridge. Redefine the
  colour tokens inside `@media print` for `:root`, `:root[data-theme="dark"]`, and
  `:root:not([data-theme="light"])` together, or the override misses whichever state the
  viewer is actually in.
- **Control the breaks.** `thead { display: table-header-group }` repeats header rows across
  a page break; `tr { break-inside: avoid }` stops a row splitting; `break-inside: avoid` on
  cards, callouts and list items keeps them whole; `break-after: avoid` on headings stops
  one stranding at the foot of a page.
- **Undo scroll containers.** `overflow-x: auto` clips in print. Set `overflow: visible`.
- **Undo the ancestors, not just your own elements.** Break properties go **inert** when
  an ancestor scrolls or has a fixed height: the document becomes one block and the printer
  slices it mid-line instead of fragmenting between elements. Reset it defensively, because
  the wrapper is usually not yours to edit:

      html, body, body > * { height:auto !important; max-height:none !important;
        overflow:visible !important; position:static !important }

- **Keep short tables whole.** `break-inside: auto` on a six-row table leaves a two-row stub
  and an empty band at the foot of the sheet. `avoid` moves it intact and reads better. Only
  a table taller than a page needs `auto`.
- **Do not trust background colour.** Printers and drivers drop backgrounds. A status pill
  carrying meaning in its fill should get `border: 1px solid currentColor` so it survives
  as text, and set `print-color-adjust: exact` where the fill genuinely matters.

## Measure it, do not eyeball it

Print bugs are invisible from the screen view, and browser print preview is a manual step
easy to skip. `scripts/artifact-print-check.mjs` renders a page through a real browser's
print path with `page.pdf()`, reports the offset of the first element and the sheet count,
and can rasterise any page for inspection:

```
node scripts/artifact-print-check.mjs [path.html] [--hostile]
# first element top (px): 0 | .wrap padding-top: 0px
# printed pages: 5
```

Two numbers answer part of the question. **First element top of 0** means no dead band.
**Sheet count** catches the spacing regressions that make a report twice as long as it
needs to be. Rendering each page to PNG and actually looking at it is the third check, and
it is the one that catches a break landing somewhere silly.

**But the harness must render what the reader renders.** A bare file has no host chrome
around it, so it fragments correctly while the real page slices. That harness reported five
clean sheets on the same document a viewer was cutting through the middle of a list item.
Same failure as any gate fed different inputs than production
([[../epistemics/a-green-gate-proves-what-it-measures-not-what-it-claims]]), and it happened
twice in one session for two unrelated reasons. `--hostile` wraps the page in a scrolling
fixed-height ancestor and re-renders, which turns the defensive reset above from a hope into
a measurement.
