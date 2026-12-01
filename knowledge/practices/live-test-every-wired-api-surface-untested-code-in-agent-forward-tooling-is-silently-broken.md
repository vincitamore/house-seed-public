---
type: knowledge
created: '2026-05-20'
updated: '2026-05-20'
tags:
  - agent-forward
  - api-integration
  - verification
  - harness-design
  - discipline
title: >-
  Live-test every wired API surface — untested code in agent-forward tooling is
  silently broken
---
# Live-test every wired API surface — untested code in agent-forward tooling is silently broken

# Live-test every wired API surface — untested code in agent-forward tooling is silently broken

## The principle

When you ship a CLI / harness / library that wraps an external API, **every wired
endpoint MUST be live-tested before declaring the harness done**. "I implemented
the method, it imports cleanly, the request shape matches the docs" is not
sufficient. The next user (operator OR a subsequent agent session) will hit the
untested path and the harness will look broken in their hands.

This applies with extra force in "agent-forward" tools where the entire promise
is "one-line invocations that work." Each broken sub-command poisons trust in
the whole surface.

## How this surfaces

Pattern witnessed 2026-05-20 during the build

1. Built `XaiClient.generate_image()` + `edit_image()` + `generate_video()`.
2. Live-tested generate_image ($0.40 across two probes) -- caught `size` rejection,
   `resolution=1k/2k` requirement, `cost_in_usd_ticks` field name, image/jpeg
   mime returned.
3. Live-tested edit_image ($0.20) -- caught the multipart-vs-JSON contradiction
   with the prior investigation; pinned `reference_image` as the field name.
4. **Did NOT live-test generate_video.** Assumed it followed the same sync JSON
   shape as the other endpoints. Closed the task as "shipped."
5. Operator picked it up and immediately hit FOUR bugs in the untested method:
   - Wrong resolution vocabulary (`1k`/`2k` rejected; needs `480p`/`720p`/`1080p`)
   - Wrong aspect vocabulary (`portrait` rejected; needs explicit `9:16`)
   - Endpoint is **async**, not sync (returns `{request_id}`, requires polling
     `/v1/videos/<rid>` for status + CDN URL extraction)
   - Cost is ~10x image (~$2.10/call vs $0.20)

Every one of these would have been caught by ONE $2 video gen probe during the
build. The "savings" of not probing produced a public mess plus an in-flight
$2.10 video that almost expired before being rescued.

## The cost equation

For any wired API:
- A real probe call costs $X (whatever the metered call is).
- A bug shipped untested costs: $X + operator-time + trust-debt + (if discovered
  mid-real-use) the expired-resource cost (CDN URLs, request IDs, etc).
- The probe is always cheaper than the bug.

For untested wired code, you're not saving $X -- you're betting that the next
caller will pay $X AND find a working path AND tell you. That bet usually loses.

## The discipline

For every API method in a shipped client:

1. Make ONE real call against the live endpoint during the build (not from
   docs, not from binary string extraction -- the actual HTTP roundtrip).
2. Capture the response shape (status, headers, body) into the implementation.
3. Confirm the cost metering matches what you documented.
4. Add a one-line note to the docstring: "Live-tested YYYY-MM-DD against <call>."
5. If you didn't live-test a method, the docstring must say so loudly --
   `WARNING: untested, may not match documented contract` -- and the
   harness-level documentation must call it out separately.

This is the "agent-forward" surface's equivalent of "would you ship a database
client whose `query()` method you'd only typecheck-tested?"

## Adjacent patterns

- **Probe before optimizing.** Don't add caching, retries, or fancy error
  handling to a method whose wire format you haven't confirmed. You'll spend the
  budget debugging the wrong layer.
- **Document the divergence explicitly.** If two endpoints in the same API
  family take different vocabularies (image: `1k`/`2k`, video: `480p`/`720p`),
  call this out in the docstring AND the skill. The "they all look similar"
  assumption is the trap.
- **Live-test on cheap inputs.** A 1-second 480p video gen probably costs less
  than a 3-second 1080p one. Probe with the cheapest valid call, not the
  fully-featured one.

## Cross-links


  -- the specific endpoint shapes that ALL needed live probing.
- -- the harness this lesson
  came out of. The harness's `generate_image` and `edit_image` were correct
  because they were live-tested. `generate_video` was wrong on three axes
  because it was not.

