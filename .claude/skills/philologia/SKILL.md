---
name: philologia
description: >-
  The base the house's language skills share (/latin, /greek; Hebrew and Aramaic join as /hebrew): the
  stance, the composition loop by kind of step, the review panel, precedence among co-loaded skills, the
  characteristic misuse in general form, and the two acts no single language owns, pieces in more than one
  language and the reading of received text. It has no instrument, lanes or gates of its own; each language
  skill carries those. Load WITH any language skill, and on its own BEFORE composing a piece that mixes
  languages, BEFORE any claim about a Greek, Hebrew or Latin word in the trilogy or the house's writing, and
  BEFORE quoting received text in an original language. SKIP work inside one language that its own skill
  covers without a cross-language or reading question. NOT /latin or /greek (their gates and lanes), NOT the
  scholar agent (research reading; it loads this skill), NOT /qui-vincit (the trilogy's register governs its
  page). REFLEX: (1) a deliberate choice is never an error and a craft error is never a choice: the test is
  whether the register or master was named before a reviewer objected; (2) a green gate is the floor, never
  the bar; (3) received text is retrieved and cited, never recalled, and a claim about a form rests on a
  printed instrument reading or a named grammar.
allowed-tools: Read, Glob, Grep, Bash, Edit, Write, Agent, WebFetch
root: [projects/linguae]
---

# PHILOLOGIA

What every house language skill shares, and the two acts that belong to none of them alone.

## §0 SELF-MAINTENANCE

A stale skill is worse than no skill. Update this file **in the same change that creates the fact** when:

- **An operator ruling** touches the stance, the panel, delivery or privacy for more than one language.
  Rewrite the section in place; a correction never sits beside what it corrects.
- **A language skill is admitted** (the next is /hebrew). Add it to the description, §1 and §6, and check
  that no language-specific rule has leaked into this file.
- **A rule in a language skill proves general** (it fires in a second language). Move it here and leave a
  pointer; one copy only.
- **The reading act's sources change** (a new edition on disk, a scriptorium verb, a versification map).
  Update §8.
- **The shared contract changes** (ledger header, line key, exit codes, tiers). It is described in the
  instrument README, never restated here; update the pointer in §4 if its home moves.

Standing content only. Pieces live in the corpus; commissions in `tasks/`; measured numbers in the
instrument README.

## §1 CHARTER AND BORDERS

**Governs:** the stance (§2), the loop by kind of step (§3), the panel (§5), precedence (§6), the misuse
(§7), reading received text (§8), and pieces in more than one language (§9).

**Border:** each language skill governs every line in its language: its instrument, its gates, its lanes,
its bar shown with its own exemplars, its error classes and the local face of the misuse. This skill never
names a verb, a meter or a vowel length.

**Load order:** a language skill loads this one with it; the stance and loop here are read first, the
language skill's gates second.

## §2 THE STANCE

1. **Register, dialect and dress are instruments; the standard is effect.** Nothing has a house default
   (operator rulings: for Latin, /latin §2; for the sister languages, D4 and D5 of 2026-09-28,
   ): each piece declares its
   profile in the brief (Latin period and orthography; Greek dialect; Hebrew dress and reading tradition),
   and the declared profile is the background against which a departure is legible.
2. **The held distinction.** A deliberate choice is never an error; a craft error is never a choice. The
   test: *could the composer name, before review, the register or master whose practice this is?* If the
   name is found only after a reviewer objects, it is an error being defended. Choices are recorded in the
   piece's ledger when made.
3. **The bar.** What the lines that hit share, in any language: the load word last; one broken expectation
   inside a strict form; a grammatical shift that enacts the claim; compression; a point earned by what
   precedes it. Each language skill shows it with its own fetched and gated exemplars and one invented
   anti-exemplar that passes every gate and says nothing.
4. **Aim at the answer, not at rivalry.** A commission names its addressee. A piece that answers a master
   states before drafting, in one testable sentence, the respect in which it tries to exceed the model; a
   reader other than the composer judges it. The certifier is taller than the certified.
5. **The order inside a line:** correctness of the language, then clarity, then fitness, then ornament,
   then rhythm. An ornament bought with an earlier rung is a vice; idiom is never traded for rhythm.

## §3 THE LOOP, BY KIND OF STEP

The language skill supplies each gate's command; the step and its kind are shared.

| # | Step | Kind | Pass condition |
|---|---|---|---|
| 0 | Brief | judgment | Lane; form by structure; declared model; addressee; res; **profile**; delivery; translation mode; length. At most one discriminating question to the operator |
| 1 | Invention | judgment | Res in one sentence; for an answer poem, the model, the joint and the stated respect |
| 2 | Model text | **GATE** | Every model and exemplar text is on disk with its source named; none is recalled |
| 3 | Argument | judgment | The movements argued in the language itself, constructions chosen before words |
| 4 | Draft and copia | judgment | Composed in the language; a line not immediately right gets alternatives, scanned together; the ledger keeps them |
| 5 | Scan | **GATE** | The language's scan exits 0, or each exit-2 item is confirmed with a precedent |
| 6 | Readings | **GATE** | Each printed reading (and, where the scan prints one, each syllable's reason) is the one intended |
| 7 | Morphology | **GATE** | Every form resolves to the lemma and parse intended, or is a sourced coinage |
| 8 | Grammar audit | judgment, by checklist | The language skill's error classes |
| 9 | Sound | judgment | Read aloud in the declared pronunciation; the operator's ear governs |
| 10 | Panel | judgment; **dispositions are a GATE** | Every finding fixed (and steps 5 to 7 re-passed) or rebutted with a precedent |
| 11 | Apparatus | **GATE** | Every claim in the notes checked against the text and its source; every citation resolves |
| 12 | Translation | judgment | After the piece is final; mode named; the reading chosen for an ambiguity noted |
| 13 | Delivery | craft, checked from the output | Typeset, spoken, sung or inscribed, checked in the rendered artifact |
| 14 | Record | **GATE** | Piece, ledger, last passing scan and panel dispositions filed together in the corpus |

**After any edit, steps 5 to 8 run on every line:** a change breaks agreement at a distance, and a ledger
confirmation lapses on any line whose text changed.

**Scale the loop:** a motto runs 0, 1, 3, 6, 7, 8 and one lens; an epigram runs 0 to 8, two or three lenses,
11 to 14; lyric and anything longer runs every step, with two model families on the language lens.

## §4 THE SHARED CONTRACT

Every language instrument emits through one contract (the confirmation item, the line key, the ledger, the
exit folding): exit 0 pass, 1 no fit, 2 needs confirmation; tiers `attested` and `generated`; one ledger per
piece, whatever its languages, keyed by the line key that spans scripts. The contract is described in the
instrument README (`projects/linguae/README.md`, "Layout" and "Using it") and defined in
`projects/linguae/src/core/contract.ts`; no skill restates it.

## §5 THE PANEL

- **Lenses:** the prosodist; the language lens (Latinist, Hellenist, Hebraist); the rhetorician; a hostile
  reader of the lane's period and school; a modern English reader. Each reviewer receives the text, the
  brief and the ledger, never the composer's self-assessment or another reviewer's output. The charters
  live in each language skill's `references/review.md`.
- **Routing** (under /oeconomia): the language lens and the hostile reader go to the strongest Claude tier
  with `model:` explicit; a second, independent language lens goes to another model family where the house has one (a
  headless agent CLI of another provider). Two instances of one family are one witness: without a second
  family, run the lens on a different Claude tier and record the panel as one family. A dispatch wrapper
  that writes a `.dispatch/` folder in its cwd needs the piece's `.gitignore` to cover it before staging.
- **Dispositions:** a table of finding, then fixed (with the ledger reference) or rebutted (with the
  precedent). An unanswered finding blocks delivery. A reviewer's citation is input, never verified by
  being cited: a rebuttal or a note that leans on one checks it on disk first.
- **Stop rule:** later passes read the changed lines and the whole piece once more, by a reader who has not
  seen the earlier reviews. The piece ships when a pass finds nothing above minor that is not rebutted.

## §6 PRECEDENCE

- **The lattice floor governs aim.** A piece serves its addressee, not its instrument.
- **The operator's rulings** govern over any reference or knowledge text that states a default.
- **The language skill governs every line in its language**; this skill governs what is shared.
- **/qui-vincit:** inside the trilogy its register governs the English and the page; received text is
  quoted and verified, never recomposed; text *composed* for it passes the language skill's gates.
- **/ludus** governs every speech and music render; the language skill supplies only pronunciation.
- **/forge-master** governs panel topology when the panel runs as a pipeline; **/oeconomia** governs model
  naming and routing. These skills govern the lenses and the bar.
- **Sigla:** raised letters key an appendix; † is reserved for the crux
.
- **CLAUDE.md** governs commits.

## §7 THE MISUSE

A language model composes the centroid of its corpus by default: the phrase most often seen, the figure a
handbook lists, the word the lexicon happens to know. Its faces, in every language:

1. **Resemblance as the bar:** a line judged by how much it sounds like the canon.
2. **Figures as a checklist:** ornament chosen from a catalogue, not for the function a line needs.
3. **The green gate read as quality:** diction drifting toward words the instrument knows and variants that
   scan, instead of lines that are better.
4. **Borrowed diction without purpose:** a phrase lifted whole from the model because it fits the meter.
5. **The canon as addressee:** a piece aimed at a master instead of at the person it is for.
6. **Licence-lawyering:** an error defended as a choice by naming a register after a reviewer objects.
7. **The panel as addressee:** a piece composed to be annotated, every choice declarable and every echo
   citable, its conceit stated so a note can name it. Each line passes; the whole reads as assembled, not
   spoken. A filler or repetition finding is never rebutted by calling it deliberate.

Each language skill names its local face (Latin: Nosoponus, Ciceronianism; Greek: the Homeric cento and
hyper-Atticism). **Over-application:** a five-lens panel on a two-word motto. Scale by §3.

## §8 READING RECEIVED TEXT

- **Retrieved, never recalled.** A quotation comes from a text on disk or fetched, with the edition named:
  the Bible through scriptorium (`projects/scriptorium`: the WLC with MACULA's analysis, the SBLGNT, the
  Vulgate and English versions, all keyed to MT and NA verse numbers through the versification map in
  `projects/linguae`); Greek and Latin verse through the scanned corpora the instrument benches on; anything
  else fetched and cited.
- **The ESV is fetched, never on disk** (scriptorium carries only the open-licensed English versions). Fetch
  it from BibleGateway (`https://www.biblegateway.com/passage/?search=<ref>&version=ESV`) and ask for each
  verse verbatim in consecutive quoted segments of at most 125 characters: the fetch tool quotes no more
  than 125 characters at once and paraphrases the rest. A page past 100,000 characters loses its later
  references, so ask for three or four per call.
- **A claim about a form rests on a printed reading:** `greek morph` or `hebrew morph` (tier and source
  printed), or a grammar named by section (Smyth, Gesenius-Kautzsch). This holds for the trilogy's
  Greek and Hebrew claims (operator ruling, 2026-09-28).
- **Versification is named** when a reference crosses traditions (MT, LXX, Vulgate, English).
- **A claim about a *Vorlage* or a textual variant is tiered by its evidence:** attested in a named witness,
  inferred from a translation, or conjectured.
- **A data source's defects are recorded, not smoothed:** MACULA's LXX equivalents print ξ for χ; the
  reading is corrected with the source's fault named.

## §9 PIECES IN MORE THAN ONE LANGUAGE

- **The brief names the matrix language**; embedded words and lines in another language pass that
  language's gates.
- **One ledger per piece:** the line key spans scripts, so a confirmation lapses when any language on the
  line changes.
- **A test flight reauthors, never translates:** the new piece is composed in its language from the brief,
  and the earlier piece is a model, not a source text.

## §10 WHERE THINGS LIVE

- **Pieces, ledgers, panels, the English:** a private pieces folder, `<yyyy>-<slug>/` per piece (private repo; pieces
  never enter the tracked opus tree or a public surface).
- **The instruments:** `projects/linguae` (source, fixtures, the measured README).
- **Commissions:** `tasks/`; the campaign is.

**Companions:** skills `latin`, `greek`, `qui-vincit`, `oeconomia`, `forge-master`, `sortes` ·
 ·
[[knowledge/architecture/patterns/skill-authoring-disciplines]].
