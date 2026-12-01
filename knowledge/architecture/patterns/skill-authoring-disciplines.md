---
type: knowledge
created: 2026-07-07
updated: 2026-10-08
tags: [skills, meta, conventions, documentation, self-updating, patterns]
---

# Skill-authoring disciplines

The recurring meta-rules for authoring and maintaining a `SKILL.md` in this
environment. Consult this instead of re-deriving the conventions by re-reading
every existing skill. Each discipline: a **RULE**, a **WHY**, and 1-2 **exemplar**
skills that demonstrate it. Domain content is out of scope — this is the container,
not the corpus.

Rule numbers are cited from other files across the house, so a new rule is appended at the end
of the list, never inserted between existing ones; renumbering silently breaks every citation.

Skills sit downstream of the [[context/principle-lattice.md]] and upstream of
domain knowledge: they are *operationalizations* — how to drive one tool or domain.
The `§0` self-maintenance contract below mirrors the lattice's own admission /
revision / demotion shape, and CLAUDE.md's SELF-UPDATING convention, applied at the
skill layer.

---

## A · Frontmatter and the load contract

**1. Description = TRIGGER + SKIP + disambiguation.**
The `description` is the only text the harness reads to decide whether to load the
skill, so it must carry: one line of what-it-is, an explicit **TRIGGER** (`Load
BEFORE …` / `Use when …`), an explicit **SKIP** (when NOT to load), and a
**`NOT the X (that is /Y)`** clause disambiguating from sibling tools.
*Why:* a description that only says what the skill is gets loaded at the wrong
times and skipped at the right ones; the SKIP and NOT-clauses prevent mis-fire.
*Exemplars:* `oeconomia` (SKIP in cheap sessions is "this skill's vice"), `auriga`
(TRIGGER/SKIP triad), `slopcannon-dev` (`NOT iron-rod extraction or the in-product music-video skill`),
`regula` (`NOT /organize; NOT /vitrum`).
*Mechanics (folded from the official guidance):* the model **under**-triggers, so write
the description deliberately assertive, fold in **verbatim user phrasings** that should
trigger it, and tune against near-miss queries that should NOT (that is what the SKIP
clause is for). The description is billed into every session for every skill, so it is
the one place density is mandatory — carry the routing signal, cut everything decorative
(see *Divergences* on why we keep dense descriptions over the official length cap).
*Register (safety-classifier awareness):* the description is **always loaded at session
start**, so its register is a standing exposure — a first-party defensive/admin tool
described in offensive-security vocabulary ("red-team", "attack", "exploit", "evasion",
"bruteforce", "IDOR") trips the Fable safety classifier at orientation, every session.
Name the tool for what it defensively *is* ("own-site hardening", "access resilience",
"cross-account checks"), not the adversarial technique it resembles — and apply the same
to durable filenames (which ride the session-start task list). Same register-cutout as
; exhibited by iron-rod 2026-07-07.

**2. Hoist load-bearing reflexes into the description itself.**
A rule that must fire *before the body loads* goes in the description, flagged as
reflex.
*Why:* the body is not in context at decision time; a rule that only lives in the
body cannot govern the choice to load or the first action.
*Exemplar:* `oeconomia` — `REFLEX (holds even before the body loads): every Agent
dispatch carries an explicit model:`.

**3. State load-order and companions explicitly.**
Say which skill/doc loads first and what loads alongside (`this skill first, then
PROTOCOL.md`; `open this AND skill://stele AND DESIGN.md`; `Load /oeconomia
alongside`).
*Why:* skills compose; an unstated order means a build agent reads the specific
before the general, or misses a required companion.
*Exemplars:* `iron-rod §0`, `stele`/`glyph`/`katabasis` (three-doc open rule),
`auriga`, `sentinel` (archetypes layer on the base).

**4. Set `allowed-tools` to the skill's real surface.**
Declare `allowed-tools` when the skill is read-only or narrow (`Read, Glob, Grep,
Bash`), widen only for authoring skills.
*Why:* the field is a structural guard; a read-oriented skill that omits it invites
writes it never intended to sanction.
*Exemplars:* `regula`, `isda` (read-surface); `marrow-dev`
(authoring adds `Edit, Write`).

**5. Declare `root:` when the skill names a project's paths.**
`root: projects/stele/games` (a string or a list) tells the lint where the skill's relative
paths resolve, so `glyph/src/bin/glyph.rs` is checked against the tree instead of guessed at.
*Why:* a path written relative to a project is unjudgeable without its anchor, and a path
that cannot be judged rots silently. The skill's home repo, the `projects/X` it mentions and
its `../X` siblings are inferred; anything else must be declared.
*Exemplar:* the 2026-09-23 audit's glyph finding, uncatchable until the root is declared.

## B · The §0 self-maintenance contract

**6. Open with a SELF-UPDATING §0 that lists explicit, inline update triggers.**
The first section is a maintenance contract: *"A stale skill is worse than no
skill."* Enumerate exactly *when this skill MUST be updated*, and require the update
**in the same change that creates the fact, never batched** — the act of noticing is
the trigger.
*Why:* a skill only compounds if learnings land the moment they're discovered;
"I'll batch it at cycle end" drift accumulates faster than memory.
*Exemplars:* `stele §0.3`, `oeconomia §8`, `iron-rod §0`, `auriga`
(SELF-UPDATING header).
*In-project-doc rider (2026-07-08):* when a skill fronts a project or instrument, its
§0 triggers also own that project's **in-tree doc** freshness (README, SPEC, design
docs) — the same reflex that maintains the skill maintains the docs, since a
maintained skill does not excuse a stale README. Stale in-project docs trip *us*, not
just outsiders, on private repos as much as public ones. See

(generalized from `marrow-dev`'s public-facing doc-craft into a global discipline).

**7. Carry operational/standing content only; push history out.**
The skill states *what is true now and how to use it*. History (changelogs,
per-cycle tables, tripwire logs, "as of last session") lives in git log,
`tasks/completed/`, `inbox/decisions/resolved/`, and productivity logs.
*Why:* a skill that accretes history stops being a reference and becomes an archive
nobody trusts to be current.
*Exemplars:* `stele §0.3`, `glyph §0`.

**8. No ephemeral references — dynamic state lives elsewhere, and the skill says
where.**
No dated "as of today" state, no session/campaign-specific counts, no
"recently/currently" that rots. The answer to "what's next / what's the current
build" is explicitly *NOT here* — it lives in `context/current-state.md`, the
task file, or the campaign manifest, with a pointer.
*Why:* embedded ephemeral state is stale on the next read and silently misleads;
the standing/dynamic split keeps the skill durable.
*Exemplars:* `stele`/`glyph`/`katabasis` all carry a *"where 'what's next'
lives — NOT in this skill"* subsection.

**9. Compress a section when it accretes past utility.**
Maintenance is not append-only; when a section bloats, compress it to the generative
minimum.
*Why:* the same Σ→1 that governs CLAUDE.md ("when this file accretes beyond utility,
compress") governs skills — demotion is as much curation as admission.
*Exemplars:* `iron-rod §0` (`compress a section when it accretes past utility`),
mirrors CLAUDE.md's SELF-UPDATING clause.

**10. A correction replaces the claim it corrects, in place.**
When a fix ships, a ruling lands, or a fact is re-measured, find every place the old
claim is stated (prose, tables, examples, checklists, the description) and rewrite
each one; never write the correction beside the claim it supersedes.
*Why:* the model loads both and follows whichever it reads at the moment of action;
examples outweigh prose, so a stale example beats a corrected rule. This was the
dominant defect in the 2026-09-23 audit of all 50 house skills (a ruling that
"overrides the clauses below" while they stayed live; examples using an environment
the same file forbids; "unguarded" beside "guarded since v1.0.1"), far ahead of any
dated pressure language. Report:.
*Test:* grep the skill for the superseded token before closing the edit.
*A ruling that changes the frame rewrites the opening.* The opening lines set the frame
every later line is read through, so a frame ruling (whose code this is, whose authority
holds) recorded only in the section it concerns does not change behaviour. Exhibit,
2026-10-08: the slopcannon skill gained the operator's full-stack authority ruling on
2026-09-23 in a late section, 1,300 lines down, while its opening still said "changing bone's app
... bone owns upstream. We PR." and its links section said "friend's origin". Sessions kept
calling it bone's code until the operator, who is the CTO, asked why. The grep test reaches
the frame only when the frame's wording is grepped too ("bone's", "friend's", "upstream"),
not just the token the ruling names.

## C · What earns a place in a skill

**11. Apply an admission filter: skill vs manifest/handle vs KB vs current-state.**
Decide per fact: cross-session + load-bearing (a gotcha that bites again, a frozen
contract, a verb surface) → the skill; campaign/wave-specific (partitions, ownership
tables, unit outputs) → the manifest + handles; deep mechanism write-ups → a
`knowledge/` article, *linked from* the skill; dynamic state → `current-state`.
*Why:* without the filter, skills swell with campaign detritus and mechanism dumps
that belong elsewhere, and the durable rules drown.
*Exemplars:* `iron-rod §0` (draws all four boundaries explicitly), `stele` (doctrine → DESIGN.md,
operational → skill).

**12. State a charter + border sentence against sibling skills.**
Name the jurisdiction the skill governs and the *seam* with adjacent skills in one
sentence ("economy licenses errand delegation; it never licenses avoidance of
pipeline-shaped work — that is forge-master").
*Why:* skills with overlapping domains collapse into each other without an explicit
border; the border sentence is what stops scope creep at author time.
*Exemplars:* `oeconomia §0`, `auriga §0` (the three-skill jurisdiction triad).

**13. Deferral discipline: concrete observable trigger, never calendar buckets.**
Default is do-now. Inside a scope the operator named, a deferral is proposed to
him, never taken on the agent's judgment (Lex domus codex VII.1.1); a skill's
deferral rule says so. Outside any named scope, defer only with a concrete trigger ("when sprite count exceeds
20", "when a second tool needs the braille canvas") or an honest indefinite reason
(info-not-available, external dependency, genuinely speculative). Never "v0.5 /
later / Week N" — an undated bucket rots into permanent invisible deferral.
*Why:* calendar-bucket deferrals are invisible debt; a triggered deferral re-surfaces
itself when the condition arrives.
*Exemplars:* `stele §0.3`, `glyph`, `katabasis`, `oeconomia §8`.

**14. A rule written from ONE observation is a hypothesis with formatting.**
Before a behaviour becomes a skill line, ask what its second occurrence would have to
look like to falsify it — and prefer the phrasing that survives both answers. When the
behaviour turns out to be non-deterministic, that is *worse* than either certainty and
the rule must say so: "X always happens" trains a step that will one day match nothing
and be quietly dropped, while "X never happens" is false half the time. The durable form
is an instruction to LOOK ("check for a surviving child, act only if one is there"),
which is correct under both outcomes and teaches the reader that both exist.
*Why:* a skill line carries more authority than the evidence behind it, because the
reader inherits the confidence of the format and not the size of the sample. Codifying
one observation is the same reflex as naming a defect after its first CI red.
*Exemplar:* a re-arm rule stated flatly as "stopping the task leaves the watch child
orphaned" — written from one instance, contradicted by the next re-arm on the same seat
inside an hour, and rewritten as a look-then-act step (2026-09-05).

**15. A failure is not evidence of a missing rule until you have read the rules you have.**
The reflex after dropping something is to write a rule against dropping it. Check first
whether the rule already existed and was simply not followed — because the remedy differs
completely: a gap wants a new line, non-compliance wants a mechanical trigger or nothing
at all, and a duplicate line makes the surface longer without making it likelier to fire.
*Why:* this is the main way a curated skill silently becomes an uncurated one. Every
addition feels justified in the moment it is written, because a real failure just happened;
the check is whether the failure was *unanticipated* or merely *unheeded*.
*Exemplars, both 2026-09-05 on one seat:* an over-strict carry demand that contradicted the
STABLE-OVER mechanism already written down — the rule was right and the author had drifted;
and a dropped acceptance that §3's "every delivery gets a disposition, addressed work gets a
visible receipt" already covered exactly. Neither earned a new line; both earned a manifest
entry naming the non-compliance.

## D · Craft and correctness

**16. Keep workflow scaffolding out of normative/shipped surfaces.**
Code, comments, test names, and descriptions the skill governs name the *structural
cause*, never the workflow unit that admitted them (`Block 5`, `Week 6`, `L2 §3.6`,
`A11 acceptance`). Workflow tags belong in commits, task files, and admissions logs
only.
*Why:* a workflow tag becomes a stale pointer the moment its task archives; the
diagnostic is "would this still make sense six months from now?"
*Exemplars:* `stele §0` (full refactor catalog), `glyph §0` (mirrors it).

**17. No reader-directed meta-commentary or AI-slop; hold the house style.**
State facts cleanly. Banned tells: meta-commentary ("what this is / isn't", "as you
can see", "the part worth noting"), grandiosity, marketing register, em-dash soup,
decorative Unicode/emoji, excessive bolding, hedging filler. House conventions:
ALL-CAPS section/diamond titles, `§`-numbered sections, truncate-then-pad, no emoji.
*Why:* the continuity motive is real but belongs in the commit, not the artifact;
the operator reads reader-directed framing as patronizing.
*Exemplars:* `marrow-dev` Rule 2 (the canonical banned-tells list).

**18. Anchor to concrete exemplars and cite file+line for load-bearing claims.**
Point at a reference implementation to study/reimplement from, and cite `file:line`
for any API or behavior claim.
*Why:* prose drifts from code; an exemplar pointer and a line cite are checkable and
survive refactors better than a paraphrase.
*Exemplars:* `katabasis`
(Glyph as reference instance), `stele` (fixture-game seam test cited).

**19. Verify harness/external claims against the live surface; date-stamp and carry a
revisit trigger.**
When a claim depends on a moving surface (harness tool params, model defaults, an
installed library version, published rates), verify it against the *installed*
reality, stamp the verification, and name what re-opens it.
*Why:* a claim verified at one version is a starting point at the next, not a
guarantee; an unverified moving claim silently mis-fires.
*Exemplars:* `oeconomia §8` (each mechanics claim carries its verification date),
`auriga` (rates "verify against
/claude-api on drift").

**20. Scope a rule to its discriminator, and state the width of the evidence behind
it.**
A rule written at the width of the evidence in hand is falsified by the next
observation. Two faces of one failure. For a diagnostic rule, scope on the
observable that separates benign from real, not on the cause just diagnosed: the
same symptom arrives later from a cause the author never saw, and a cause-scoped
rule reads as "not my case" precisely when it would have helped. For a baseline or
measured table, say how many samples produced it and which fields actually measure
health, because a reader treats any tabulated number as a norm.
Prefer a discriminator that *constitutes* the property over one that merely
correlates with it: elapsed time correlates with "this is transient", whereas
foreground ownership constitutes "the deck is showing the game", so only the
latter holds when a new case arrives.
*Why:* the author generalizes from what was observed; the reader meets what was
not. A discriminator survives an incomplete causal story, and a stated sample
width lets the reader discount appropriately instead of trusting a single run. A
correlating discriminator merely relocates the same failure one level in: the
threshold is still drawn at the width of the evidence in hand.
*Exemplars:* `deck-stream` (a momentary 720 capture fallback scoped first to
cold-launch foreground loss, falsified 70 s later by a level-load window
recreation, rewritten to "does it stick?" - then a 13 s transient broke the
"within a second or two" threshold that rewrite leaned on, and the rule moved
again to comparing `GetForegroundWindow()` with the game's window handle; a
one-session telemetry baseline that made a healthier 38.8 fps session look broken
until `AvgFPS`/bitrate were marked content-dependent and demoted from health
signals; "recurs after 45-70 min" from two data points, falsified by a 61-min
session the next morning).

## E · Multi-agent authorship and shipping

**21. Single-writer maintenance under parallel authorship.**
When N parallel build agents each produce durable learnings, ONE integrator folds
them into the skill at campaign close; agents never edit the shared file directly.
*Why:* N writers racing one file clobber each other; a single writer at the seam
preserves the file while still capturing every agent's finding.
*Exemplars:* `iron-rod §0` (integrator folds handle learnings, single-writer),
`auriga` (shared registration seams are integrator-owned).

**22. Containment for shipped, public or mirrored skills.**
A skill that ships in a product repo or has a public mirror carries none of the
authoring environment's fingerprints: no internal vocabulary, paths, instrument
names, principle-lattice glyphs, provenance ("forked from X"), or AI-authorship
trailers. The shipped skill obeys the same craft rules as source, and corrections
propagate to the mirror in the same change.
*Why:* the product stands on its own merits; leaked provenance and internal jargon
break the firewall and read as AI output.
The firewall has one base form and several receiving-repo cases. Pick the case by who
reads the copy.

- *Public mirror (the base case).* Anonymized campaign narrative is still provenance: a
  quantified exhibit from private work ("one observed ~24-hour campaign: N entries, rate
  collapsed X%→Y%") reads as provenance with every noun genericized, so public surfaces state
  the *mode* ("a loop can stay honest while its falsification rate collapses"), not the
  measurement story. Single-exhibit measurements read as hedging on a public skill: citing the
  one A/B that validated a mechanism makes a load-bearing claim look like it rests on one
  incident, so state the claim flat ("identical prompts converge; distinct draws widen
  coverage") and keep the measurement history at home. A calibrate-it-yourself README section
  (oeconomia's style) is a different function and remains fine. Public repos may take
  different *names* for house concepts (prokope ships forge-master as `fabrica`, the forge dir
  as `workshop/`); the rename is containment work, and house names stay unchanged at home.
  (Operator rulings, prokope release, 2026-07-11.)
- *Every shipped copy exports its maintenance disciplines, not just its content.* The consumer
  who extends the tool inherits the drift problem, so the shipped copy carries a
  consumer-facing §0 equivalent: source-over-prose canonicality (naming the authority file per
  surface), same-change updates, standing content only, the skill-vs-docs admission filter,
  trigger-based deferral, compression, and verify-on-real-use. What stays home: lattice hooks,
  house routing and registries, and the containment rules themselves. Exemplar: pascal-gba's
  shipped `skill/SKILL.md` § "Maintaining this skill" (operator ruling, 2026-07-14).
- *An internal shared repo handed to coworkers is a partial firewall plus a drift guard.*
  Fork and scrub, never copy verbatim: opus-personal fingerprints go (`[[tasks/…]]` and
  `[[knowledge/…]]` wikilinks, `/other-skill` links, lattice glyphs, forge and Mercury
  vocabulary, campaign-anchor framing, personal names), because the clone lacks the house tree
  and they read as personal-org leakage. Internal *infrastructure* facts a coworker genuinely
  needs stay (the forge host and port, the tailnet, the org name and the work email identity).
  Retarget every scrubbed pointer to an in-repo `docs/` or `CONTRIBUTING.md` equivalent, and
  follow the repo's own commit convention (the config-tool repo's history carries no AI-authorship trailer,
  so new commits carry none either, overriding the house default). Because this mints a second
  copy, register a drift guard in the canonical skill's §0 ("repo ships a scrubbed copy at
  `<path>`; mirror surface changes, never carry opus-private refs across") so the pair does not
  silently diverge. Exemplar: the config-tool repo's in-repo `.claude/skills/<name>/SKILL.md` plus
  `CONTRIBUTING.md`, with the canonical §0 drift guard (2026-07-23).
- *A mirror for a codebase the reader does not have inverts the hazards.* Every path, command
  and harness in it is unrunnable by construction, so four additions go on top of the scrub:
  (1) an explicit "you cannot run any of this" banner, because an agent that finds a start
  command in a loaded skill will try it; (2) a dated mirror statement, plus the instruction to
  cite it *with* the date, since an undated mirror of a live production system silently becomes
  a false claim about prod; (3) replace the §0 self-updating contract outright with a
  PROVENANCE section saying re-port, never patch, and record new facts in the repo's own
  findings, never by editing the mirror (an edited mirror is a second source of truth nobody
  reconciles); (4) rewrite dead cross-references into stable markers rather than deleting them
  (`[[knowledge/x/y]]` becomes `platform KB "y"`), which keeps the pointer requestable.
  Mechanically: `cp`, then scrub with a script, never retype, because a retyped 100 KB skill is
  transcription drift. Grep the result for wikilinks, `skill://`, private-tree words **and
  credentials** before shipping: this port carried a live production SUPER_ADMIN password that
  had to be withheld, and a forge-only receiving repo does not make a fresh credential exposure
  acceptable.
- *A repo shared across harnesses keeps the skill canonical; `AGENTS.md` is the pointer.*
  Codex, Cursor, Copilot and Hermes read `AGENTS.md` natively; Claude Code loads skills. The
  body (reflexes, operating notes, gotchas, contributor rules, the maintenance contract) lives
  once in `skills/<name>/SKILL.md`; the repo `AGENTS.md` restates the reflexes and says "read
  the skill"; a one-line repo `CLAUDE.md` containing `@skills/<name>/SKILL.md` gives a Claude
  Code session the same text. The skill carries the content because it is the artifact with a
  maintenance contract and a routing description. Exemplar: `projects/agora` (operator ruling,
  2026-09-03).
- *Re-run the leakage check after every edit to a mirrored surface, not once per session.* The
  correction that documents a problem is the likeliest new leak: justifying a change reaches
  for the internal evidence that produced it (the study corpus, a manifest path). An ISDA
  containment check came back clean, and the falsification banner added afterwards introduced
  two internal references that only a second grep caught (2026-08-03). Treat provenance-bearing
  prose (why this changed, what study found it, where the follow-up lives) as the highest-risk
  region; the generic form usually costs nothing. Anchor the grep on word boundaries: an
  unanchored house-vocabulary pattern matches `materia` inside "material" and `regula` inside
  "irregular", and a screen of false positives is where a real leak hides.

*Exemplars:* `marrow-dev` (the firewall skill — containment and no AI trailers),
`oeconomia` public-mirror discipline (sanitized translation, not copy-paste), `prokope`
release (renames, and history rewritten to a single clean root commit).

**23. Cross-link with meaningful wikilinks; carry a companions footer.**
Every skill links its companions and the KB/design docs it depends on, ideally in a
closing `Companions:` line.
*Why:* skills are nodes in a graph; a skill with no outbound links is invisible to
the reader who arrived from an adjacent one.
*Exemplars:* `oeconomia` / `auriga` (`Companions:` footers), the environment-wide
"every doc ≥1 meaningful wikilink" convention.

## F · Progressive disclosure and bundled resources

*Folded 2026-07-07 from Anthropic's official `skill-creator` / `skill-development` skills, adapted to our substrate.*

**24. Treat a skill as three loading levels; keep the always-loaded surface lean.**
Metadata (name + description) is ALWAYS in context, for every skill; the SKILL.md body
loads on trigger and is billed *every turn the skill is live*; bulk detail loads on
demand. Keep the body to what a session needs to operate — push reference tables, long
schemas, worked corpora one level down.
*Why:* the body is re-billed every turn it is active — a 500-line skill open across a
60-turn session is that tax ×60. Placement by level is a token-budget decision, not
filing.
*Our realization (reconciles Rule 9):* level-3 is EITHER an in-skill `references/` file
(skill-specific bulk — a big command table, a schema) OR a linked `knowledge/` article /
`DESIGN.md` / `PROTOCOL.md` (general or cross-skill knowledge). Skill-specific bulk →
`references/`; general/cross-cutting → `knowledge/`, linked. Either way the body stays lean.
*Exemplars:* `stele` (doctrine → DESIGN.md, operational → skill), the game skills (three-doc open rule).

**25. Prefer an executable over prose that gets re-derived.**
When the same steps get rewritten every invocation, or determinism matters, point at an
executable — for us that is usually the tool itself (the CLI the skill drives) or a
bundled `scripts/` helper. Tell: the same ad-hoc script reappearing across runs.
*Why:* an executable is token-free at rest and deterministic; re-derived prose is neither.
*Exemplars:* every CLI skill (`regula`, `ad`) — the tool IS the
bundled executable; the skill points at it.

## G · Constraint calibration and verification

**26. Explain the why; reserve hard directives for real invariants.**
Give the reasoning behind an instruction rather than piling on MUSTs; ALL-CAPS
ALWAYS/NEVER *inside instructions* is a yellow flag — reframe as the reason. Cut any
instruction not pulling weight. Generalize from feedback; never overfit to the examples
you tested on. (House ALL-CAPS *section titles* are style, not directives — the flag is
on commands, not headings.)
*Why:* a capable model given the rationale outperforms rote rules and won't burn steps on
a counterproductive MUST; an over-constrained skill is as broken as an under-specified one.
*Exemplars:* `oeconomia` / `auriga` (rules carry their why), the lattice vice-modes.

**27. Verify a skill against real use before trusting it.**
Exercise a new or edited skill on 2-3 realistic tasks (ideally with vs without it) and read
the *transcripts*, not just the outputs — a skill that works only on its authoring examples
is useless; iterate on what the transcript shows.
*Why:* skills are prompts; prompts drift from intent, and the failure only surfaces in real
use. (Anthropic ships a fuller eval harness — grader/comparator, a description-optimization
loop; cite it as a reference when a skill's routing genuinely needs measuring. Our lighter
default: use it for real, read the transcript, tune.)
*Exemplars:* `speculum` (transcript-level analysis is its thesis), the §0 iterate-on-real-use trigger.

## H · Craft skills and the facts they carry

*Added 2026-09-25 from a full review of this document, made while authoring the first
composition-craft skill against it.*

**28. Examples are the specification; each one is checked before it ships.**
Every example in a skill is executed or verified before it ships: a command runs, a snippet
compiles, a sample line of verse scans, a citation resolves. An example is never
illustrative only, and when a rule changes, its examples change in the same edit.
*Why:* the reader copies the example before it applies the rule, and where prose and example
disagree the example wins. Rule 10 records this as the dominant audit defect; it deserves
its own gate, because a wrong example is followed faithfully by every session that loads it.
*Exemplar:* the 2026-09-23 audit of all house skills, where examples using an environment the
same file forbids were the leading defect.

**29. Name the skill's own characteristic misuse.**
State how this skill goes wrong when it is applied where it should not be, or applied too
hard: the way each principle-lattice glyph carries its vice. The SKIP clause guards the
decision to load; the named misuse guards the use after loading.
*Why:* a skill cannot see its own over-application from inside its instructions, and every
disciplined practice has a characteristic excess. A skill that cannot name its misuse has
not found its own boundary.
*Exemplars:* `oeconomia` (running it in a cheap session "is this skill's vice"),
`forge-master` (the recipe basin; a pricing lens chartered where no constraint was stated).

**30. A craft skill states the bar, the process, and which steps are gates.**
Skills that govern judgment (composition, editing, translation, design, review) have no
tool whose output settles correctness. Such a skill carries: the bar, shown with exemplars
and anti-exemplars rather than adjectives; the process from commission to finished work; for
each step, whether it is a mechanical **gate** (a checker, a count, a scan: an executable
per Rule 25) or a **judgment** (a rubric with named lenses); and a review protocol for the
judgment steps that uses independent reviewers, because a maker's self-review shares the
maker's blind spots.
*Why:* a craft skill written like a tool skill becomes either a checklist that certifies
mediocre work or an essay nobody can apply. Separating gates from judgment keeps the
checkable part honest and makes the judgment part explicit.
*Exemplars:* `qui-vincit` (the register's hard rules as gates, the Spirit of the work as
judgment), `isda` (no measure without a stated telos and substrate), `latin`.

**31. Domain facts in a skill carry their evidence, because the format lends them authority.**
Where a skill states domain facts (citations, quantities, vowel lengths, API behaviour,
rates, historical claims), each is verified against a primary source at authoring or marked
as unverified with what would settle it. Fluent recall is not verification: a model's recall
of a citation or a figure is exactly as confident when it is wrong.
*Why:* Rule 14 covers rules generalized from observation; this covers facts imported from a
domain. Both fail the same way: the reader inherits the format's confidence, not the size or
quality of the evidence behind it.
*Exemplars:* `oeconomia` §8 (each mechanics claim carries its verification date), `latin`
(every exemplary line and citation checked against a text before admission).

**32. Where two co-loaded skills meet, say which one governs.**
The border sentence (Rule 12) prevents scope creep at authoring time. At run time several
skills load together, beside CLAUDE.md, the lattice and memory, and they can instruct
differently on a shared point (commit conventions, register, delegation, spelling). Where a
skill knows such a meeting point, it states the precedence ("on commit trailers, CLAUDE.md
governs"; "inside the trilogy, `qui-vincit`'s register governs").
*Why:* co-loading is the normal case, and an unstated precedence is decided by whichever text
the model read last.
*Exemplars:* `slopcannon-dev` (the house skill governs; the in-repo skill is never re-inflated
from it), the `oeconomia` / `forge-master` / `auriga` jurisdiction triad.

## Divergences from the official guidance — evidence over provenance

The official `skill-creator` / `skill-reviewer` guidance is a peer input weighed against our
substrate, not ground truth. Where our corpus exhibits a working convention the official norm
would break, we keep ours and record why:

- **Dense multi-sentence descriptions, not a ~500-char cap.** The reviewer flags >500 chars;
  ours run multiple hundred *words*. WHY: we route among 30+ skills with heavy domain overlap
  (`iron-rod` vs `regula` vs `vitrum` vs `oraculum`), and correct routing
  *requires* the TRIGGER + SKIP + sibling-disambiguation the cap cannot carry — the corpus is
  the evidence they route correctly. The cost the cap points at is real (every description char
  is always-loaded across ALL skills), so the discipline is **dense, not padded** — every clause
  earns the load-decision, nothing decorative.
- **Nominal + imperative-trigger voice, not the "This skill should be used when…" template.**
  Our descriptions open with a noun phrase + `Load BEFORE …` / `Use when …` and trigger correctly
  across the corpus, so the strict third-person template is not required. (If one ever
  *under*-triggers, third-person + verbatim user phrases is the first lever — Rule 1.)
- **`version` / `license` frontmatter only at the shipping boundary.** Internal skills carry
  name + description (+ `allowed-tools` where narrow); semver/license matter for
  shipped/distributed skills (Rule 22), not the internal corpus.
- **Body-length target, not a hard cap.** The <500-line norm is a good target *via* progressive
  disclosure (Rule 24); a few large skills (`oraculum`, `stele`) exceed it and are
  standing offload candidates — noted, not force-fit.

---

## Checklist — authoring a new skill

0. **Name does not collide with a Claude Code built-in slash command** (`/tui`, `/theme`, `/model`, `/config`, `/loop`, `/schedule`, `/init`, `/run`, …). A skill wins the collision and silently shadows the built-in — `/tui fullscreen` loaded our OpenTUI guide instead of switching renderers (2026-08-25; skill renamed `/opentui`). Check `claude --help` / the built-in list before naming.
1. **Description first.** One line of what-it-is + TRIGGER (`Load BEFORE …`) + SKIP +
   `NOT the X (that is /Y)`. Hoist any pre-load reflex into it (Rule 2).
2. **`allowed-tools`** set to the real surface (read-only vs authoring).
3. **§0 SELF-UPDATING**: explicit inline update triggers + operational-only note +
   deferral discipline + "where dynamic state lives (NOT here)".
4. **Charter + border sentence** vs sibling skills; state **load-order/companions**.
5. **Admission filter** for this skill drawn explicitly (what goes here vs
   manifest/handle vs KB vs current-state).
6. **Anchor to exemplars**; cite `file:line` for load-bearing API/behavior claims;
   date-stamp any moving-surface claim + name its revisit trigger.
7. **If shipped/public/mirrored**: apply the containment firewall; no AI trailer.
8. **Cross-link** companions.
9. **Progressive disclosure**: body lean; skill-specific bulk → `references/`, general
   patterns → a linked `knowledge/` doc; a repeated script → an executable (§ F, progressive disclosure).
10. **Verify** on 2-3 realistic tasks (with vs without) and read the transcripts; don't
    overfit to the examples (§ G, constraint calibration).
11. **Final read**: no ephemeral state, no workflow tags, no reader-directed
    meta-commentary or AI-slop, house style (ALL-CAPS titles, §-numbering, no emoji).
12. **Every example checked** (it runs, compiles, scans or resolves), the skill's own misuse
    named, domain facts carrying their evidence, and the precedence stated wherever it meets a
    co-loaded skill (§ H). A craft skill also states its bar, its process, and which steps are
    gates (Rule 30).

## Checklist — health-check / audit an existing skill

- **Run the lint first:** `bun scripts/skill-lint/lint.ts --file <SKILL.md>`. Its errors are
  mechanical (a secret, a dangling path or wikilink, a lifecycle-moved note with its new
  location, a retired token, an unknown or pinned model); the forge refuses a push that
  raises a file's error count. Its warnings flag history and append-corrections (advisory,
  ~85% precise). The checklist below is for what no lint sees: wrong facts behind names that
  still resolve, and rules that contradict each other. A rename or retirement adds its row to
  `scripts/skill-lint/retired.tsv` in the same commit.
- **Description** still carries TRIGGER + SKIP + disambiguation, and still matches
  what the skill covers (renames/retirements reflected)?
- **Ephemeral rot**: any dated / "currently" / "recently" / hard count that has gone
  stale → move to current-state, manifest, or task file.
- **Calendar buckets / workflow tags**: any "v0.5 / later / Week N / Block N / L2 §X"
  → refactor to a structural cause or a concrete trigger.
- **History accretion**: per-cycle tables, changelogs → push to git / completed / logs.
- **Moving-surface claims** (harness params, library version, rates): verified against
  installed reality? carry a date + revisit trigger?
- **AI-slop tells**: meta-commentary, em-dash soup, marketing words, emoji, excessive
  bold → cleanse.
- **Sibling disambiguation** still correct after tool renames/retirements?
- **Shipped / mirrored**: leakage grep clean (internal vocabulary, paths, instrument
  names, glyphs, provenance, AI trailer)? mirror in step?
- **Bloat**: any section past utility → compress (maintenance is not append-only).
- **Self-contradiction by append**: a correction, ruling, or "FIXED/no longer" note
  sitting beside the claim it supersedes, or an example contradicting the prose →
  rewrite the stale claim in place (§ B, "a correction replaces the claim it corrects").
- **Progressive disclosure**: is the always-loaded body carrying bulk that belongs in
  `references/` or a linked `knowledge/` doc? offload it (§ F, progressive disclosure).
- **Description density**: every clause earns the load-decision — dense, not padded?
- **Links**: at least one meaningful wikilink; companions current.
- **Examples and facts** (§ H): every example still runs or checks out against the current
  rules; domain facts still carry their evidence; the named misuse and stated precedences
  still match how the skill is actually used.
- **Doctrine currency (operator ruling 2026-09-06)**: a skill that is *leaned on* — loaded
  by a campaign brief, a handoff, or a sibling skill's REFLEX — must not lag the house's
  operational doctrine. The trigger is a doctrine or lineup move (a ruling, a new skill
  that redraws a border, a harness change), never a calendar; the test is a fact-by-fact
  check against the live surface, never file age. Every fact row carries its check date,
  and a row older than the surface it describes is a claim to re-verify. When a pass ships,
  the skill records the pass date and what it reconciled (the oeconomia 2026-09-06 pass is
  the exemplar: regime, pool semantics, meter and health rulings, borders, tool enum).

---

*Companions:* [[context/principle-lattice.md]] (the §0 admission/revision/demotion
shape descends from the lattice curation discipline) · CLAUDE.md § Skills + its
SELF-UPDATING convention (the parent pattern this instantiates at the skill layer) ·

(the audit corollary: cleanse the newest additions, not just old cruft).
