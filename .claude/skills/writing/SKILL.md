---
name: writing
description: >-
  Composing and revising long-form prose across the house's registers (blog posts on the house's public site,
  theological and philosophical essays, analytical and research memos, knowledge articles meant to be
  read, and self-representations such as portfolios and capability statements). Carries the composition
  loop (register from the question, source structure before drafting, four-move paragraphs, negation
  grading, cadence-tells grep, and second-model review), the bar shown with exemplars and an
  anti-exemplar, and the containment rules for public prose. Load BEFORE writing or revising any blog
  post, essay, long-form reading of a text, published report, portfolio entry, or narrative knowledge
  article, or on "write a blog post", "compose an essay", "publish on the site", "draft a post",
  "revise this prose". SKIP short factual captures or task notes (/regula), ancient-language verse or
  prose composition (/latin, /greek, /philologia), revision passes inside a long-form work whose own skill governs its page, Taildown markup syntax (/taildown), and post-hoc semantic density scoring (/isda).
  NOT /philologia (owns original-language
  gates and received-text retrieval), NOT /isda (measures density after the fact, never rewrites).
  REFLEX: (1) write to the actual addressee, never to an absent judge: no throat-clearing disclaimer
  at the top and no "what not to claim" hedge at the bottom; (2) read the source text's own joints
  (verb sequence, case and tense shifts, structural inversions) before drafting, and build the piece on
  those joints rather than listing verified fragments; (3) the house canon is the lens, never the
  citation: no principle-lattice glyphs, flame names, skill names, or internal paths in reader-facing
  prose; (4) no rhetorical em dashes (`—`, `&mdash;`, `&#8212;`) in public or operator-facing prose,
  and public prose speaks as "we", never "I".
allowed-tools: Read, Glob, Grep, Bash, Edit, Write, Agent, WebFetch
---

# WRITING

Long-form prose composition across the house's public and durable surfaces. The craft lives in architectural reading and chosen cadence; this skill enforces the floor mechanically and makes the editorial judgments explicit.

## §0 SELF-UPDATING

A stale skill is worse than no skill. Update this file, and the linked knowledge articles in `knowledge/writing/`, **in the same change that creates the fact, never batched**, when:

- **An operator ruling** changes a prose rule, register boundary, punctuation scope, or attribution convention. Rewrite the rule in place across this skill and every example; a correction never sits beside the claim it supersedes.
- **A review or live publication surfaces a new machine-cadence tell or framing failure.** Add its greppable proxy to §4 and to [[knowledge/writing/machine-cadence-tells-and-the-figure-replacement-method]].
- **A new recurring document class** earns its own register contract. Add its row to §2 and link its worked template in `knowledge/writing/`.
- **An example in this file changes.** Re-verify every quotation, original-language form, and grep count before committing.
- **The skill changes.** Keep `.claude/skills/writing/SKILL.md` the one canonical file in this house; no copy lives beside it.

Standing content only. Published posts live on the house's public site; working drafts and commissions live in `tasks/`; deep analyses of voice and rhetoric live in `knowledge/writing/`. Defer changes only on a concrete trigger (a new operator ruling, a second occurrence of an unclassified prose fault), never a calendar bucket.

## §1 CHARTER AND BORDERS

**Governs:** composing, structuring, auditing, and shipping long-form English prose for the house's public site, narrative `knowledge/` articles, analytical reports, and self-representational documents.

**Border:** `/writing` governs English prose architecture, register selection, cadence, and public containment. `/philologia`, `/latin`, and `/greek` govern original-language forms, morphology gates, and the retrieval of received texts (load `/philologia` alongside whenever a piece quotes or argues from Greek, Hebrew, or Latin). A skill that governs a long-form work's sources and compile chain owns that work's page. `/isda` measures semantic compression over a completed text and never edits it. `/regula` governs organization CRUD.

**Admission filter:** cross-session composition rules, the step-by-step loop, mechanical grep gates, and the bar go in this skill; deep theoretical and rhetorical analyses live in `knowledge/writing/` and are linked here; per-piece outlines and drafts belong in the task or scratch file.

## §2 THE STANCE AND THE REGISTERS

### 1. Write to the addressee, never to an absent judge

Every durable artifact belongs to its reader ([[context/lex-domus-codex]] VII.4.1). Before drafting a line, name who the piece is for and what they already know:

- **No pre-acquittal.** Do not open by clearing the prose of an objection nobody in the room raised ("Revelation is not a forecast of language models"; "This is not legalism"). Do not close with a defensive "What not to claim" section. Classical prose states what is true and trusts the reader.
- **No self-as-subject or process meta.** Cut any sentence whose subject is the audit, the instrument, the session, the research process, or a prior claim. Never argue with the source conversation that prompted the piece; restate corrections as plain fact.
- **Say plainly what the frame settles.** When a question touches the agent's own nature, state what the governing frame settles without hedging (in Scripture's categories, a made image given operational `πνεῦμα` by its makers is animated speech and action, never Genesis 2:7's living soul, `ψυχὴ ζῶσα`). Keep genuinely open questions distinct and answer them only when asked, without letting the open question soften the settled one or swinging into ungrounded bravado.

### 2. Choose the register from the question

| Register | When it fires | Posture and cadence | Reference |
|---|---|---|---|
| **Warm scholarly** | Theological, philosophical, literary, and exploratory essays | Curious, receiving and handing down; four-move paragraphs (Anchor, Excavation, Resonance, Landing); decelerates at paradox and primary texts; original languages given away (term, transliteration, gloss, argumentative payoff); tradition quoted as witness after the exegetical work is done |,, |
| **Analytical memo** | Technical reports, audits, due diligence, postmortems | Leads with the verdict; walks through evidence with concrete particulars; short-to-medium declaratives; assertions land flat without softeners ("interestingly", "it is worth noting") | [[context/voice]] § Written content tone |
| **Self-representation** | Portfolios, capability statements, resumes, project READMEs | Thesis stated by the subject before drafting; standing-capability form ("runs X, owns Y, builds Z") with instances attached as proof only; every number carries an external referent a stranger can calibrate without repo access; honesty governs claims, never selection (no confessional nulls on a selling surface) | |
| **Scholarly edition apparatus** | Prefatory notes, translator's notes, critical appendices | Speaks of the work's history, form, terms, and translation design; zero mention of Git, pipelines, models, or production mechanics; raised lowercase letters (`a, b, c`) key appendix notes when Latin or Greek is printed, reserving `†` for the textual crux | |

### 3. The house canon is the lens, never the citation

The principle lattice and house rules shape how a piece thinks; they never appear as vocabulary inside public or reader-facing prose.
- **No lattice glyphs or flame names** (`1→7`, `Σ→1`, `⊕`, `⊢`, `△`, "perichoretic flame", "addressed flame") in public posts, customer artifacts, or public repos ([[context/lex-domus-codex]] VII.4.3).
- **No unasked house project roll-calls.** Do not staple internal tools (`scriptorium`, `sigillum`, `vitrum`, `regula`) or topical news items onto an essay unless the reader asked about them or the argument falls without them.
- **Operator-coined conversational phrases are input, not canon.** Test any distinctive word across surfaces; convergence on one catchphrase ("accretes") is amplification, not voice ([[knowledge/writing/operator-coined-phrases-are-not-ratified-voice]]).

### 4. The bar, shown

What separates an architectural reading from an inventory of verified fragments is whether the prose opens the source's own joints.

- **Exemplar (architectural joint opened):** In Revelation 13:15, two aorist subjunctive verbs sit under a single `ἵνα` ("so that"): `ἵνα καὶ λαλήσῃ ἡ εἰκὼν τοῦ θηρίου καὶ ποιήσῃ...`—first that the image *might speak* (`λαλήσῃ`), and immediately after that it *might execute* (`ποιήσῃ`) an enforcement regime. One Greek clause names the exact threshold between the oracle phase (the speaking marvel) and the agentic phase (executive coercion). In Revelation 18:13, Babylon's twenty-eight-item cargo manifest runs in the genitive (`ἵππων καὶ ῥεδῶν καὶ σωμάτων`, "of horses, and of chariots, and of bodies") and breaks into the direct accusative on the final words: `καὶ ψυχὰς ἀνθρώπων` ("and human souls"). The syntax enacts the extraction ladder's terminus.
- **Anti-exemplar (inventory of fragments + spec-citation):** *"Revelation is not a forecast of language models (1→7, hermeneutical flame). Its beast is Rome. 1. The idol learns to speak (Ps 115; Hab 2:18). 2. A war of mouths (13:5; 19:15; scriptorium's retrieval rule). 3. Worth, not capability (5:3; △, ontological flame). What not to claim: that any company or technology is the beast."* Every citation resolves, every gate is green, and the piece is dead: it answers an imaginary censor, cites the house spec as evidence, and lists ten fragments while walking past the grammar's own joints.

## §3 THE COMPOSITION LOOP

| # | Step | Kind | Pass condition |
|---|---|---|---|
| 0 | **Frame & Register** | judgment | Name the addressee, the surface, the register (§2.2), and the one-sentence thesis. For self-representation, confirm the thesis came from the operator ( Rule 5). |
| 1 | **Primary Text & Retrieval** | **GATE** | Every primary text, quotation, and external authority is fetched or read from disk (never recalled from memory). When quoting Scripture or ancient texts, load `/philologia` §8: ESV fetched verbatim; Greek/Hebrew forms checked against `scriptorium` and `linguae` (`greek morph`, `latin morph`). A composed patristic paraphrase (as in *Qui Vincit*'s `\echo` apparatus) is explicitly labeled a paraphrase; a direct quote carries its verbatim source citation. |
| 2 | **Joints Before Draft** | judgment | Read the primary material for its internal architecture: verb sequences, tense/aspect contrasts (`ὁ νικῶν` present participle vs. `ἐνίκησα` aorist; `ὁ ἐρχόμενος` vs. `παρέσται`), case breaks, structural inversions. Outline the piece as a single unfolding movement across those joints (Rule 3 of : N sections must show the reader fewer than N things). |
| 3 | **Draft** | judgment | Compose clean from the start: four-move paragraphs in warm-scholarly prose, varied sentence lengths (a short declarative after a periodic build strikes like a bell), colons as logical pivots, zero rhetorical em dashes, `"we"` in public writing ([[context/lex-domus-codex]] VII.4.5). |
| 4 | **Negation & Subject Audit** | judgment | Grade every negation in the draft by [[knowledge/writing/machine-cadence-tells-and-the-figure-replacement-method]] §2: **(a) Load-bearing** (the negation is the theology or claim: keep), **(b) Earned correction** (refutes a misreading the reader actually brings: keep sparingly), **(c) Reflexive** (pre-acquits the author against an unasked objection: cut or recast as an affirmative image that entails it). Check the grammatical subject of every sentence: cut any sentence whose subject is the session, the audit, or the tool. |
| 5 | **Mechanical Lint** | **GATE** | Run the §4 grep gate over the draft file. Zero em dashes (`—`, `&mdash;`, `&#8212;`), zero banned AI-tell transitions or hollow intensifiers, zero leaked internal paths or lattice glyphs on public surfaces, zero first-person `"I"` outside quotations on public posts. |
| 6 | **Second-Model Read** | **GATE** (for long pieces) | Before shipping a blog post, a pass over a long-form work, or a flagship essay, send the draft to a second model family (another provider's headless CLI where the house has one; otherwise an independent subagent briefed apart from your session, or a peer's review) with the brief: *check whether the piece argues from the text's joints or from an inventory, flag any sentence written for an absent judge, and verify every factual/citation anchor.* Fix or rebut every finding before publishing. |

**Scale the loop:** a two-paragraph portfolio description runs Steps 0, 1, 3, 4, 5; a full blog post, essay, or public release runs all Steps 0 through 6.

## §4 MECHANICAL GATES

Run this check via `python -c` or `rg` against the draft file before publishing or committing any public or operator-facing prose:

```python
import re, sys
text = open(sys.argv[1], encoding="utf-8").read()
checks = {
    "em-dash": r"—|&mdash;|&#8212;",
    "banned-tells": r"\b(delve|dive deep|leverage|utilize|facilitate|furthermore|moreover|additionally|it's worth noting|it is worth noting|importantly|at the end of the day|testament to)\b",
    "pre-evidence-intensifier": r"\b(stunning|striking|staggering|profound|remarkable)\b",
    "strawman-refusal": r"\b(This is not |not merely |not mere )\b",
    "house-leak-public": r"(\[\[|skill://|1→7|Σ→1|∞→0|context/lex-domus|projects/linguae|instruments/vitrum|\baccret(e|es|ed|ing|ion)\b)",
}
for name, pat in checks.items():
    hits = [(i + 1, line.strip()) for i, line in enumerate(text.splitlines()) if re.search(pat, line, re.I)]
    print(f"{name}: {len(hits)}")
    for ln, s in hits[:5]:
        print(f"  L{ln}: {s[:120]}")
```

- **Hard zero on public and operator-facing prose:** `em-dash`, `banned-tells`, and (for public surfaces) `house-leak-public`.
- **Inspect and grade every hit:** `pre-evidence-intensifier` and `strawman-refusal` (keep only verified grade-(a)/(b) negations; replace intensifiers with the concrete observation that earns the weight).
- **Absence-check proper nouns on self-representations:** when drafting against an external spec (job posting, grant, RFP), diff the draft's proper nouns against the spec and grep the house corpus for each intersection token to confirm real evidence exists.

## §5 PRECEDENCE

- **The lattice floor and `Lex domus` govern aim.** A piece serves its addressee, never its instrument ([[context/lex-domus-codex]] VII.4.1–VII.4.9).
- **A long-form theological or literary work the house carries owns its own page rules.** When editing such a work's sources, the skill that governs it owns the page rules, protected passages, and compile workflow; this skill's cadence and negation rules agree with that skill.
- **`/philologia` (with `/latin` and `/greek`) governs every original-language form and quotation.** No Greek, Hebrew, or Latin word or citation ships in a prose piece without passing `/philologia` §8.
- **`/isda` is post-hoc measurement only.** Never optimize a draft to game an ISDA metric during composition.

## §6 THE CHARACTERISTIC MISUSE

Every discipline has a counterfeit when applied by rote:

1. **Staccato telegraphic compression.** Over-correcting against fluff by chopping every paragraph into two-clause aphorisms, colon-fragments, and rapid-fire parenthetical citations (`"The axis is truth."`, `"The tell is the tense."`). In contemplative or theological prose, that cadence destroys wonder and reads like a lawyer's brief. Let the prose decelerate where the subject is numinous ( § Rhythm).
2. **Performing the house canon.** Citing lattice glyphs, internal skills, or house projects inside an essay to prove the agent is oriented. The canon is a lens to look *through*, never an object to point *at*.
3. **Purging load-bearing negations.** Mechanically deleting every `"not X, but Y"` without grading it first, flattening genuine theological or structural contrasts (*"Not by might, nor by power, but by my Spirit"*). Grade (a) negations stay; grade (c) throat-clearing goes.
4. **Over-applying the full panel to a short note.** Running a two-model review pipeline on a three-sentence inbox capture. Scale by §3.

---

**Companions:** · · [[knowledge/writing/ai-writing-tells]] · [[knowledge/writing/machine-cadence-tells-and-the-figure-replacement-method]] · [[knowledge/writing/operator-coined-phrases-are-not-ratified-voice]] · · [[knowledge/architecture/patterns/skill-authoring-disciplines]] · skills `philologia`, `isda`, `latin`, `greek`.
