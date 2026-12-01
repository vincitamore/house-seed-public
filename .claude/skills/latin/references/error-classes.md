# Error classes

The faults seen in real house Latin, organized by the mechanism that produces them. Each class
gives the rule, what catches it, and an invented neutral example. Examples marked *fixture* are
also in `projects/linguae/test/fixtures/gates.tsv` and run on every bench.

**Evidence.** Grammar rules are standard doctrine (Allen & Greenough, Gildersleeve & Lodge);
where a locus was checked against the text it says *(checked)*. Anything else not yet verified
says so.

## §1 Quantity and meter (the floor; the gates catch these)

**1.1 An imported phrase not re-scanned in its new slot.** A quoted or allusive phrase is carried
whole into a line, and its quantities are never checked against the slot it now fills. These
were the only outright unmetrical lines in the house's first chapbook.
*Caught by:* step 5 on every line; any line with borrowed material is read a third time.
*Example (fixture):* *edere, materia donum ab ore levem*. After *donum* elides, *dōn(um) ăb ōrĕ*
cannot fill the pentameter's second half. The tool finds only a hiatus after *-um* and exits 2.

**1.2 A hidden long vowel scanned by sound.** A stem vowel long by nature, treated as short. The
traps are third-declension monosyllables whose length shows only in the oblique stem (*vōx
vōcis*, *lūx lūcis*, *rēx rēgis*, *ōs ōris*) against true shorts (*pēs pĕdis*, *dux dŭcis*).
*Caught by:* `latin morph` on any word whose quantity the line depends on; never inferred from
familiarity.

**1.3 A licence stacked or borrowed.** The line scans only through a real but marginal licence.
Free: muta cum liquida inside a word; *mihi*, *tibi*, *sibi*, *ubi*, *ibi* anceps; *scio*,
*nescio*, *puto* with short *-o*. Marginal (recompose): any other shortened final *-o*; iambic
shortening outside *cavĕ*, *habĕ*, *tacĕ*, *valĕ*, *vidĕ* (A&G and Bennett list these; *manĕ* is
not among them, checked); a short final vowel before *sp-*, *sc-*, *st-* (the Augustans avoid it);
hiatus; correption; any line needing two licences.
*Caught by:* the tool's exit 2 names the licence.
*Example (fixture):* *scit qui me fecit: sentio, non crucior* fits only by shortening *sentiō*.
Defending it "as Catullus shortens *nescio*" borrows the listed exception as a precedent.

**1.4 Line-end shape against the declared model.** Hexameters end on a disyllable or trisyllable;
a monosyllabic end other than *est* is a deliberate effect or a fault. Ovid ends the pentameter on
a disyllable almost without exception; Catullus and early Propertius do not.
*Caught by:* the tool's WARN, which `--model ovid` turns into exit 2.
*Example:* Catullus 85's pentameter ends on *excrucior*, four syllables. Right for Catullus; a
norm failure under `--model ovid`.

**1.5 A meter named by number.** "Second Asclepiadean" means glyconic + lesser asclepiad in Allen
& Greenough and a different system in Klingner and Nisbet–Hubbard (checked). Name it by its
lines. The tool refuses numbered names.

## §2 Construction (the grammar audit, step 8)

**2.1 Tense in future-referring subordinate clauses.** When the event is future relative to an
imperative or a future main verb, the subordinate verb is future or future perfect (A&G §547,
checked). The present is right only for "whenever".
*Example:* *cum domum rediit, scribe* → *cum domum redieris, scribe*.
When the meter refuses the right tense, change the slot, never the tense.

**2.2 Coordinated subjunctives with mixed tenses.** *venirem nec timeam* → *veniam nec timeam*,
or *venirem nec timerem*.

**2.3 Agreement broken by revision.** A relative or participle keeps the gender of a noun the
composer had in mind, not the noun written. After every noun swap, re-check each pronoun,
participle and predicate adjective that refers to it.
*Example:* *oppidum, qui captus erat* → *oppidum, quod captum erat*.
Not an error: a relative with its antecedent omitted, even in a different case (*qui
cognoscerent misit*, A&G §307c, checked).

**2.4 Impersonal verbs given a personal subject.** *pudet*, *piget*, *paenitet*, *taedet*,
*miseret* take the person in the accusative and the cause in the genitive or an infinitive. The
personal uses Lewis & Short records have neuter subjects (*non te haec pudent*, Ter. *Ad.* 754;
Luc. 8.495), and no feminine noun subject is attested (checked).
*Example:* *res quae pudet* → *res quam dicere pudet*, or *res pudenda*.

**2.5 Valency.** Every verb and adjective is checked against its dictionary government.
*mixtus* wants the ablative of what is mixed (*vinum aqua mixtum*); verbs of crossing take the
accusative of the water (*flumen tranare*); a verb of carrying keeps its object.

**2.6 Late constructions in a classical register.** Present participle + *esse* as a progressive
(*legens eram* → *legebam*); *habeo* + infinitive for obligation (→ *mihi eundum est*); *quod* /
*quia* for indirect statement; *in* + ablative for time. Each is right in the register that owns
it and a fault where it is not chosen (§2 of the skill: the held distinction).

**2.7 Sequence and mood.** Indirect question takes the subjunctive, with the tense set by the
main verb (*rogavi quid faceres*; *rogat quid fecerit*). Narrative *cum* takes the subjunctive.
Past contrary-to-fact is pluperfect subjunctive in both clauses. Fear clauses invert: *timeo ne
veniat* is "I fear he will come".

**2.8 Reflexives.** *suus*, *se*, *sibi* point to the subject of their clause, or in a clause
expressing the subject's thought, to the main subject; *eius*, *eum* point elsewhere. Audit every
one: *Caesar se venturum esse dixit*; *uxorem eius amat* (the other man's wife).

**2.9 A duty written as a description.** In legal or rule prose a duty in the gnomic present
(*acta servantur*, *in eo casu non servatur*) is read as a statement of fact, so a duty left undone
makes the text false rather than breached. Duties take the gerundive (*servanda sunt*), the jussive
(*legatur*), or the future imperative (*servato*); a present is kept only where the text states
something about itself or declares a status. It recurred across three drafts of one piece even after
it had been named, so the grammar audit checks every finite verb in a rule for mood of obligation.
*Example:* *narratio non corrigitur* → *narratio numquam corrigenda est*. The inverse fault: a
gerundive where the source only declares (*nihil coactivum scribendum est* binds all future
legislation where "nothing coercive is written" describes this text).

**2.10 A gerundive with a dative read as its agent.** *novo incolae legendum est* is first read as
"must be read *by* the new resident". When the dative is the recipient, use a finite passive
(*incolae legatur*) or move the agent into *a* + ablative.

## §3 Translationese (the Latinist lens)

One source: English stores meaning in nouns and fixed position, Latin in verbs, inflection and
mobile position. The fix is to compose from the Latin (skill §3, step 3), not to edit words.

| Mechanism | Symptom | Latin way |
|---|---|---|
| Pronoun excess | *ego puto hoc esse verum*; *sustulit suam manum* | *hoc verum esse puto*; *manum sustulit*. *ego* only for contrast |
| Nominal style | *post adventum Caesaris*; chains of *-tio* | *Caesare adveniente*; *urbs deleta*; a clause |
| Preposition for case | *percussit cum gladio*; *ivit ad Romam* | *gladio percussit*; *Romam ivit* |
| No connection | sentences strung with *et … et* | relative connection (*quod ubi cognovit*, *quae cum ita sint*), postpositive *autem*, *enim*, *igitur*, subordination |
| Commands and purpose | *venit videre*; *iussit ut irent*; *non fac* | *venit ut videret* or supine *visum venit*; *ire iussit*; *noli facere* |
| Gerund with object | *ad capiendum urbem* | *ad urbem capiendam* |
| Intensity | *valde* repeated | superlative, *per-* compounds, *in primis* |
| False friends | *eventus* for "event", *ignorare* for "ignore", *persona* for "person", *realizare* | *res*, *casus*; *neglegere*; *homo*; *efficere*, *perficere* |

This table is the audit list; the generating claim is argued in
 §1.

## §4 Reading (the hostile-Roman lens)

**4.1 Unintended ambiguity.** A bare verb form that is also the accusative of another noun; a noun
+ adjective pair that is a Roman technical term; a phrase whose idiomatic sense is figurative; a
form differing from a common word only by vowel length (*lĕvis* light, *lēvis* smooth).
*Rule:* read each line as a Roman would, for its first construal, before supplying the intended
one. The tool's `forced` item catches the metrical half of this; the lens catches the rest.
*In a biblical or liturgical register the first reader is a cantor steeped in the Vulgate.* To that
reader a phrase that is a Vulgate formula means the formula first: *implere manum* is to ordain a
priest (Heb. *mille yad*), and *venire in carne* is the Incarnation. Search the Vulgate for each verb +
object pair before using it. A defence that a nearby word switches the idiom off holds only if the
Vulgate never puts the two together. (1 Par 29:5 has *per manus artificum* and *impleat manum suam*
in one verse.)

**4.2 Non-Roman collocation.** The word is Latin; the pairing is not. Confirm the collocation, not
only the word, against Lewis & Short citations or a corpus: the verb a Roman uses with that noun
(`references/latinity.md` §3), the verb for a setting star (*occidere*), the verb for putting
out a fire (*exstinguere*), the register of an adverb (*frequenter* is prose).

**4.3 A defined term reused in another sense.** In a long piece with a terms table, the fault that
recurs most is a word the table already fixed pressed into a second sense a few pages on: the Lex
domus drafts gave *exemplar* (defined as the model) to a mock and a decision service, *apparatus*
(the harness) to a runtime, *ramus* (the git branch) to a code path, *tesserae* to credentials and
to metered units, *recognitio* to a sweep, a review and an audit. Each one is read in the defined
sense first, so the canon binds the wrong thing. Before drafting a new title, list the table's
words; after drafting, grep each one and read every hit against its entry. A second sense gets its
own word, or the table records the extension.

## §5 Style faults (the rhetorician lens)

Each is countable, as the house's English tells are
([[knowledge/writing/machine-cadence-tells-and-the-figure-replacement-method]]):

1. Golden lines as texture instead of at a summit or a close. The density figure often quoted
   (one in twenty or thirty lines) is a heuristic, not a measured norm (unverified: a corpus
   count settles it).
2. A sententia at every period end (Quintilian 8.5: eyes, not a body made of eyes).
3. A clausula tic: one close everywhere. Tacitus mocks *esse videatur* in every third sentence
   (*Dial.* 23, checked).
4. Reflexive *non solum … sed etiam*, the Latin "not X but Y".
5. Homoeoteleuton jingles in prose.
6. English subject-verb-object order, or its overcorrection: the verb forced last in every clause
   regardless of emphasis.
7. Neo-Latin vocabulary dropped into a classical register without a marked reason.
8. An allusion carried in unchanged: a cento line with no delta.
9. A tricolon called a crescendo that does not grow. Count the syllables.
10. A recurring formula whose own shape is a forbidden close. Scan the formula once, not each use:
   in the Lex domus, *in acta refer-* followed by a long syllable is heroic at every pause, and
   panels found it five times. Move it off the pause or vary it. The exception runs the other way:
   a source quoted verbatim in guillemets keeps its author's cadence, since mending the rhythm
   falsifies the quotation. Declare it; do not rewrite it.

### §5.1 Verse texture: the whole piece read as one voice

Every line can pass every gate and the poem still read as assembled: correct, declared, and
nobody's voice. These tells show only across the whole piece, so the rhetorician counts them on
the whole, never line by line. Two or more together are a **major** finding.

1. **Connective monotony.** Clauses joined by *et* again and again (a third of the lines or more),
   where a poet would use asyndeton, *-que*, *at*, *sed*, *nam*, a relative, a participle, a
   question. The prose class "No connection" (§3) holds in verse too.
2. **A scaffold used twice.** One correlative or frame (*quo … hoc*, *non solum … sed*, *ut …
   sic*) in two neighbouring couplets. Once is a figure; twice in a row is a template.
3. **Ring saturation.** More than two stems repeated as deliberate echoes in ten lines (*surg-*
   three times, *plen-* / *impl-* five, *ipse* three). When everything rings, nothing does.
   Keep the one ring the poem turns on; vary the rest.
4. **Uniform line ends.** Every pentameter closing on the same part of speech and person (five
   disyllabic third-person present verbs). The declared model's norm is the disyllable, not one
   word class; Ovid closes on nouns, pronouns and adjectives too.
5. **The conceit stated.** The turn or moral given as a proposition (*X est Y*, *haec lex est*)
   where it could be enacted: by a shift of grammar, an adjective that agrees two ways, a
   question, an example. A double sense named outright has stopped being double.
6. **No person in a personal lane.** Elegy, lyric and epigram with no speaker, no addressee, no
   moment and no place: every verb predicated of one abstraction. That is a treatise in metre.
   The lane's masters speak to someone, somewhere.
7. **Each couplet one proposition.** Every couplet closed on a self-contained claim in argument
   order, mirroring the English sketch sentence by sentence. Usually the brief's fault: the
   English was used as the line plan (skill §3, step 3).

## §6 Apparatus (step 12)

Rhetorical terms misapplied (parallelism called chiasmus; paronomasia called polyptoton); a
cross-reference to a word "returning from" an earlier poem when it occurs only in that poem's
note; a phrase called "Catullan" when only one of its words is. Every note claim is checked
against the verse and the figure's definition. The commoner fault is the composer mis-describing
its own text (external citations were right 19 times out of 19 in the first review), but that
record licenses no skipped check: a Lex domus draft gave a familiar maxim a Digest number whose
fragment says something else (*Cuius est instituere, eius est abrogare* as D.50.17.35, which is
Ulpian's *Nihil tam naturale est quam eo genere quidque dissolvere, quo colligatum est*; the
maxim's documented source is Broom's *Legal Maxims*, checked). A maxim's fame is no evidence of
its locus: every citation is opened where it points before it ships.

## §7 Translation drift

See `references/translation.md`. The measured tendency is warmer than the Latin: modals added
or dropped, intensifiers added, one unit multiplied by a thousand (*passus* rendered "mile"; a
mile is *mille passus*).
