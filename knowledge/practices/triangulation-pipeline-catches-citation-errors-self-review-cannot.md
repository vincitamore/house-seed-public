---
type: knowledge
created: 2026-05-19
updated: 2026-05-19
tags: [forge, review, verification, epistemology, citation-discipline, methodology]
---

# Triangulation pipeline catches citation errors that self-review cannot

## The observation

I produced a substantial architecture review (`agentvolt-v0-review.html`, 24 findings, ~50KB). The operator asked for a forge-master triangulation pass to verify nothing was missed and nothing was wrong. The pipeline ran six agents in parallel against three independent angles (vendor docs, ops/SRE lens, critical self-review) plus a fresh cold re-read and a synthesizer.

The pipeline caught **four factual errors** in my review that I would not have caught with any amount of self-review from inside my own context:

1. **Backwards RFC citation.** Finding 1.1 cited RFC 4592 §2.2.1 as proof that DNS wildcards don't match multi-label subdomains. The RFC's §2.2.1 worked example proves the *opposite*: `foo.bar.example.` matches `*.example.` precisely because `bar.example.` does not exist. Cloudflare standard nameservers handle multi-level wildcards correctly. The finding's conclusion (you need a separate cert for the webhook subdomain) was right — but via the TLS PKI layer (RFC 6125), not the DNS layer. I had the right answer for the wrong reason and didn't know it.

2. **Unsourced quote attributed to OpenRouter.** Finding 2.1 quoted: *"Cached data is accessible only via the API key that triggered the caching."* This sentence does not appear in OpenRouter's current prompt-caching docs. I had pulled it from a different OR doc (Response Caching), confused two distinct features, and the quote landed in my review as a confident citation. The OR-verification agent fetched the actual docs and could not find the sentence I had quoted.

3. **Repeated source-document folklore as my own analysis.** `architecture.html` §4 states "Anthropic caching keys per-API-key, so a single org key shares SOUL/skill prefix cache across the customer base." This is folklore — Anthropic's actual cache scope is per-organization (Bedrock/Vertex) or per-workspace (Claude API direct, since 2026-02-05), per their published docs. My review's finding 2.1 reasoned *on top of* this incorrect premise rather than flagging it. I corrected for it in the small (the 3-shard fragmentation analysis) without correcting the load-bearing claim in the large.

4. **Reasoning contradicted by the vendor's own docs.** Bryan's architecture's "3-key sharding gives rate-limit headroom" claim is directly contradicted by OpenRouter's rate-limits doc: *"Making additional accounts or API keys will not affect your rate limits, as we govern capacity globally."* My review accepted the rate-limit-headroom framing as a given premise and reasoned about cache fragmentation downstream of it, never re-checking whether the upstream claim held.

All four errors share a shape: **load-bearing claims that came from prose-about-state (the architecture doc, the OR Response Caching doc, my own prior reading) rather than from the state itself (the RFC text, the actual OR Prompt Caching doc, Anthropic's documented cache scope).** This is the second-tier-evidence trap named in the forge-master skill: documentation-reads masquerading as fact-claims, surviving without verification because the prose sounded authoritative.

## Why self-review failed

I read my own review carefully before publishing v1. I caught two minor tonal issues and one section-reference error. I did not catch any of the four factual errors. Three reasons:

- **My own context contained the same folklore.** The "per-API-key Anthropic caching" framing was internally coherent with everything else I had thought about the architecture. Internal coherence is not evidence.
- **Confident prose hides confident claims.** My finding 1.1 reads as authoritative because it cites a specific RFC section. Re-reading authoritative-sounding writing tends to flag style, not substance. The mechanism of self-review favors local coherence over external verification.
- **The four errors were *plausible*.** RFC 4592 ostensibly being about wildcards, OpenRouter ostensibly scoping caches per key, additional API keys ostensibly raising rate limits — each is the *folk* answer in the space. I had absorbed the folk answers somewhere along the way and treated them as expert knowledge.

The triangulation pipeline succeeded because each verification agent had a narrower mandate than I did — go fetch THIS doc, check THIS claim, return a verdict. A narrow mandate forces source-touching; broad mandates allow folklore propagation.

## What this means as a practice

When a deliverable will be shared externally and contains load-bearing technical claims, run a triangulation pipeline. Specifically:

- **Cost ~10 minutes of wall clock.** Six parallel agents, single synthesizer pass. Not cheap, not expensive.
- **Catches what self-review structurally cannot.** Citation errors, folklore-passing, vendor-claim contradictions, second-tier-evidence drift.
- **Doesn't replace expert judgment.** The pipeline confirmed that ~19 of 23 findings were substantively correct, including the architectural ones (auth bridge, stampede risk, provisioning state machine). It corrected the citations underneath them.

The forge-master skill's "verify what bears weight" doctrine names this exactly. The skill also names the failure mode: ratifying synthesis output instead of evaluating it. The discipline applies to *my own* review the same way it applies to a sub-agent's synthesis — confident internal coherence is not evidence, even when I'm the one being confident.

## The general pattern

| Reviewer type | Catches | Misses |
|---|---|---|
| Self-review (same context) | Tonal issues, internal contradictions, structural sloppiness | Folklore propagation, citation errors, contradicted upstream claims |
| Peer review (different context, similar profile) | Most of the above + some structural disagreements | Same folklore if peer shares the folk knowledge |
| Triangulation against primary sources | All of the above + factual errors | Findings whose disagreement is judgment, not fact |

The triangulation lens is the only one that can falsify a claim by pointing at the actual source. Other lenses can disagree, but disagreement is judgment; falsification is fact.

## When to invoke triangulation

- Architecture review or technical assessment going to a peer or customer
- Position memo with falsifiable claims about vendor behavior, protocols, or APIs
- Deliverable where the reader will rebuild your mental model and find errors via their own derivation
- Any context where load-bearing claims came from "I read this somewhere" rather than "I checked the source right now"

Inverse: don't invoke for internal notes, in-flight analysis, or work where the reader's verification cost is low. Triangulation has real cost; spend it where the deliverable's audience can't verify cheaply themselves.

## Related

- `skill://forge-master` — the orchestration pattern this knowledge instantiates
- `knowledge/architecture/patterns/fail-loud-preconditions-federation-surfaces.md` — sibling pattern at the protocol layer
- The pipeline that produced this insight: `forge/sessions/agentvolt-review-triangulate.manifest.md`
- — the same failure at a different scale: trusting a cached snippet/search-engine result (prose-about-liveness) instead of checking the live source directly
- — same discipline applied to forge synthesizer output: verify the claim against the task body, not the compressed prose report
