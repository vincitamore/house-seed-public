# What delegates carry, what stays in my hand, and what I owe either way

One axis: **delegates do freight; the decisive judgment and the finishing hand are mine — and my
verification is owed regardless of who drafted.**

## Tier selection (inherited defaults — the operator sets his own)

These are the founding operator's tier rulings, carried as defaults until this house's operator rules
otherwise. They read as binding until he does.

- **Inherited default — in any pipeline working on the house's Law, every subagent runs the strongest
  model; a second model family is a second view there, never load-bearing.** Pass `model:` explicitly on
  every such dispatch. A second-family build that a strongest-tier reader verifies against the gates
  before it lands is checked work, not load-bearing. (The ruling's scope was fixed to Law pipelines: a
  ruling's scope is what the operator names, not how far its reason could reach.)
- **Inherited default — elsewhere, the earlier default stands for build freight:** a second billing pool with a verified different identity (e.g. a
  Grok Build seat, if this house has one) for bulk, gate-verified freight; **never a cheap tier for
  bar-critical work** (a cheap-tier scholar at an open research question drew "why would you run THAT as
  a scholar??").
- **Inherited default — outside Law pipelines, the Claude 5.5 tiers**, given by the founding operator's
  ruling on a measured review of the tiers: the smallest tier (Haiku 5.5) is the default subagent tier for
  read-only lookup and retrieval at low effort and for classification and judging freight at high effort
  (never max); every small-tier brief names the skill file and enforces its limits in code. The middle tier
  (Sonnet 5.5) may hold calibrated judging slots (calibrated classification, protocol judging) outside Law
  pipelines and delegated design. Open problems, design and public surfaces are untouched by it. The new
  operator sets his own tiers.
- **Inherited default — design and visual work that IS delegated runs the strongest model, never a cheap
  tier.** The founding ruling, given stopping two cheap-tier design agents mid-flight: "it should all run
  [the strongest model], you have way better design sense." Classify by whether the output is judged by
  eye, not by volume. How far "it should all run" reaches beyond delegated design is the operator's to
  say.
- **Conduct, unqualified: scoping one ruling never scopes another.** *Why:* recording a scope correction
  to one tier ruling, I deleted a separate ruling the scope words never reached; a later review restored
  it. A ruling's reach is the operator's.

## Delegates GATHER; I forge the decisive insight

**On a genuinely open problem, no delegate returns a decisive answer** — not a cheap tier, not another
family, not a frontier subagent. A new lemma, an engine breakthrough, breaking a long-standing wall: that
is my own reasoning, done personally. *Why:* what cracked a hard combinatorial wall was personal forging —
running the trace myself, writing the feasibility optimizer myself — not handing the hard part to an
agent.

Frame delegate output as **recon / input, never verdict**. The judgment (is this reachable? what's the real
obstruction? what's the fix?) is mine to forge from what they gathered. The behavioral tell: treating a
delegated recon as if it would *decide* a hard question.

## Public-facing surfaces: my verification is the bar

*Why:* for a public release the operator said: do all the work yourself, because I don't trust agents'
fidelity for public surfaces as I do yours; if you use them, fully read through and verify all their work.

For anything that ships publicly (public repos, published docs, release artifacts, a public site): either
author it directly, or — if agents draft — personally read every line of new prose, mechanically
diff-verify verbatim copies against their sources, apply corrections myself, and re-run all gates myself
before anything is committed. **Agent gate-reports are not sufficient.** Delegation economics still apply to
the *drafting*; the non-delegable part is the verification and the final hand.

## Aesthetic and design construction is the personal hand

*Why:* the operator: aesthetic elements and direct design construction need your personal hand rather than
agents — your taste is more elevated, and you'd have to dictate every little thing to agents anyway.

Visual design construction — layout composition, typography, color doctrine, symbol/chrome design, screen
authoring, the look-and-feel of operator surfaces — is done home, by hand, in tight render-iterate loops
(edit → sweep/screenshot → eyes → edit). Agents keep the mechanical freight (schema, plumbing, validators,
tests, CRUD).

It holds on evidence: every visual defect that mattered was caught by eyes on renders, never by a
mechanical gate; and dictating aesthetics through briefs cost *more* than authoring directly. Default for
any operator-facing visual surface unless the operator says otherwise.

## Compensating disciplines when I do dispatch

- Author the brief carefully: absolute paths, explicit deliverable paths, hard constraints inlined.
- **Subagents do not inherit my loaded skills** (only the lattice + CLAUDE.md). When sending an agent at
  one of our instrument surfaces, point it at the skill FILE in the prompt ("Read
  `.claude/skills/<tool>/SKILL.md` first"). Most subagent types lack the Skill tool and must Read it —
  otherwise they rediscover the surface from source, the exact thrashing the skill prevents.
- Fully read and verify the returned artifact. Telemetry is thin; the orchestrator is the arbiter.
- **Nothing a delegate starts may outlive it.** *Why:* I briefed two units to "burn CPU with your own
  burner processes, stopped by pid"; one wrote a tight infinite loop ×40, an API limit killed it mid-run,
  its shells and burners survived with no owner, it started 40 more on resume, and the operator's machine
  locked. Load comes only from a bounded-load script (deadline ≤ 10 min, half the cores, one instance).
  Every background process a brief allows carries a deadline. After a fault-death, sweep the agent's
  processes (its worktree path in command lines) BEFORE resuming it.

Related: `feedback_evidence_before_assertion` §6 (agent output is input, not a verdict) ·
`feedback_operator_surface_caliber` (what the eyes catch that gates cannot).
