---
type: knowledge
created: 2026-05-14
updated: 2026-05-14
tags: [observability, ops, debugging, attribution, mcp, instrumentation, heisenberg]
---

# The instrument that observes the system also acts on it — its footprint will appear in the evidence

## The pattern

When investigating a live system through a tool that *also touches* that system, the tool's own activity contaminates the evidence stream you're using to draw conclusions. If you don't account for it, you'll attribute the tool's footprint to an external cause.

Specifically: anything that **(a)** runs on a host you don't immediately recognize as your own, **(b)** produces a signal in the same observability channel you're reading, and **(c)** is active during the investigation window — is a candidate for being you, not a finding.

## How it bit on 2026-05-14

During a baseline of the core router taken while an upstream circuit was down, a network subagent fired ~25 MCP tool calls in ~100 seconds. The router MCP server runs from the operator's workstation and authenticates as the operator's SSH user, so each call appeared in the core's log buffer as an SSH login + logout pair from `<user>@<our workstation IP>` — roughly once per second, exactly during the investigation window.

I wrote it up as an "unknown polling agent flooding the core's log." Operator immediately corrected: "huh? we are <our workstation IP>." The IP was the operator's own workstation, the user was their SSH identity, the timing matched the investigation cadence — three independent signals I should have triangulated *before* filing it.

## Checks to run before naming an anomaly

Before writing a finding that points at something external, sanity-check against the tool-trail:

1. **Is the source identity yours?** Source IP, SSH user, API key user, OAuth subject. If it's a host or principal the *investigation itself* runs as, suspect the tool first.
2. **Does the cadence match your tool-call rate?** ~1 event per ~5 seconds during an active session = one event per agent tool call. That's the MCP, not a polling loop.
3. **Did the activity exist before the investigation started?** Look at log lines from *before* your first tool call. If the pattern only appears once you started looking, the act of looking is generating it.
4. **Could the tool's transport explain the shape?** SSH-based MCPs leave login/logout pairs; HTTPS-based ones leave TLS handshake entries; gRPC ones leave stream-open/close. Match shape to transport.

## Generalizes beyond routers

- **Database investigations** through an admin tool — your own queries land in `pg_stat_activity` / slow-query log.
- **Cloud account audits** through API-key tooling — your audit calls appear in CloudTrail / Azure activity logs as suspicious-looking high-rate read activity.
- **Browser-automation forensics** (iron-rod) — the agent's own navigation generates the page-load and click events you're trying to characterize from the target's logs.
- **Kubernetes incident response** via `kubectl logs --follow` and `kubectl exec` — those calls themselves are events in the apiserver audit log.

The fix isn't "make the tool quieter" first (though that's a worthwhile secondary — a persistent SSH session instead of one login per call would cut the log noise). The fix is **discipline at the point of attribution**: before naming a cause, verify the signal isn't your own footprint.

## Related

- [[subagent-fidelity-decays-without-source-access]] — different failure mode (loss of grounding) but the same family: investigation tooling has its own behavioral signature you need to model when reading what it tells you.
- Operator feedback `feedback_overconfident_failure_attribution.md` — adjacent: "consistent with my recent thread" ≠ evidence. Here the failure was "consistent with the timing of my own actions" ≠ external cause.
