---
type: knowledge
created: 2026-09-07
updated: 2026-09-07
tags:
  - practices
  - security
  - logging
  - diagnostics
  - redaction
---

# Redact before you truncate, and capture wider than you publish

A diagnostic keeps the last N bytes of some foreign output — a child process's stderr, a log tail,
an error message bounded for a wire — and runs a redactor over it to strip credential shapes. Both
halves are sensible. The **order** is load-bearing and almost never stated.

Truncate first and you can defeat your own redactor. A credential straddling the cut arrives with
its prefix gone, so the pattern that anchors on `tskey-`, `xoxb-`, `AKIA`, `-----BEGIN` no longer
matches — and the surviving fragment is published as ordinary text. The redactor runs, finds
nothing, and reports success.

**So: capture wider than you publish, redact the wide buffer, then cut to the published size.**

Two properties make it work:

- The **capture margin must exceed the longest prefix any pattern depends on**, or the same
  truncation problem reappears one boundary earlier. A margin of a few hundred bytes covers ordinary
  credential prefixes; state the margin rather than leaving it implicit.
- The wide buffer is **private**. It exists only so redaction has enough context, and it is never
  the thing that gets emitted, logged, or posted.

Observed in an agora child boundary: a 2048-byte private capture, redacted, then cut to a 512-byte
public tail. Redacting only the 512 would have let a key whose prefix fell before the cut pass
through as an unmatched fragment.

## Where else the same ordering bites

- Error messages truncated to a wire or column limit *after* sanitising.
- Log shippers that sample or clip lines before a scrubbing stage.
- A `slice(0, 500)` on an exception message that already passed a redactor — safe — versus one
  applied before it, which is not.
- Any "last N lines" buffer feeding an alert, where the alert is the published surface.

## The tell

Two transformations on the same foreign bytes — one for **safety**, one for **size** — written in
separate places by separate changes, with nothing recording that their order matters. Find both, and
check which runs first.

## Neighbours

 — the
other half of handling foreign text on a boundary: what the message may say, versus what control
flow may read.
