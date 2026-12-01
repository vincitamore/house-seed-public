---
name: greek
description: >-
  Composing ancient Greek at the highest caliber, and the reading floor for the house's Greek claims: the
  `greek` instrument (projects/linguae: scan, morph, accent, norm) and the Greek face of the shared loop.
  Validated now: dactylic hexameter and the elegiac couplet (epic, elegy, epigram in the Anthology's
  register); every other meter asks for confirmation on every line. Load BEFORE writing, revising, scanning
  or reviewing any Greek, or on "in Greek", "a Greek epigram / epitaph / dedication", "scan this Greek", "is
  this Greek right", "what form is this", "answer Callimachus / Homer"; and BEFORE any claim about a Greek
  word in the trilogy (operator ruling: it rests on a printed `greek morph` reading or a named grammar).
  /philologia loads with this skill. SKIP quoting received Greek unchanged (fetch and cite it) and research
  reading of Greek texts (the scholar agent, with /philologia). NOT /latin (Latin lines, even inside a Greek
  piece), NOT /qui-vincit (its register governs the trilogy's page). REFLEX: (1) no verse line is finished
  until `greek scan` passes it and every vowel's printed reason is right; a reason printed `open` is a length
  nobody recorded and is settled from a dictionary before it is trusted; (2) every word goes through
  `greek morph --generate` to the reading intended and `greek accent` passes it; (3) the piece declares its
  dialect profile, and Doric ā for Attic-Ionic η is invisible to the scanner.
allowed-tools: Read, Glob, Grep, Bash, Edit, Write, Agent, WebFetch
root: [projects/linguae]
---

# GREEK

The Greek face of the house's composition loop. /philologia carries the stance, the loop, the panel and the
misuse in general; this skill carries the instrument, the Greek gates, the bar in Greek and the local face
of the misuse.

## §0 SELF-MAINTENANCE

A stale skill is worse than no skill. Update this file, and the reference or instrument named, **in the same
change that creates the fact**, when:

- **The instrument changes** behaviour, a meter is validated, or a lexicon source changes. The linguae README
  owns every measured number (with n, date, and the registration it came from); `data/greek/validation.json`
  owns which meters gate. This file states no accuracy number.
- **A review of a real piece surfaces a fault in no class** of `references/error-classes.md`. Log it in the
  piece's ledger the first time; on its second occurrence admit it as a class with its rule, its catching
  gate or lens and a neutral example.
- **A lane is composed in for the first time.** Complete its row in `references/lanes.md` from that piece.
- **An example here changes.** It is re-scanned, re-parsed and accent-checked before commit.
- **A general rule proves to belong to every language.** Move it to /philologia; one copy only.

Standing content only. Pieces live in the corpus; measured numbers in the README; the campaign in
.

## §1 CHARTER AND BORDERS

**Governs:** composing, revising and verifying Greek in any period and register, and the reading floor for
Greek claims (a form's lemma, parse, dialect and attestation).

**Border:** /philologia governs what is shared; /latin governs every Latin line, also inside a Greek piece;
the scholar agent does research reading. This skill never owns a project's register (/qui-vincit).

## §2 THE STANCE IN GREEK

1. **The dialect profile is declared in the brief**, never assumed: epic-Ionic, the Hellenistic epigram's
   literary mixture, Attic, Koine, Aeolic, Doric (D4 and D5, 2026-09-28). The mixture the Anthology admits
   (an Attic contracted future beside Ionic -ῃσι) is a choice when declared, an error when not.
2. **The scanner does not see the dialect.** Doric ā for Attic-Ionic η (ἅδε, τάν) reads as short, so a
   Doric piece asks on those words until the dialect gate exists.
3. **The bar, shown.** What the lines that hit share, in Greek as in Latin (/philologia §2.3). Exemplars,
   each on disk in Chamberlain's scanned Anthology and passed by `greek scan` (exit 0, nothing `open`):

   - *αἱ δὲ τεαὶ ζώουσιν ἀηδόνες, ᾗσιν ὁ πάντων / ἁρπακτὴς Ἀίδης οὐκ ἐπὶ χεῖρα βαλεῖ.* (Callimachus,
     AP 7.80.5-6.) The dead friend's poems are nightingales; the verb of seizing waits for the last word and
     is refused by the negative before it.

   The anti-exemplar, invented from epic stock: *ἠέλιος δʼ ἀνόρουσε φαεινὸς ἐς οὐρανὸν εὐρύν*. `greek scan`
   passes it (exit 0, DDDDD). It says nothing. A green gate is the floor, never the bar.

## §3 THE LOOP IN GREEK

The steps are /philologia §3. The Greek gates:

| Step | Command | Pass condition |
|---|---|---|
| 2 Model text | the scanned corpora in `projects/linguae/test/gold/hypotactic/`, MorphGNT, scriptorium | the model is on disk, cited by book and line |
| 5 Scan | `greek scan --stanza elegiac --generate piece.txt` (or `--meter hexameter`) | exit 0, or each exit-2 item confirmed in the ledger with a precedent |
| 6 Readings | the same output: every vowel's weight and reason | each reason right; nothing `open` left unsettled |
| 7 Morphology | `greek morph --generate <every word>` | the intended lemma and parse present, its tier and dialect read |
| 7 Accent | `greek accent <every word>` | exit 0; a class named is read, not skipped |
| 7 Norm | `greek norm --file piece.txt` | no mark-order lint |

Take the word list from the piece with a Unicode-aware split (a script, never `tr`, which cuts a Greek
letter in half).

## §4 THE INSTRUMENT

```
greek scan --stanza elegiac --generate piece.txt   # hexameter + pentameter; prints each vowel's reason
greek scan --meter hexameter "line"                  # one line
greek morph --generate καυλός ἀείρεται               # MorphGNT attested, Morpheus generated (on demand)
greek accent δοῦλος δούλος                            # Smyth's accent rules, § by §
greek norm --file piece.txt                           # line key, fold ladder, mark order
```

- **Exit codes:** 0 pass; 1 no fit (recompose); 2 needs confirmation (a licence: correption inside a word,
  synizesis, a short vowel before s + consonant, a generated length set aside; or a meter not yet
  validated).
- **`--generate`** sends every word no source knows to Morpheus in WSL and keeps the analysis; its
  vowel lengths are read as the validations read them. Without the Morpheus lengths on the seat, no meter
  gates.
- **What it cannot see:** idiom, sense, register mixture, the dialect of a vowel (Doric ā), a synizesis
  the poet did not intend, and whether a line is good. `greek accent` checks where an accent may stand, never
  which accent a word has; that is `greek morph`.

## §5 THE PANEL IN GREEK

The mechanics are /philologia §5. The lenses and their briefs: `references/review.md` (the Hellenist, and
the hostile reader of the period and school: an Alexandrian of Callimachus's taste for the Hellenistic
epigram).

## §6 PRECEDENCE

/philologia §6. A Greek word inside a Latin piece passes these gates; a Latin line inside a Greek piece
passes /latin's.

## §7 THE MISUSE IN GREEK

/philologia §7 in general. The local faces:
1. **The Homeric cento:** epic formulas lifted whole because they scan, a line of stock epithets that says
   nothing (the anti-exemplar).
2. **Hyper-Atticism:** the purest dialect pursued as the bar, instead of the declared profile.
3. **The open dichronon trusted:** a line kept because the scanner took an unrecorded α, ι or υ as long
   (σέλᾰς before a vowel at the pentameter's centre).

## §8 WHERE THINGS LIVE

- **Pieces:** the private pieces folder, `<yyyy>-<slug>/` per piece.
- **The instrument:** `projects/linguae` (`greek.ts`, `src/greek/`, the README's experiments E1, E3, E4, E7).
- **References:** `references/lanes.md` (one row per lane composed in), `references/review.md` (lens
  briefs), `references/error-classes.md` (the faults seen in real house Greek).

**Companions:** skill `philologia` (loads with this one), `latin`
[[knowledge/architecture/patterns/skill-authoring-disciplines]].
