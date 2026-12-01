# Delivery

How a finished piece reaches its addressee: sources, the page, the voice, and where it stays.

## §1 Sources

Model and exemplar texts are fetched, never recalled (skill §3, step 2): The Latin Library,
Perseus (Perseus Hopper and the Scaife viewer), LacusCurtius. Save the text beside the piece's working files with
its URL. Name the edition wherever readings vary (the Vulgate in its Clementine or Weber form;
Horace's *libens* / *lubens*). Line numbering differs between sites; cite by the edition you
fetched.

## §2 The page

**Orthography is a choice at each moment** (skill §2.1). Classical *u* / *v* and *i* / *j*,
ecclesiastical *æ* and *j*, medieval *e* for *ae* and *michi*: whatever serves the piece. Record
the choice in the ledger. An *unintended* inconsistency is an error; a declared mix is a choice.

**Macrons in print.** Decide yes or no for the piece. If yes, the source of every macron is the
reading `latin scan` printed and the composer confirmed (step 6), never memory.

**Sigla.** In any edition printing Latin, raised letters key the notes; † is reserved for the crux
.

**Lapidary form.** Capitals; interpuncts between words (`·`); V for U; Roman numerals; line breaks
by sense; abbreviations only from the closed set (`references/lanes.md` §2).

**LuaLaTeX.** Verse layout, chapbook construction and imposition traps are in
; this file does not restate them. For Latin
hyphenation: `\usepackage{polyglossia}` with `\setotherlanguage[variant=classic]{latin}` and
`\textlatin{…}` (compile-checked with EB Garamond, 2026-09-25). The variants `classic`,
`ecclesiastic`, `modern` and `medieval` all compile, and they break words differently: `classic`
gives *con-tic-u-e-runt*, the others *con-ti-cu-e-runt*. Match the variant to the chosen
orthography. **The language switch also rewrites the glyphs, under every variant:** inside
`\textlatin{…}` or a `latin` environment, EB Garamond printed every lowercase *u* as *v*
(*svtorem pveri*, `classic`, 2026-09-24; *svbscriptione*, `modern`, 2026-09-29), while text
extraction still returned *u*, so only the rendered page shows the fault. The cause is the font's
own Latin localized forms, which the language tag switches on; keep the hyphenation and turn them
off with `RawFeature={-locl}` on every EB Garamond family the Latin is set in (small caps
included). Check the rendered PDF itself, not the source.

## §3 Pronunciation school

Choose by lane: restored classical for classical-register verse spoken as the Romans heard it;
ecclesiastical (Italianate) for liturgical texts, hymns and sequences, and wherever the piece will
be sung in a church setting. The choice goes in the brief, because sonic review (step 10) and
any render depend on it.

## §4 Speech and song

Every ElevenLabs call runs through the /ludus brush (ledger, cost, cache); this section carries
only what is specific to Latin. Measured 2026-09-25 across 161 calls (timing and Whisper word
recovery only; nobody had listened yet). Re-measure on any model or voice change, or once the
operator has listened.
- **Macrons are ignored** by every model: long and short words come out the same length.
- **Restored classical:** `eleven_flash_v2_5` (or `eleven_turbo_v2_5`) with `language_code: it`,
  reading a respelling with long vowels written double, *u* for consonantal *v*, *ai* for *ae*,
  and a grave accent on the stress. Long/short word ratio 1.23 to 1.36. A pronunciation
  dictionary on the account can swap the respelling in from macron text at generation time.
  Voice George held length best (Alice for a female voice); stability 0.8; speed 1.0, or 0.8 for
  slow drills.
- **`eleven_v3` erases vowel length** whatever it is sent; it is the clearest reader when length
  does not matter.
- **IPA phoneme tags are useless** for Latin.
- **Ecclesiastical:** `eleven_flash_v2_5`, `it`, an Italian library voice, plain Latin; respell only
  where it misses (*ti* before a vowel as *zi*, *ae* / *oe*, *y*).
- **Open:** whether a doubled vowel is heard as one long vowel or as two syllables; the respelling
  of initial *v* garbled one line. The operator's ear settles both.

Music (the sung duet) uses `music_v2_5` composition plans through /ludus; the Latin text goes in
as written, and the operator's ear is the review.

## §5 Where it goes, and privacy

The piece and everything that made it are filed in its folder in the private pieces repo,
`<yyyy>-<slug>/` (step 15). Delivery to the addressee is the operator's act: the composer prepares the PDF, the
audio or the text, and never sends it. Intimate pieces never enter the tracked opus tree, a forge
handle, a public surface, or an Artifact.
