---
name: latin
description: >-
  Composing Latin at the highest caliber, verse and prose, in any period and register (love
  lyric, epigram, elegy, ode, epic, hymn and sequence, collect, inscription, epitaph, motto,
  letter, scholastic prose), Latin from an English brief, and a piece's facing English.
  Carries the composition loop, the stance (spelling, period and register are instruments
  chosen for effect at each moment) and the `latin` instrument (projects/linguae: scan, morph,
  bench). Load BEFORE writing, revising, scanning, reviewing or typesetting any Latin, or on
  "in Latin", "put this into Latin", "a Latin motto / epitaph / hymn / epigram", "scan
  this", "is this Latin right", "answer Catullus / Horace / Ovid". SKIP reading or
  translating received Latin for research (the scholar agent) and quoting a Latin text
  unchanged (fetch and cite it). NOT /qui-vincit (its register governs the trilogy's page;
  this skill the Latin's correctness), /isda (density after the fact, never a gate), /ludus
  (speech and music renders), /forge-master (runs panels as pipelines; this skill supplies
  the lenses and the bar). /philologia loads with this skill. REFLEX: (1) no verse line is finished until `latin scan` passes
  it and its printed per-word reading is the form intended; a borrowed phrase is re-scanned
  in its new slot; (2) a deliberate choice is never an error and a craft error is never a
  choice: a false quantity, broken construction or wrong tense is fixed, never defended as
  style; (3) compose from the Latin, never from an English draft; a claim to rival a master
  names the respect in advance and is judged by a reader other than the composer.
allowed-tools: Read, Glob, Grep, Bash, Edit, Write, Agent, WebFetch
root: [projects/linguae]
---

# LATIN

Composition at the level of the masters, in any lane. The art lives in judgment; this skill
secures the floor mechanically and makes the judgment explicit.

## §0 SELF-MAINTENANCE

A stale skill is worse than no skill. Update this file, and the reference or instrument named,
**in the same change that creates the fact**, when:

- **A review of a real piece surfaces a fault in no class** of `references/error-classes.md`.
  Log it in the piece's ledger the first time. On its second occurrence, admit it as a class
  with its rule, its catching gate or lens, and an invented neutral example that also becomes a
  fixture in `projects/linguae/test/fixtures/gates.tsv`. Check first that no existing class
  already covers it.
- **The instrument changes** behaviour, meter coverage, lexicon source or licence handling.
  Run `latin bench --set all --write` and update the measured table in
  `projects/linguae/README.md` in the same commit. This file states no accuracy number; the
  README owns them, with n, date and revisit trigger.
- **An operator ruling** touches register, orthography, delivery, privacy or the bar. Rewrite
  the stance (§2) in place; a correction never sits beside what it corrects.
- **A fact in a reference is found wrong.** Correct it where it lives. If it also lives in a
  knowledge article, one copy should not exist: delete it.
- **A lane is composed in for the first time.** Complete its row in `references/lanes.md`
  from that piece's brief and review.
- **An example in this file or a reference changes.** It is re-scanned, re-parsed or
  re-fetched before commit. Examples are the specification.
- **A linked knowledge article lands or moves.** Update the companions (§8) and run
  `bun scripts/skill-lint/lint.ts --file .claude/skills/latin/SKILL.md`.

Standing content only. Pieces, ledgers and gate outputs live in the corpus (§8). Commissions in
flight live in `tasks/`. Measured instrument numbers live in the instrument README.

## §1 CHARTER AND BORDERS

**Governs:** composing, revising, verifying and delivering Latin text in any register and
period, verse and prose, including Latin rendered from an English brief and the English that
faces a Latin piece.

**Border:** /latin governs the Latin craft and its gates, and every Latin line, also inside a piece in
another language. /philologia governs what the language skills share: the panel's mechanics, pieces in
more than one language, and the reading of received text. /latin never owns a project's register
(/qui-vincit), speech or music generation (/ludus), pipeline topology (/forge-master) or model
routing (/oeconomia). Research reading of received Latin belongs to the scholar agent.

**Admission filter.** Procedure, reflexes and the bar go in this body. Composition-only bulk
goes in `references/`. Descriptive Latin that a reader also needs goes in knowledge articles.
Pieces and their ledgers go in the corpus. Commissions go in `tasks/`.

## §2 THE STANCE

**1. Register is an instrument; the standard is effect** (operator ruling). Orthography has no
default. Classical, ecclesiastical, medieval or any period's spelling and usage are chosen at
each moment for how they sound, look and land. "Correct" means the sharpest, most beautiful
choice for the thing being made. Classical grammar is the background against which a departure
is legible, never a default the piece must obey.

**2. The held distinction.** A deliberate choice is never an error; a craft error is never a
choice. The test is one question: *can the composer name, before review, the register or master
whose practice this is?*
- If yes, it is a choice. Record it in the ledger.
- If the name is found only after a reviewer objects, it is an error being defended.
- Errors in every register: a false quantity in quantitative verse; a broken construction; an
  ambiguity nobody intended; a collocation attested in no register.
- Choices when declared: *quia* for indirect statement in a Vulgate register; *e* for *ae*;
  accentual rhyme; *Jesu* beside *Iuppiter* as a marked collision.

**3. The bar, shown.** What the lines that hit have in common: the load word last; one broken
expectation inside a strict form; a grammatical shift that enacts the claim; compression; a
sententia earned by what precedes it. Four exemplars, each text fetched and each verse line
passed by `latin scan`:

- *Odi et amo. quare id faciam, fortasse requiris. / nescio, sed fieri sentio et excrucior.*
  (Catull. 85). Eight verbs, no noun or adjective. The grammar walks from agent to patient
  (*faciam*, *fieri*, *excrucior*), and the last word has the cross inside it.
- *sunt lacrimae rerum et mentem mortalia tangunt* (*Aen.* 1.462). The genitive *rerum* is
  undecidable, tears for things or of things, and that is the payload.
- *omnium consensu capax imperii nisi imperasset* (Tac. *Hist.* 1.49). The same root as noun
  and then as verb, and the last word revokes the sentence.
- *atque in perpetuum, frater, ave atque vale* (Catull. 101.10). A greeting formula spent as a
  farewell; the elisions run the words together like breaking speech.

The anti-exemplar, invented: *horrida caeruleo miscentur flumina ponto*. It is a golden line of
stock epithets, and `latin scan` passes it (exit 0, DDSSD). It says nothing. A green gate is the
floor, never the bar. The full anatomy lives in `references/imitatio-and-copia.md` §3.

**4. Aim at the answer, not at rivalry.** A commission names its addressee. A commission that
answers a master states, before drafting, the respect in which it tries to exceed the model, as
one testable sentence. A reader other than the composer judges whether the respect was met. The
composer never issues "rivals Vergil": the certifier must be taller than the certified.

**5. The precedence inside a line:** Latinitas, then perspicuitas, then aptum, then ornatus,
then rhythm. An ornament or a clausula bought with an earlier rung is a vice. Idiom is never
traded for rhythm.

## §3 THE COMPOSITION LOOP

| # | Step | Kind | Pass condition / output | Detail |
|---|---|---|---|---|
| 0 | Brief | judgment | Lane; form **named by structure** ("glyconic + lesser asclepiad couplets", never "second Asclepiadean"); declared model (Ovidian or Propertian elegy, Horatian or Catullan Sapphic); addressee; res; delivery; translation mode; explicitness; length. At most **one** discriminating question to the operator | `references/lanes.md` |
| 1 | Invention | judgment | Res and stasis in one sentence. For an answer poem: the model card, the joint, the stated respect | `references/imitatio-and-copia.md` |
| 2 | Model text | **GATE** | Every model and exemplar text is on disk with its source named. None is recalled | `references/delivery.md` §1 |
| 3 | Argumentum | judgment | A Latin prose argument of each movement, constructions chosen before words. An English brief is first reduced to plain propositions; those propositions, written in Latin, are the argumentum. An English sketch is the res, never the line plan: the Latin's couplets need not follow its sentences, its order or its count. In a personal lane, settle who speaks, to whom, and where before any line. Verse translation defaults to paraphrase made after the Latin; "line for line" is asked for, never assumed | `references/latinity.md` §1, `references/error-classes.md` §5.1 |
| 4 | Draft and copia | judgment | Composed by ear, quantities in mind. A line not immediately right gets 3 to 5 alternatives across the copia axes. The ledger keeps the alternatives, the one chosen, and a reason | `references/imitatio-and-copia.md` §2 |
| 5 | Scan | **GATE** | `latin scan` exits 0, or every exit-2 item is confirmed in the ledger with a precedent. A marginal licence, or two licences on one line, means recompose | §4 |
| 6 | Readings | **GATE** | Each printed per-word reading is the form intended (lemma and case). Ambiguous endings are glossed `word{abl}` | §4 |
| 7 | Morphology | **GATE** | `latin morph` resolves every form to the intended lemma, or the ledger flags a coinage with its source | §4 |
| 8 | Grammar audit | judgment, by checklist | Sequence and mood; reflexives; agreement swept after every noun swap; impersonals; valency; future-referring subordination; no late periphrasis unless chosen | `references/error-classes.md` |
| 9 | Prose rhythm | judgment until the tool mode is measured | Each period end names its clausula or cursus in the ledger; `latin scan --prose [--legal]` checks period closes (and in `--legal` mode flags unquoted heroic closes and classifies the grammar of standing). No heroic close in classical-register prose. Lapidary and motto text are exempt | `references/latinity.md` §4 |
| 10 | Sound | judgment | Read aloud with the quantities. Render through /ludus only when the delivery is spoken or sung. The operator's ear governs | `references/delivery.md` §3, §4 |
| 11 | Panel | judgment; **dispositions are a GATE** | Every finding is fixed (and steps 5 to 7 re-pass) or rebutted with a precedent in one sentence | §5, `references/review.md` |
| 12 | Apparatus | **GATE** | Every note claim ("echoes", "chiasmus", "returns from", "Catullan") is checked against the verse and against the figure's definition. Every citation resolves. The edition is named where readings vary | `references/review.md` §4 |
| 13 | Translation | judgment | After the Latin is final. Mode named (metaphrase, paraphrase, imitation). Quantity and modality rendered literally; no intensifier added; the reading chosen for an ambiguity footnoted. A weakness the English exposes sends the line back to step 4. The English's sentences and breaks follow its own sense, never the Latin couplets by default. English that goes public is read by the modern-English lens before it ships, on every revision however small; a joint explained in the notes but absent from the English is the fault this catches | `references/translation.md` |
| 14 | Delivery | craft, verified from the output | Typeset, spoken, sung or inscribed. Check the rendered PDF itself. Sigla by the house convention | `references/delivery.md` |
| 15 | Record | **GATE** | The piece, its ledger, the last passing scan and the panel dispositions filed together in the corpus. A lesson worth keeping updates this skill in the same change | §0, §8 |

**Revising an existing piece:** after any edit, run steps 5 to 8 on **every** line, not only the
edited one, and step 12 on every note, panel finding and ledger row that describes a changed line.
A noun swap breaks agreement at a distance, the ledger's confirmations lapse on any line whose text
changed, and a panel kept from the earlier draft goes on describing lines that are gone (measured:
a revised epigram's panel still discussed a retired second line and a spondee pattern the new line
did not have; caught by a blind reader, not by the composer).

**Scale the loop to the piece:**

| Piece | Steps run |
|---|---|
| Motto, 2 to 5 words | 0, 1, 3, 6, 7, 8, 11 with one lens (Latinist), 15 |
| Epigram or inscription | 0 to 8, 11 with two or three lenses inline, 12 to 15 |
| Lyric, elegy, hymn, collect | all steps; panel of at least three lenses, two model families on the Latinist lens |
| Long form (epyllion, prosimetrum) | all steps; the panel as a forge-master pipeline |

## §4 THE INSTRUMENT

`latin` is on PATH on a set-up seat (`bun link` in `projects/linguae`; fallback
`bun projects/linguae/latin.ts`). Setup and the measured accuracy are in
`projects/linguae/README.md`.

```
latin scan --meter <meter> [--model ovid|horace|vergil|martial] [--ledger piece.ledger.tsv] piece.txt
latin scan --stanza sapphic-stanza | alcaic-stanza | elegiac | glyconic+lesser-asclepiad | ... piece.txt
latin scan --rhythmic "8p 8p 7pp" hymn.txt       # accentual: syllables and cadence
latin scan --prose [--legal] collect.txt          # clausula and cursus per period end (--legal checks sermo legum)
latin morph cano virum                            # lemma, reading, quantities
latin meters                                      # every meter and system, by structure
```

**Setting to music.** `--json` gives each scanned line a `syllables` array: the printed letters of
each sung syllable, its weight and metrical position, the vowel's own quantity, word boundaries,
the word accent, and an elided vowel joined to the next sung syllable. A musical setting reads
these; it never re-derives syllables itself.

**Input:** a file argument, a quoted line, or `-` for stdin; with none named the tool refuses rather than wait, and an empty input exits 1 ("no input"), never a pass. `--prose` splits periods itself, so a paragraph may stand on one line.

**Exit codes:** 0 pass; 1 no fit (recompose) or no input; 2 needs confirmation. Exit-2 items: `licence`
(the line fits only by a marginal licence), `forced` (it fits only as a rarer homograph than
the common word), `generated` (a word is known only from generated paradigms), `variant` (a word
is read through a medieval-spelling or compound rule), `disputed` (the table never recorded the
form's quantity and a second source contradicts it: usually a homograph such as *lĕvis* /
*lēvis*; settle it from a dictionary), `unknown` (no layer of the lexicon knows it), `norm` (a declared model's hard norm crossed), `accent` (rhythmic: the final word's readings accent it differently), `meter-unvalidated` (a meter, or a rhythmic scheme such as `rhythmic:7m`, with no passing validation set; the README lists which pass). Numbered meter names are
refused with the structural name to use.

**The lexicon is finite.** Attested tables, then generated paradigms, then spelling and compound
rules; the README gives each layer's measured coverage and error. `unknown` is a fact about the
lexicon, never evidence that the word does not exist. Before dropping a word the tool does not
know, check a dictionary; if it is real, keep it, type its macrons, and log the source, or add a
sourced lemma to `data/overlays/house-lemmas.la`. Trading the right word for one the lexicon
knows is Nosoponus's third face (§7).

**Readings.** Every line prints the form and lemma it chose for each word. A line that passes as
the wrong word has not passed: *arma cano et virum* fits only as *cānō* (from *cānus*) and
*vīrum* (from *vīrus*), and the tool exits 2 on it for that reason. Reading them is step 6.

**Annotations.** A macron or breve typed in a word is authoritative. `word{abl}` or
`word{lemma=cano}` filters readings. `word=fōrma!reason` asserts a form and is logged.

**Ledger.** `piece.ledger.tsv` beside the piece: `line-hash  token  reading  reason  precedent`.
The token is the flagged word, `licence:<name>`, or `*` for an unvalidated meter.
Its first line is `#ledger v2 scheme=key-1`; a new ledger also joins
`projects/linguae/test/fixtures/ledger/ledgers.tsv`, so `latin bench --set ledgers` catches a row
that has lapsed. A confirmation
holds only while the line's text is unchanged; upkeep is carried by structure, not vigilance.

**What it cannot see:** idiom, construction, sense, and whether a line is good. It also takes a
confirmed licence on trust. It checks the weight floor and nothing above it.

**Order of use:** compose by ear, then the tool audits every line. A disagreement is settled by
the composer's judgment and a recorded reading, never by editing until the gate turns green.

## §5 THE REVIEW PANEL

- **Five lenses:** prosodist; Latinist; rhetorician; hostile Roman reader of the lane's period;
  modern English reader. Each reviewer receives the Latin, the brief and the ledger, never the
  composer's self-assessment or another reviewer's output. Charters and the merged rubric:
  `references/review.md`.
- **Routing, dispositions and the stop rule** are /philologia §5: the Latinist and hostile-Roman
  lenses on the strongest Claude tier with `model:` explicit, a second Latinist and the prosodist on
  another model family where the house has one (else a different Claude tier, recorded as one family). Repeat passes draw a /sortes lens tuple, so
  the second pass does not re-find the first.

## §6 PRECEDENCE

- **/philologia §6** holds the precedence the language skills share; what follows is Latin's.
- **The lattice floor governs aim.** A piece serves its addressee, not its instrument.
- **The operator's rulings** (§2.1) govern over any reference or knowledge text that states a
  default orthography or a classical standard.
- **/qui-vincit:** inside the trilogy its register governs the English and the page. Its
  patristic Latin is received text, quoted and verified, never recomposed. Latin *composed* for
  the trilogy passes this skill's gates.
- **/ludus** governs every ElevenLabs call (brush, ledger, cost). This skill supplies only the
  respelling rules and the choice of pronunciation school.
- **/forge-master** governs panel topology when the panel runs as a pipeline; **/oeconomia**
  governs model naming and reviewer routing. This skill governs the lenses and the bar.
- **Sigla:** raised letters key an appendix in any edition printing Latin; † is reserved for the
  crux.
- **The English companion** follows the house prose rules; this skill governs its fidelity to
  the Latin.
- **CLAUDE.md** governs commits.

## §7 THE MISUSE: NOSOPONUS

Erasmus's Nosoponus spent seven years indexing Cicero and would write nothing Cicero had not
written. He is this skill's characteristic excess, and a language model is Nosoponus by default:
it reproduces the centroid of the corpus. Seven faces:

1. **Resemblance as the bar.** Latin judged by how much it sounds like Cicero and Vergil.
2. **Figures as a checklist.** Figures included because a catalogue lists them, instead of looked
   up by the function a line needs: golden lines as texture, a sententia at every period end, a
   crescendo that does not grow.
3. **The green gate read as quality.** The gate certifies the weight floor and nothing above it.
   Diction drifts toward words the lexicon knows, and copia toward alternatives that scan
   instead of lines that are better.
4. **Copia shown instead of searched.** The variants are the search. The piece contains one.
5. **The canon as addressee.** A poem aimed at beating Ovid instead of reaching the person it is
   for.
6. **Licence-lawyering.** An error defended as a choice by naming a register after a reviewer
   objects. The §2 test catches it. So does the gate: a composition that answers Catullus 85
   with *sentiŏ* ("as Catullus shortens *nesciŏ*") borrows a licence by analogy, and *nescio* is
   the listed exception, not a precedent; `latin scan` names the licence and exits 2.
7. **The panel as addressee.** Composed to be annotated: every choice declarable, every echo
   citable, the conceit stated so the ledger can name it, a flagged tic rebutted as "deliberate".
   Each line passes and the poem reads as built, which is what a reader means by stilted and
   mechanical. The voice test and the texture count (`references/review.md` §2, rhetorician;
   `references/error-classes.md` §5.1) catch it; the ledger records choices, it never licenses one.

**Over-application:** a five-lens panel on a two-word motto. Scale the loop by the §3 table.

## §8 WHERE THINGS LIVE

- **Pieces, ledgers, scans, panels, the English:** a private pieces folder, one folder per piece
  (`<yyyy>-<slug>/`). It lives in a private repo. Pieces are
  addressed and some are intimate; they never enter the tracked opus tree, a forge handle, or a
  public surface.
- **The instrument:** `projects/linguae` (source, fixtures, measured README).
- **Commissions:** `tasks/`.

**References** (composition-only; read the one the loop step names):

| File | Holds |
|---|---|
| `references/error-classes.md` | the faults seen in real house Latin, by mechanism, each with its catching gate or lens and a neutral example |
| `references/latinity.md` | composing from constructions, the grammar of order, idiom and collocation banks, neologism procedure, prose rhythm in use |
| `references/imitatio-and-copia.md` | model card, joint, stated respect, allusion by marker and delta, the copia engine, the anatomy of lines that hit, drills |
| `references/lanes.md` | one row per lane: form by structure, `--meter` value, hard formulas, where the open ground is |
| `references/review.md` | lens charters, the merged rubric by lens, dispositions, the apparatus check |
| `references/translation.md` | the facing English as a second artifact |
| `references/delivery.md` | sources, orthography in print, macrons, sigla, lapidary form, LaTeX, pronunciation, speech and song |

**Deferred, each with its trigger:** a blind-comparison evaluation protocol (judges from two
model families, decoy calibration, recognition screen), built on the first commission that
claims master caliber; a `latin texture` report counting the countable §5.1 tells (connective
share, repeated scaffolds, ringed stems, line-end word class) against a bench of the declared
model's own poems, built when a second piece draws a texture finding; a standalone function-keyed figures reference, split out of
`references/imitatio-and-copia.md` §4 when that section outgrows it.

**Companions:** ·
 ·
 ·
 ·
 ·
 ·
 ·
[[knowledge/writing/machine-cadence-tells-and-the-figure-replacement-method]] ·
[[knowledge/architecture/patterns/skill-authoring-disciplines]] · skills `philologia`, `greek`, `oeconomia`,
`forge-master`, `sortes`, `ludus`, `qui-vincit`, `isda`.
