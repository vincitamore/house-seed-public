---
type: knowledge
created: '2026-08-10'
updated: '2026-08-10'
tags:
  - claude-code
  - web-research
  - pdf
  - tool-surface
title: A WebFetch refusal on a PDF still saved the bytes — extract locally
---
# A WebFetch refusal on a PDF still saved the bytes — extract locally

## Problem

`WebFetch` answers your prompt against the page using a small fast model. Point it at a
**PDF** and that model frequently sees raw PDF internals — font tables, color profiles,
object streams — and returns a fluent, confident refusal:

> "The document appears to be a PDF file containing technical metadata, font definitions,
> color profiles, and image data rather than marketing or product documentation... If you
> have product documentation available, please share that instead."

The refusal reads like a verdict about the *source* ("this PDF has no usable content"). It
is actually a verdict about the *reader*. The natural next move — drop the source and go
find another one — discards a document that is fully extractable.

## The recovery handle

The fetch still downloaded the file. The tool result ends with a line naming where:

```
[Binary content (application/pdf, 2MB) also saved to
 C:\Users\...\tool-results\webfetch-<id>-<slug>.pdf]
```

That path is the whole recovery. Two steps from there:

1. **`Read` on the path fails on this machine** — `pdftoppm is not installed. Install
   poppler-utils...`. The Windows primary has no poppler, so Read's PDF page-render route
   is unavailable. Do not read this as "the PDF is unreadable"; it is the second reader
   failing, not the document.
2. **`pypdf` via Bash works.** It is already installed:

```bash
python -c "
from pypdf import PdfReader
r = PdfReader('<saved-path>')
for i, p in enumerate(r.pages):
    print('=== page', i+1)
    print(p.extract_text())
"
```

## Filter at the extraction, not after

Vendor datasheets and comparison guides are long and mostly boilerplate. Pipe the
extraction through `grep` for the rows you actually need rather than dumping the whole
document into context:

```bash
python -c "...extract..." 2>&1 | grep -iE 'record|monitor|seat|=== page' | head -60
```

One caveat on that pipeline: `grep` on the raw extraction may hit an embedded binary run
and print `Binary file (standard input) matches`, truncating output. If rows go missing,
re-run without the filter, or add `-a`.

## Boundary

This works because the PDF carries a **text layer**. Image-only or scanned PDFs have none
— `extract_text()` returns empty strings, and that is a real absence, not this failure
mode. Those need OCR, which is a different (untested here) path. Distinguish the two
before concluding a document is empty: an all-blank extraction across every page is the
scanned-PDF signature; a refusal from WebFetch is not.

## Worked example

Researching whether Kinetic Business OfficeSuite sells call recording (2026-08-10),
WebFetch refused both the *Extension Call Recording* fact sheet and the *OfficeSuite Seat
Types Comparison Guide*. Local pypdf extraction pulled the decisive facts out of both —
the 30-day-vs-Recording-Library retention terms, and the seat-type row showing
`Extension Call Recording (one per seat)  Optional  Optional`. Those two documents carried
the entire load-bearing answer; abandoning them at the refusal would have left the
question answered from marketing pages only.

## Related

- — the
  sibling failure: a web-research result that *looks* verified but isn't
- — the house's
  other PDF-text route (oraculum's MuPDF-WASM media expansion)
