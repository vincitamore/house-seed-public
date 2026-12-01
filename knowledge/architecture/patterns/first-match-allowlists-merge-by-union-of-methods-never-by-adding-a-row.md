---
type: knowledge
created: '2026-09-11'
updated: '2026-09-11'
tags: [merge, allowlist, routing, testing, slopcannon, integration]
---

# First-match allowlists merge by union of methods, never by adding a row

A route allowlist evaluated with `find` (first match wins) is order-dependent state. Two branches that each add a row for the same path pattern merge cleanly as text and wrongly as behavior: the earlier row answers every request for the pattern, and a method the later row allowed is refused. Measured 2026-09-11 on the SLOPCANNON partner Worker: one branch added `GET` for `/api/v1/assemblies/{id}`, another added a `DELETE`-only row for the same pattern; merged, the `DELETE` row sat first and every partner `GET` would have answered 405 while every test stayed green, because the tests exercised the application plane and not the proxy facade.

Two disciplines follow. When a branch touches a first-match table, the merge resolution is the union of methods on the existing row, and the reviewer looks for two rows with one pattern rather than for a textual conflict (git reports none). And the table needs a test that walks the facade itself, one entry per pattern and method, so a duplicate pattern fails a test instead of a customer; a suite that proves the handlers behind the facade proves nothing about the facade's order.

The same shape appears wherever ordered rules decide dispatch: firewall rule lists, middleware chains, CSS cascades, pattern-matched job routers. The tell is a test suite that passes on both branches and on the merge while the merged artifact refuses a request either branch would have served.


