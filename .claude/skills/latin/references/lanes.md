# Lanes

One row per lane: the form named by structure, the `latin scan` value, the hard formulas that
make a piece wrong if missed, and where the open ground is. The descriptive map (masters,
signature moves, touchstones) is. A row fills out the first time the
lane is composed in (skill §0).

**Evidence.** Meter structures are checked (A&G §626 via the verifier; the scanner's validation
sets). "Open ground" and "hardest" are house judgments, argued in the genres article, not facts.
Formula texts marked *unverified* are standard forms not re-read at authoring; the note says what
settles each.

## §1 Verse lanes

| Lane | Form by structure | `latin scan` | Hard constraints | Open ground (house judgment) |
|---|---|---|---|---|
| Love elegy | hexameter + pentameter couplets; sense closed per couplet | `--stanza elegiac [--model ovid]` | declare Ovidian (disyllabic pentameter end) or Propertian/Catullan before drafting | fulfilled, mutual, married love, which classical elegy almost never sings |
| Love lyric, erotic | phalaecean; sapphic stanza; glyconic systems; choliamb for the bitter turn | `--meter phalaecean`, `--stanza sapphic-stanza`, … | the explicitness rung is set in the brief (below); obscenity, where chosen, is exact, never merely coarse | the answer to Catullus's *nox perpetua* |
| Epigram | couplets; phalaecean; choliamb | as the form | the point on the last word; name-play; a point is not a pun | the most open lane: iterate a corpus, keep the best |
| Horatian ode | alcaic stanza; sapphic stanza (Horatian: syllable 4 long, caesura after 5); asclepiad systems by their lines | `--stanza alcaic-stanza --model horace`, … | name the system by its lines; stanza-level word order; the courage to end small | the Christian ode that keeps Horace's irony and brevity |
| Epic, epyllion | hexameter | `--meter hexameter [--model vergil]` | line-end shape; caesura; monosyllabic end only as an effect | the epyllion; epic proper is the hardest lane |
| Didactic | hexameter | `--meter hexameter` | the subject mastered; digression as payoff | a *De rerum natura* of modern physics that loves the world as creation |
| Satire, sermo | hexameter | `--meter hexameter` | colloquial hexameter; a live target; exactness earns the indignation | open; indignation is cheap |
| Pastoral | hexameter | `--meter hexameter` | the mask over the real subject | the Good Shepherd eclogue that is not tag-allegory |
| Personal lyric of place (homecoming, a house, a villa) | choliamb (Catullus 31, 8); also hendecasyllables and elegiacs | `--meter choliamb` | the close wants ⏑ – – x: a word of shape ⏑ ⏑ (*opus*, *domi*) or ⏑ – cannot end the line, and *vincit* + vowel opens to a short (no anceps resolution in the tool, nor in Catullus); the place addressed by name; its particulars real, each tied to the speaker, or the poem becomes a catalogue (*Ad Opus*, 2026) | the house or place that cannot be remembered and is known by the work of one's hands |
| Iambic, invective | iambic trimeter; choliamb; iambic strophe | `--meter iambic-trimeter`, `--meter choliamb` | no comic (Plautine) licences in classical-period verse | |
| Ambrosian hymn | iambic dimeter quatrains, eight stanzas | `--meter iambic-dimeter` (unvalidated: exits 2) | decide quantitative or accentual before drafting | Ambrose's plainness is the hardest to imitate well |
| Medieval hymn, sequence | accentual 8p 8p 7pp and kin; paired strophes, disyllabic rhyme | `--rhythmic "8p 8p 7pp"` | syllables counted without elision; trochaic inner rhythm; the melody as constraint | new sequences for feasts that never had great ones |
| Reciprocal verse (*versus retrogradi*, antisymmetric) | elegiac couplets whose word-by-word reversal is again a couplet with the sense turned. The line break moves by one word under reversal | `--stanza elegiac` on the text and on its reversal; `corpus/2026-inversio/scan/recip.mjs` tries every break of the reversal, `clause.mjs` searches clause orders | Both directions pass with no licence (the model, *Laus tua, non tua fraus*, itself needs *fecit* lengthened). The frame that works (*Inversio*, 2026):<br>• the pentameter is *BAD non GOOD; X tua non tua Y*, with *X tua non tua Y* a hemiepes on two long monosyllables that reads the same either way;<br>• a consonant-initial genitive hinge fills the sixth foot and binds to its neighbour in each direction;<br>• the clause is four blocks: a choriamb word (– ⏑⏑ –), pyrrhic + long monosyllable, a molossus, a dactylic word.<br>Every joint between blocks is consonant-initial, or elision and a final *-et* before a vowel break the reversal. The frame forces one foot pattern on every line (DDSSD / DS): vary it, or own it as incantation | a sequence whose reversal is its turn, the Fall into the restoration; neutral clauses that change colour with what surrounds them |
| Goliardic | 13-syllable lines, 7pp + 6p, monorhyme | `--rhythmic "13"` then check the break by hand | | the penitent rogue in a Christian comic register |

**The explicitness ladder** for erotic verse: euphemism, then metaphor and double entendre, then
the primary obscenities. The brief's "explicitness" field sets the rung, and the register's
vocabulary follows it (unverified: J. N. Adams, *The Latin Sexual Vocabulary*, 1982, is the
source to consult before admitting a lexical row here).

## §2 Prose and monumental lanes

| Lane | Hard constraints |
|---|---|
| Collect | Address, relative clause of the divine deed (*qui …* + second person), petition (*da*, *concede*, *praesta*, softened by *quaesumus* / *propitius*), purpose (*ut …* + subjunctive, carrying the main cursus), conclusion matched to the addressee: to the Father *Per Dominum nostrum Iesum Christum Filium tuum, qui tecum vivit et regnat in unitate Spiritus Sancti, Deus, per omnia saecula saeculorum*; to the Son *Qui vivis et regnas cum Deo Patre in unitate Spiritus Sancti, Deus, per omnia saecula saeculorum*; short form *Per Christum Dominum nostrum* (unverified: check against the *Missale Romanum*). Vocatives: *Deus*, *Domine*, *Iesu*. No person drift (*qui docuisti … tua*). Every colon end on a cursus |
| Dedication | Dedicatee in the **dative** with epithets; dedicator in the nominative with an epithet of relation; object; verb (*dedicat*, *dedicavit*; lapidary *D·D·D*, *dat dicat dedicat*). "In memory of": *in memoriam* + genitive, or *memoriae* + genitive |
| Letter | Both parties in the third person at the head (*Marcus Alexandro suo s. d.*), never *Care amice*. Epistolary tenses take the reader's time (*scribebam*: "I am writing"). Valediction: *Vale*; *Cura ut valeas*. Roman dating counts inclusively back from Kalends, Nones, Ides (*a. d. VIII Kal. Oct.* = 24 September) |
| Inscription, epitaph | Nominal and asyndetic; the honoured in the dative, the dedicator in the nominative. Abbreviations **only** from the closed canonical set, never invented: D M, H S E, S T T L, V A, B M F, F C, D S P F C, D D D, H I, R I P, OB (unverified: the standard set in Cagnat, *Cours d'épigraphie latine*). Capitals, interpuncts, V for U, Roman numerals, line breaks by sense. Pagan D M never mixed with Christian formulas |
| Motto | Two to five words; a sententia or a verbless nominal phrase; favoured shapes: imperative, prepositional, scriptural fragment, antithesis. No English copula (*Veritas lux*, not *Veritas est lux*). Check *-que* scope and first-declension nominative/ablative ambiguity |
| Emblem | Three parts: motto (*inscriptio*), image (*pictura*), explanatory epigram (*subscriptio*) |
| Diploma, laudatio | *gradus* is fourth declension (*gradum*, *gradūs*); names declined in their case; dates in Roman numerals; honours *cum laude*, *magna cum laude*, *summa cum laude* |
| Colophon | Place in the locative (*Venetiis*, *Londini*, *Romae*); the printer, not the book, as subject of *impressit* / *excudebat*; one dating formula per text |
| Doctrinal lens (principles, facets, vices) | A lens commands nothing: description in the gnomic present, counsel in the second-person present imperative (*noli* + infinitive for the negative), never the law's future imperative. One Latin unit per English unit, so the two face each other. Settle the terms before drafting and hold them to one sense each: the collisions that bite are a term the argument itself opposes (bias against prior, sample against instantiation) and a vice's name spent on its virtue (*religio* is a virtue in the schools; the cult of an excess is *superstitio*). A swap of a gendered term breaks agreement several words away: re-audit the whole sentence. Quoted Fathers and Doctors are fetched, not recalled (Thomas wrote *sub qualibet parte specierum*, not *in*). Flames close as sententiae, the load word last |
| Legal and statutory prose (*sermo legum*) | Register of Cicero, *De legibus* 2.18 (*paulo antiquiora quam hic sermo noster est*), the *Digest* (`D.1.3`, `D.50.17`), Cod. 1.14.4, the Rule of Benedict, and Aquinas *ST* I-II qq.90–97 (`corpus/2026-lex-domus/`). **The grammar of standing** shows who is bound by the mood: third-person future imperative (*-to*, *-nto*, *-tor*, *-ntor*; *ne … -to*) for law laid on the resident/agents, with the subject named at every change; impersonal gerundive of obligation (*-ndum est*) for rules of reading and general duties; jussive subjunctive where a party acts once; first-person plural hortatory reserved to the covenanted parties together; first-person singular (*profiteor* + acc./inf., future indicative promises, solemn present *do*) for the operator's words; gnomic present indicative or *esto* / *sunto* for constitutive declarations only (a duty in the gnomic present is error class 2.9: it reads as description, not command). **Rhythm (`latin scan --prose --legal`):** no unquoted heroic close (`– ⏑ ⏑ – x`); long periods and professions close on a favoured clausula (ideally also a cursus); short constitutive clauses may close spondaically on `-tō` / `-ntō` / *estō* / *suntō* (Cic. *Leg.* 2.19). Verbatim quotations in `«…»` keep their author's words and are exempt from the clausula rule. **Divergence ledger:** when the English is prior and given, every point where the Latin says more, less, or other is logged (`★` for scope/duty changes) for the operator's ruling (`Titulus II.12`). Avoid Twelve-Tables spelling pastiche (*ast*, *endo*), *testamentum* for a living covenant (Heb 9:17), *sancire* for non-penal enactment (use *condere*), and penal apodoses where the record is the only sanction |
| Scholastic article | *Videtur quod … Sed contra … Respondeo dicendum quod … Ad primum ergo dicendum*; the objection stated at its strongest before it is answered |
| History, portrait | One subject held; participles and ablative absolutes carry the logistics; the terminal clause that judges |

**Greek inside Latin.** Greek names take their Greek endings and quantities; the lexicon is weak
on them (`latin scan` marks them `unknown`), so each is confirmed by hand and, once confirmed,
added to `projects/linguae/data/overlays/house-patches.tsv` with its source. In letters, Cicero
writes Greek words in Greek.
