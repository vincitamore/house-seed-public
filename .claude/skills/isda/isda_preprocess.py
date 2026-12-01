#!/usr/bin/env python3
"""
ISDA Preprocessor. Measurement, not judgment.

Philosophy: this tool provides raw quantitative data to anchor semantic analysis.
It does NOT classify content into strata; that requires understanding.

What this tool does:
  - Measures bytes, words, sentences, paragraphs (unambiguous).
  - Maps structure: sections are exact markdown headings, never guessed.
  - Computes lexical statistics: TTR, sentence distribution (statistical).
  - Propositional density estimate (Arithmetica raw feature).
  - Prosody profile: sentence length variance plus syllable estimate (Musica raw feature).
  - Trajectory profile: per-segment information intensity scaffolding (Astronomia raw feature).
  - Extracts candidates for review: quotes, repeated phrases, citation patterns.
  - Scores a completed stratum ledger into SCR / ND / RI (--ledger).
  - Excludes markup (frontmatter, code, tables, link targets) from prose statistics.
  - Per-segment rollups so local density is visible.
  - Records telos and substrate as metadata for downstream analysis.

What this tool does NOT do:
  - Classify content into Grammatica / Dialectica / Rhetorica / Arithmetica / Geometria / Musica / Astronomia
  - Assign Stock / Implied / Selected / Original intensity tags
  - Determine if repetition is redundancy or rhetorical device
  - Judge what counts as a "proper noun" vs common word
  - Run full CPIDR (POS-tag rules require a POS tagger dependency);
    we use a content-word heuristic as a reproducible proxy

Usage:
    python isda_preprocess.py <file_path>
    python isda_preprocess.py <file_path> --telos "teach category theory to a beginner"
    python isda_preprocess.py <file_path> --telos "..." --substrate "public web"
    python isda_preprocess.py --text "inline text" --telos "..."
    cat file.txt | python isda_preprocess.py --stdin --telos "..."

The --telos and --substrate flags are optional but strongly recommended. They
are recorded in the output metadata so downstream analysis always carries the
interpretive frame. If omitted, a warning is emitted.

Output: JSON with measurements, seven-stratum raw features, and candidates for
human judgment.
"""

import argparse
import json
import re
import sys
import unicodedata
import zlib
from collections import Counter
from dataclasses import dataclass, asdict, field


# ---------- Dataclasses ----------


@dataclass
class Measurements:
    total_bytes: int
    total_chars: int
    total_words: int
    total_sentences: int
    total_paragraphs: int


@dataclass
class Structure:
    detected_sections: list[str]
    section_count: int
    paragraph_lengths: list[int]
    avg_paragraph_words: float
    median_paragraph_words: float


@dataclass
class SentenceProfile:
    avg_length_words: float
    median_length_words: float
    min_length: int
    max_length: int
    distribution: dict[str, int]
    lengths: list[int]


@dataclass
class LexicalProfile:
    unique_words: int
    type_token_ratio: float
    hapax_legomena: int
    hapax_ratio: float
    avg_word_length: float
    word_length_distribution: dict[int, int]


@dataclass
class SegmentStats:
    label: str
    start_offset: int
    end_offset: int
    bytes: int
    words: int
    sentences: int
    unique_words: int
    type_token_ratio: float
    hapax_ratio: float
    avg_sentence_length: float
    sentence_length_variance: float
    content_word_ratio: float


@dataclass
class ArithmeticaFeature:
    """Content-word ratio. RETIRED as propositional density (see analyze_arithmetica)."""
    total_propositions_est: int | None
    density_per_word: float | None
    density_per_sentence: float | None
    method: str
    note: str


@dataclass
class MusicaFeature:
    """Raw feature for Musica (local prosody). Unvalidated; no null model."""
    sentence_length_mean: float | None
    sentence_length_variance: float | None
    sentence_length_cv: float | None  # coefficient of variation
    avg_syllables_per_word_est: float | None
    rhetorical_figure_candidates: dict
    note: str


@dataclass
class AstronomiaFeature:
    """
    RETIRED. Astronomia had no valid mechanical implementation.

    Its reported range and variance were set statistics and therefore order-free:
    0 of 1,197 segment permutations, including full reversals, changed either
    value. Trajectory is an order property by definition, so the measure was
    falsified by construction rather than by a weak result. Its per-segment
    profile was additionally a verbatim duplicate of
    local_density.segments[].content_word_ratio.

    No number is emitted. The retirement record travels in the report so a reader
    who remembers the old fields learns why they are gone.
    """
    status: str
    construct: str
    why_retired: str
    superseded_by: str


@dataclass
class Candidate:
    type: str
    text: str
    position: int
    context: str
    note: str


# ---------- Stopword set for content-word heuristic ----------

# English function words: articles, auxiliaries, pronouns, conjunctions, etc.
# Used for the content-word heuristic that approximates Kintsch propositional density.
# Non-stopword tokens are treated as proposition-bearing content words.
STOPWORDS = {
    # articles
    "a", "an", "the",
    # auxiliaries
    "am", "is", "are", "was", "were", "be", "been", "being",
    "have", "has", "had", "having",
    "do", "does", "did", "doing", "done",
    "will", "would", "shall", "should", "can", "could", "may", "might",
    "must", "ought",
    # pronouns
    "i", "me", "my", "mine", "myself",
    "you", "your", "yours", "yourself", "yourselves",
    "he", "him", "his", "himself",
    "she", "her", "hers", "herself",
    "it", "its", "itself",
    "we", "us", "our", "ours", "ourselves",
    "they", "them", "their", "theirs", "themselves",
    "this", "that", "these", "those",
    "who", "whom", "whose", "which", "what",
    # conjunctions
    "and", "or", "but", "nor", "yet", "so", "for",
    "if", "then", "else", "when", "where", "while", "as", "because",
    "though", "although", "since", "unless", "until", "whether",
    # determiners
    "some", "any", "all", "every", "each", "no", "none",
    "many", "much", "more", "most", "few", "several", "such",
    # prepositions (arguably content-bearing in CPIDR but excluded here for simplicity)
    "of", "in", "on", "at", "to", "from", "by", "with", "about",
    "into", "onto", "upon", "over", "under", "through", "between",
    "among", "against", "before", "after", "during", "without", "within",
    # other function words
    "not", "only", "even", "also", "just", "very", "too",
    "there", "here", "now", "then",
}


# Ratified house exit codes (the opentui skill's CLI contract).
# 1 means "ran clean, found something actionable" — never use it for bad input,
# or a caller cannot distinguish a finding from a failure.
EXIT_OK = 0
EXIT_USAGE = 64      # malformed input: bad ledger, unreadable or non-UTF-8 file
EXIT_INTERNAL = 70   # a bug in this tool

# Segments shorter than this are excluded from Astronomia's peak/trough/range:
# a content-word ratio over a handful of tokens is noise, and short headings
# reach 1.0 trivially.
MIN_TRAJECTORY_SEGMENT_WORDS = 25

# Per-type ceiling on flagged candidates. Without it a table-heavy document
# emitted 1,512 repeated-phrase entries and a 772 KB report for a 163 KB source.
MAX_CANDIDATES_PER_TYPE = 25


# ---------- Tokenization primitives ----------


def strip_markup(text: str) -> tuple[str, dict]:
    """
    Separate prose from markup before any prose statistic is computed.

    Fenced code, inline code, HTML comments, YAML frontmatter, and table rows
    are not prose. Counting them inflates word totals, depresses type-token
    ratio, and floods the candidate extractor with syntax fragments: measured
    on a table-heavy skill document, 27% of "words" were code tokens and 86%
    of flagged candidates were markup artifacts such as '| |---|---|'.

    Link syntax is unwrapped rather than dropped — the visible text of a link
    is prose, its URL and path slug are not.

    Returns the prose text and a record of what was removed, so the exclusion
    is visible in the report rather than silent.
    """
    stats = {
        'frontmatter_bytes': 0,
        'code_block_bytes': 0,
        'inline_code_bytes': 0,
        'table_row_bytes': 0,
        'html_comment_bytes': 0,
        'link_target_bytes': 0,
    }

    fm = re.match(r'\A---\r?\n.*?\r?\n---\r?\n', text, re.DOTALL)
    if fm:
        stats['frontmatter_bytes'] = len(fm.group(0).encode('utf-8'))
        text = text[fm.end():]

    def eat(pattern, key, repl='\n', flags=0):
        nonlocal text
        total = 0

        def sub(m):
            nonlocal total
            total += len(m.group(0).encode('utf-8'))
            return repl

        text = re.sub(pattern, sub, text, flags=flags)
        # Accumulate: two calls share the code_block_bytes key (``` and ~~~ fences),
        # and plain assignment let the second — which almost never matches — overwrite
        # the first with zero. The stripping worked; only the reported statistic lied,
        # which is why no test of behaviour could catch it.
        stats[key] = stats.get(key, 0) + total

    eat(r'<!--.*?-->', 'html_comment_bytes', flags=re.DOTALL)
    eat(r'^[ \t]*```.*?^[ \t]*```[ \t]*$', 'code_block_bytes',
        flags=re.DOTALL | re.MULTILINE)
    eat(r'^[ \t]*~~~.*?^[ \t]*~~~[ \t]*$', 'code_block_bytes',
        flags=re.DOTALL | re.MULTILINE)
    eat(r'`[^`\n]+`', 'inline_code_bytes', repl=' ')

    # Markdown and wiki links: keep the label, drop the target.
    def unlink(m):
        stats['link_target_bytes'] += len(m.group(0).encode('utf-8')) - len(
            m.group(1).encode('utf-8'))
        return m.group(1)

    text = re.sub(r'\[([^\]\n]+)\]\([^)\n]*\)', unlink, text)
    text = re.sub(r'\[\[([^\]\n|]+)(?:\|([^\]\n]+))?\]\]',
                  lambda m: m.group(2) or m.group(1).split('/')[-1], text)

    kept = []
    for line in text.split('\n'):
        if line.count('|') >= 2 and line.strip().startswith('|'):
            stats['table_row_bytes'] += len(line.encode('utf-8'))
            continue
        kept.append(line)
    text = '\n'.join(kept)

    # Emphasis markers are punctuation, not words. Left in place they became
    # sentence openings: two of four anaphora hits on one real document were the
    # literal token `**`. Keep the emphasized text, drop the marks.
    text = re.sub(r'(\*\*\*|\*\*|\*|___|__|_)(?=\S)(.*?)(?<=\S)\1', r'\2', text, flags=re.DOTALL)

    return text, stats


# Lines that are their own prosodic unit even without terminal punctuation:
# markdown headings, list items, blockquote markers, definition rows.
_BLOCK_LINE = re.compile(r'^[ \t]*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s*)')


def _mark_class() -> str:
    """The Unicode combining marks (Mn/Mc/Me) as a regex character class.

    Derived from the running interpreter's tables (~0.1 s at import, then
    cached in the compiled pattern) rather than hand-listed, so a Python
    upgrade that adds marks is picked up instead of silently missed.
    """
    marks = [cp for cp in range(sys.maxunicode + 1)
             if unicodedata.category(chr(cp)) in ('Mn', 'Mc', 'Me')]
    parts = []
    start = prev = marks[0]
    for cp in marks[1:]:
        if cp == prev + 1:
            prev = cp
            continue
        parts.append(re.escape(chr(start)) if start == prev
                     else '%s-%s' % (re.escape(chr(start)), re.escape(chr(prev))))
        start = prev = cp
    parts.append(re.escape(chr(start)) if start == prev
                 else '%s-%s' % (re.escape(chr(start)), re.escape(chr(prev))))
    return ''.join(parts)


_MARKS = _mark_class()
_WORD = re.compile(
    r'[^\W\d_][%s]*(?:[^\W\d_][%s]*)*' % (_MARKS, _MARKS), re.UNICODE)


def tokenize_words(text: str) -> list[str]:
    """
    Letter runs with their combining marks, Unicode-aware.

    Two defects are closed here, both measured on real text.

    The original pattern was `\\b[a-zA-Z]+\\b`, under which any word containing a
    non-ASCII letter counted as ZERO words — `naïve`, `café`, and every
    non-English token vanished from word counts, lexical statistics and
    propositional density, silently and biased toward exactly the texts where it
    matters. `[^\\W\\d_]+` is the Unicode letter-run: word characters minus digits
    and underscore.

    But the letter-run alone treats a combining mark as a word boundary, which
    no orthography does: pointed Hebrew shattered 3 words into 11 tokens,
    Arabic with harakat 2 into 5, Devanagari 2 into 5, and NFD-normalized
    Latin likewise. UAX #29's word-boundary rule WB4 ignores Extend characters
    — marks never break a word — so a mark now attaches to its base. A word may
    not START with one; a stray mark after punctuation is not a word.

    This corrupted `type_token_ratio`, `hapax_ratio`, `unique_words` and
    `avg_word_length` for any document quoting pointed Hebrew, since every
    fragment counted as its own type. Word COUNT was affected too, which is why
    a coverage check alone could not see it.

    The residual case this caught in the corpus: Turkish `İ` (U+0130)
    lowercases to `i` + COMBINING DOT ABOVE, so `İstanbul` counted as two
    words under the letter-run.
    """
    return _WORD.findall(text.lower())


def tokenize_sentences(text: str) -> list[str]:
    """
    Split into sentences, treating markdown block starts as boundaries.

    A bulleted or headed line is a complete utterance whether or not it ends
    in a period. Splitting on terminal punctuation alone merges an entire list
    into one pseudo-sentence: an 18-item index produced a single 1,492-word
    "sentence" and a sentence-length CV of 4.196, which silently destroys every
    Musica feature computed downstream.
    """
    protected = text
    abbrevs = ['Mr', 'Mrs', 'Ms', 'Dr', 'Prof', 'Inc', 'Ltd', 'Jr', 'Sr',
               'vs', 'etc', 'i.e', 'e.g']
    for abbr in abbrevs:
        protected = re.sub(rf'\b{abbr}\.\s', f'{abbr}<DOT> ', protected)

    units = []
    current: list[str] = []
    for line in protected.split('\n'):
        if _BLOCK_LINE.match(line) or not line.strip():
            if current:
                units.append(' '.join(current))
                current = []
            if line.strip():
                units.append(re.sub(r'^[ \t]*(?:#{1,6}|[-*+]|\d+[.)]|>)\s*', '', line))
        else:
            current.append(line.strip())
    if current:
        units.append(' '.join(current))

    sentences = []
    for unit in units:
        for s in re.split(r'[.!?]+\s+', unit):
            s = s.replace('<DOT>', '.').strip()
            if s:
                sentences.append(s)
    return sentences


def extract_paragraphs(text: str) -> list[str]:
    paragraphs = re.split(r'\n\s*\n|\r\n\s*\r\n', text)
    return [p.strip() for p in paragraphs if p.strip()]


# One heading definition, shared by section detection and segmentation, so the
# two can never disagree about what a section is.
HEADING_RE = re.compile(r'^(#{1,6})\s+(.+?)\s*$')


def extract_headings(text: str) -> list[str]:
    """
    Markdown headings, exactly. A heading is declared by syntax, so nothing here
    guesses: the capitalization heuristic this replaces carried a measured ~25%
    false-positive rate on ordinary documents, flagging table rows and short
    capitalized sentences as sections.
    """
    return [
        m.group(2).strip()
        for line in text.split('\n')
        if (m := HEADING_RE.match(line.strip()))
    ]


# ---------- Content-word heuristic ----------


def count_content_words(words: list[str]) -> int:
    """
    CPIDR-lite approximation. Count words NOT in the function-word stoplist
    as proposition-bearing content words. This is a rough proxy for Kintsch
    propositional density (propositions per word). Real CPIDR uses POS tags
    + ~40 adjustment rules; this is a reproducible deterministic approximation
    with no external dependencies.
    """
    return sum(1 for w in words if w not in STOPWORDS)


def estimate_syllables(word: str) -> int:
    """
    Vowel-group heuristic for syllable estimation.
    Not linguistically precise; close enough for relative variance.
    """
    word = word.lower().strip()
    if not word:
        return 0
    count = 0
    prev_was_vowel = False
    vowels = "aeiouy"
    for char in word:
        is_vowel = char in vowels
        if is_vowel and not prev_was_vowel:
            count += 1
        prev_was_vowel = is_vowel
    if word.endswith("e") and count > 1:
        count -= 1
    return max(1, count)


def detect_rhetorical_figure_candidates(sentences: list[str]) -> dict:
    """
    Anaphora only. Isocolon and tricolon are RETIRED.

    Isocolon measured omega-squared = -0.035 (p = 0.62) across genres: no signal
    on real text. Worse, the "0.15-0.26 null band" this tool used to publish
    beside it was the measuring corpus's own interquartile range — a null derived
    from the data it judges cannot fire. Tricolon moved +41% under a perturbation
    that destroys tricola, which is the wrong sign.

    Anaphora survives because it is rare enough that a non-zero count is worth a
    human look, but it is UNVALIDATED: no null model, no discrimination test.
    It is reported as a candidate count, never as a finding.

    Computational rhetoric is an open research problem — the best supervised
    chiasmus classifiers reach F1 around 0.78 with training data — so a detector
    here should be read as a pointer for a human, not as a measurement.
    """
    anaphora = 0
    for i in range(len(sentences) - 1):
        s1 = sentences[i].lower().split()[:2]
        s2 = sentences[i + 1].lower().split()[:2]
        if s1 and s2 and s1 == s2:
            anaphora += 1

    return {
        'anaphora_candidates': anaphora,
        'adjacent_pairs': max(0, len(sentences) - 1),
        'status': 'unvalidated',
        'retired': {
            'isocolon': 'omega-squared -0.035, p 0.62; published null band was the corpus IQR',
            'tricolon': 'moved +41% under a perturbation that destroys tricola',
        },
        'note': (
            'Anaphora is a candidate count for a human to inspect, not a measurement. '
            'It has no null model and no discrimination test. Do not read it as evidence '
            'of rhetorical density.'
        ),
    }


# ---------- Core measurement ----------


def measure(text: str) -> Measurements:
    paragraphs = extract_paragraphs(text)
    sentences = tokenize_sentences(text)
    words = tokenize_words(text)

    return Measurements(
        total_bytes=len(text.encode('utf-8')),
        total_chars=len(text),
        total_words=len(words),
        total_sentences=len(sentences),
        total_paragraphs=len(paragraphs)
    )


def analyze_structure(text: str) -> Structure:
    paragraphs = extract_paragraphs(text)
    sections = extract_headings(text)

    para_lengths = [len(tokenize_words(p)) for p in paragraphs]
    sorted_lengths = sorted(para_lengths) if para_lengths else [0]
    median_idx = len(sorted_lengths) // 2

    return Structure(
        detected_sections=sections,
        section_count=len(sections),
        paragraph_lengths=para_lengths,
        avg_paragraph_words=round(sum(para_lengths) / len(para_lengths), 2) if para_lengths else 0,
        median_paragraph_words=sorted_lengths[median_idx] if sorted_lengths else 0
    )


def analyze_sentences(text: str) -> SentenceProfile:
    sentences = tokenize_sentences(text)
    lengths = [len(tokenize_words(s)) for s in sentences]

    if not lengths:
        return SentenceProfile(0, 0, 0, 0, {}, [])

    sorted_lengths = sorted(lengths)
    median_idx = len(sorted_lengths) // 2

    dist = {'short_1_10': 0, 'medium_11_20': 0, 'long_21_35': 0, 'very_long_36_plus': 0}
    for length in lengths:
        if length <= 10:
            dist['short_1_10'] += 1
        elif length <= 20:
            dist['medium_11_20'] += 1
        elif length <= 35:
            dist['long_21_35'] += 1
        else:
            dist['very_long_36_plus'] += 1

    return SentenceProfile(
        avg_length_words=round(sum(lengths) / len(lengths), 2),
        median_length_words=sorted_lengths[median_idx],
        min_length=min(lengths),
        max_length=max(lengths),
        distribution=dist,
        lengths=lengths
    )


def analyze_lexical(text: str) -> LexicalProfile:
    words = tokenize_words(text)
    if not words:
        return LexicalProfile(0, 0, 0, 0, 0, {})

    word_counts = Counter(words)
    unique = len(word_counts)
    hapax = sum(1 for w, c in word_counts.items() if c == 1)

    # Was an ASCII-only pattern, so word-length statistics silently excluded every
    # accented or non-Latin word while every other field counted it. The Unicode fix
    # changed tokenize_words and missed this second inline pattern in the same file.
    length_dist = Counter(len(w) for w in words)

    return LexicalProfile(
        unique_words=unique,
        type_token_ratio=round(unique / len(words), 4),
        hapax_legomena=hapax,
        hapax_ratio=round(hapax / unique, 4) if unique else 0,
        avg_word_length=round(sum(len(w) for w in words) / len(words), 2),
        word_length_distribution=dict(sorted(length_dist.items()))
    )


def analyze_arithmetica(text: str) -> ArithmeticaFeature:
    """
    Arithmetica raw feature: propositional density estimate.

    RETIRED AS PROPOSITIONAL DENSITY; retained as an honestly-named content-word
    ratio. The scaling constant is 0.55 (the docstring previously said 0.5 and the
    code said 0.55, with nothing forcing them to agree).

    Why retired: the value survives a global word scramble with a 1.6% move, so it
    does not measure propositions. It also reads Hopkins at 0.367 against this
    framework's own stated 0.11 — 3.3x off its own calibration case — and it is an
    exact affine function of the content-word ratio, which the report already
    carries under its own name.

    Real propositional analysis needs a POS tagger (CPIDR, Brown et al. 2008; the
    `ideadensity` port reproduces it to ~0.5%). Until that lands this is inventory.

    For precise measurements, use real CPIDR (Brown et al. 2008) via its
    Python port. This preprocessor is measurement-only; the density estimate
    is an anchor for semantic analysis, not a replacement.
    """
    words = tokenize_words(text)
    sentences = tokenize_sentences(text)

    if not words:
        # null, never 0.0 — a zero here reads as a measured emptiness rather than
        # an absent measurement, and downstream arithmetic silently consumes it.
        return ArithmeticaFeature(
            total_propositions_est=None,
            density_per_word=None,
            density_per_sentence=None,
            method="content-word heuristic (retired as propositional density)",
            note="No words to analyze; no value emitted."
        )

    content_count = count_content_words(words)
    # Rough calibration: CPIDR-style density for typical prose is 0.3-0.5 prop/word;
    # content_words/total_words is typically 0.5-0.7. We scale by ~0.55 to match.
    prop_estimate = int(content_count * 0.55)
    density_per_word = round(prop_estimate / len(words), 4)
    density_per_sentence = round(prop_estimate / max(1, len(sentences)), 4)

    return ArithmeticaFeature(
        total_propositions_est=prop_estimate,
        density_per_word=density_per_word,
        density_per_sentence=density_per_sentence,
        method="content-word heuristic (CPIDR-lite proxy, not real CPIDR)",
        note=(
            "Typical ranges: expository prose 0.25-0.35, argumentative 0.25-0.30, "
            "lyric poetry 0.10-0.15, dense technical 0.35-0.50. "
            "For precision, use real CPIDR (Brown et al. 2008)."
        ),
    )


def analyze_musica(text: str) -> MusicaFeature:
    """
    Musica raw feature: local prosody profile.

    Measures sentence-length variance (a proxy for rhythmic variation),
    average syllables per word (metrical proxy), and count of
    candidate rhetorical figures. Does NOT compute K(prosody | Pi_local)
    directly; that requires a trained prosodic-expectation model.
    """
    sentences = tokenize_sentences(text)
    words = tokenize_words(text)

    if not sentences or not words:
        return MusicaFeature(
            sentence_length_mean=None,
            sentence_length_variance=None,
            sentence_length_cv=None,
            avg_syllables_per_word_est=None,
            rhetorical_figure_candidates={},
            note="Insufficient text for Musica feature extraction.",
        )

    sentence_lengths = [len(tokenize_words(s)) for s in sentences]
    mean_length = sum(sentence_lengths) / len(sentence_lengths)

    variance = sum((l - mean_length) ** 2 for l in sentence_lengths) / len(sentence_lengths)
    cv = (variance ** 0.5 / mean_length) if mean_length > 0 else 0

    syllable_counts = [estimate_syllables(w) for w in words]
    avg_syllables = sum(syllable_counts) / len(syllable_counts) if syllable_counts else 0

    figure_count = detect_rhetorical_figure_candidates(sentences)

    return MusicaFeature(
        sentence_length_mean=round(mean_length, 2),
        sentence_length_variance=round(variance, 2),
        sentence_length_cv=round(cv, 4),
        avg_syllables_per_word_est=round(avg_syllables, 2),
        rhetorical_figure_candidates=figure_count,
        note=(
            "Raw features for local prosody. High CV + high figure count suggests "
            "marked Musica content (candidate for Selected or Original intensity). "
            "Low CV + zero figures suggests rhythmically flat prose (Stock). "
            "Interpretation against Pi_local (genre-conditional UID null) requires judgment."
        ),
    )


def analyze_astronomia(segments: list[SegmentStats]) -> AstronomiaFeature:
    """
    Emit the retirement record. Deliberately ignores its argument.

    Kept as a function so the report shape stays explicit about the absence
    rather than silently dropping a key readers may look for.
    """
    return AstronomiaFeature(
        status='retired',
        construct='global argumentative trajectory (UID deviation at document scale)',
        why_retired=(
            'range and variance are order-free set statistics: 0 of 1,197 segment '
            'permutations, including full reversals, changed either value. A '
            'trajectory measure invariant to order is falsified by construction.'
        ),
        superseded_by=(
            'nothing yet. The per-segment content-word ratio it reported survives, '
            'honestly named, at local_density.segments[].content_word_ratio, where '
            'it is inventory and claims nothing about trajectory.'
        ),
    )


# ---------- Segmentation and per-segment rollup ----------


def segment_by_markdown_headers(text: str) -> list[tuple[str, int, int]]:
    segments = []
    lines = text.split('\n')
    current_label = 'preamble'
    current_start = 0
    pos = 0

    for line in lines:
        line_with_nl = line + '\n'
        header_match = HEADING_RE.match(line)
        if header_match:
            if pos > current_start:
                segments.append((current_label, current_start, pos))
            current_label = header_match.group(2).strip()
            current_start = pos
        pos += len(line_with_nl)

    if pos > current_start:
        segments.append((current_label, current_start, min(pos, len(text))))

    if len(segments) == 1 and segments[0][0] == 'preamble':
        return [('(whole document)', 0, len(text))]

    return segments


def segment_equal_chunks(text: str, target_chunks: int = 5) -> list[tuple[str, int, int]]:
    total_len = len(text)
    if total_len == 0:
        return []

    chunk_size = max(1, total_len // target_chunks)
    segments = []
    pos = 0
    chunk_num = 1

    while pos < total_len and chunk_num <= target_chunks:
        end_target = min(pos + chunk_size, total_len)

        if chunk_num < target_chunks:
            next_break = text.find('\n\n', end_target)
            if next_break != -1 and next_break - end_target < chunk_size // 2:
                end_target = next_break + 2
        else:
            end_target = total_len

        segments.append((f'chunk {chunk_num}', pos, end_target))
        pos = end_target
        chunk_num += 1

    return segments


def analyze_segment(label: str, start: int, end: int, segment_text: str) -> SegmentStats:
    words = tokenize_words(segment_text)
    sentences = tokenize_sentences(segment_text)
    word_counts = Counter(words)
    unique = len(word_counts)
    hapax = sum(1 for _, c in word_counts.items() if c == 1)
    sentence_lengths = [len(tokenize_words(s)) for s in sentences]

    content_count = count_content_words(words)

    mean_sentence_length = (
        sum(sentence_lengths) / len(sentence_lengths) if sentence_lengths else 0
    )
    variance = (
        sum((l - mean_sentence_length) ** 2 for l in sentence_lengths)
        / len(sentence_lengths)
        if sentence_lengths
        else 0
    )

    return SegmentStats(
        label=label,
        start_offset=start,
        end_offset=end,
        bytes=len(segment_text.encode('utf-8')),
        words=len(words),
        sentences=len(sentences),
        unique_words=unique,
        type_token_ratio=round(unique / len(words), 4) if words else 0,
        hapax_ratio=round(hapax / unique, 4) if unique else 0,
        avg_sentence_length=round(mean_sentence_length, 2),
        sentence_length_variance=round(variance, 2),
        content_word_ratio=round(content_count / len(words), 4) if words else 0,
    )


def compute_local_rollup(segments: list[SegmentStats]) -> dict:
    if not segments:
        return {}

    hapax_ratios = [s.hapax_ratio for s in segments]
    ttrs = [s.type_token_ratio for s in segments]
    content_ratios = [s.content_word_ratio for s in segments]

    def stats(values: list[float]) -> dict:
        if not values:
            return {'median': 0, 'min': 0, 'max': 0, 'range': 0}
        sorted_vals = sorted(values)
        n = len(sorted_vals)
        median = (
            sorted_vals[n // 2]
            if n % 2 == 1
            else (sorted_vals[n // 2 - 1] + sorted_vals[n // 2]) / 2
        )
        return {
            'median': round(median, 4),
            'min': round(min(values), 4),
            'max': round(max(values), 4),
            'range': round(max(values) - min(values), 4),
        }

    return {
        'segment_count': len(segments),
        'hapax_ratio': stats(hapax_ratios),
        'type_token_ratio': stats(ttrs),
        'content_word_ratio': stats(content_ratios),
        'note': (
            'hapax_ratio is a LEXICAL novelty proxy, not semantic novelty density. '
            'content_word_ratio is an Arithmetica/Astronomia raw feature. '
            'High variance across segments flags uneven texts that need local analysis. '
            'Stratum intensity tagging (Stock/Implied/Selected/Original) requires semantic judgment.'
        ),
    }


# ---------- Candidate extraction ----------


def extract_candidates(text: str) -> list[Candidate]:
    candidates = []

    for match in re.finditer(r'["\u201C\u201D]([^"\u201C\u201D]{5,200})["\u201C\u201D]', text):
        start = max(0, match.start() - 30)
        end = min(len(text), match.end() + 30)
        candidates.append(Candidate(
            type='quoted_string',
            text=match.group(0),
            position=match.start(),
            context=text[start:end],
            note='May be citation, technical term, ironic usage, or emphasis; requires judgment'
        ))

    for match in re.finditer(r'https?://[^\s<>"{}|\\^`\[\]]+', text):
        candidates.append(Candidate(
            type='url',
            text=match.group(0),
            position=match.start(),
            context='',
            note='External reference, clearly retrievable (Memoria-substrate)'
        ))

    for match in re.finditer(r'\([A-Z][a-z]+(?:\s+(?:et al\.?|&|and)\s+[A-Z][a-z]+)?,?\s*\d{4}[a-z]?\)', text):
        candidates.append(Candidate(
            type='citation_pattern',
            text=match.group(0),
            position=match.start(),
            context='',
            note='Academic citation, likely Memoria-substrate pointer'
        ))

    for match in re.finditer(r'\[\d+\]', text):
        candidates.append(Candidate(
            type='citation_pattern',
            text=match.group(0),
            position=match.start(),
            context='',
            note='Numeric citation marker, likely Memoria-substrate pointer'
        ))

    words_lower = text.lower().split()
    seen_phrases = set()

    for n in range(3, 7):
        if n > len(words_lower):
            continue
        ngrams = [' '.join(words_lower[i:i + n]) for i in range(len(words_lower) - n + 1)]
        counts = Counter(ngrams)

        for phrase, count in counts.items():
            if count >= 2 and phrase not in seen_phrases:
                is_subset = any(phrase in p and phrase != p for p in seen_phrases)
                if not is_subset:
                    seen_phrases.add(phrase)
                    pos = text.lower().find(phrase)
                    candidates.append(Candidate(
                        type='repeated_phrase',
                        text=phrase,
                        position=pos,
                        context=f'Appears {count} times',
                        note=(
                            'May be redundancy OR intentional rhetorical device; requires judgment. '
                            'Repeated openings suggest anaphora (Musica); repeated structure '
                            'suggests isocolon (Musica); repeated content suggests Rhetorica emphasis '
                            'or redundancy.'
                        ),
                    ))

    return sorted(candidates, key=lambda x: x.position)


# ---------- Report assembly ----------


def generate_report(text: str, telos: str | None, substrate: str | None,
                    keep_markup: bool = False) -> dict:
    raw_text = text
    if keep_markup:
        prose, strip_stats = text, {}
    else:
        prose, strip_stats = strip_markup(text)

    # Document-level size is reported over the source; every prose statistic is
    # computed over prose only.
    measurements = measure(raw_text)
    measurements.total_words = len(tokenize_words(prose))
    measurements.total_sentences = len(tokenize_sentences(prose))

    structure = analyze_structure(raw_text)
    sentences = analyze_sentences(prose)
    lexical = analyze_lexical(prose)
    candidates = extract_candidates(prose)

    arithmetica = analyze_arithmetica(prose)
    musica = analyze_musica(prose)

    # Segment over prose, not source: headings inside fenced code blocks would
    # otherwise open segments of their own, and every segment's statistics would
    # be computed over markup.
    seg_ranges = segment_by_markdown_headers(prose)
    if len(seg_ranges) < 2:
        seg_ranges = segment_equal_chunks(prose, target_chunks=5)

    segments = [
        analyze_segment(label, start, end, prose[start:end])
        for label, start, end in seg_ranges
    ]
    rollup = compute_local_rollup(segments)

    astronomia = analyze_astronomia(segments)

    candidates_by_type: dict[str, list] = {}
    candidate_totals: dict[str, int] = {}
    for c in candidates:
        candidate_totals[c.type] = candidate_totals.get(c.type, 0) + 1
        bucket = candidates_by_type.setdefault(c.type, [])
        if len(bucket) < MAX_CANDIDATES_PER_TYPE:
            bucket.append(asdict(c))
    candidates_truncated = {
        t: n for t, n in candidate_totals.items() if n > MAX_CANDIDATES_PER_TYPE
    }

    warnings = []
    if not telos:
        warnings.append(
            'No --telos provided. ISDA results without a stated telos compress '
            'toward an undefined target and are not interpretable. State the task '
            'this text is trying to achieve.'
        )
    if not substrate:
        warnings.append(
            'No --substrate provided. Arithmetica-density can be computed without a '
            'substrate, but Dialectica, Memoria-retrievability, and the intensity tags '
            '(Stock/Implied/Selected/Original) are meaningless without a named retrieval '
            'substrate (public / corpus / context). State which.'
        )

    return {
        '_meta': {
            'tool': 'ISDA Preprocessor',
            'framework': 'ISDA seven-stratum Nicomachan-Boethian',
            'philosophy': 'Measurement, not judgment. All intensity tags require human/LLM analysis.',
            'warning': (
                'Do NOT treat raw feature values as stratum classifications. '
                'Stock/Implied/Selected/Original tagging requires semantic judgment.'
            ),
            'telos': telos,
            'substrate': substrate,
            'warnings': warnings,
        },
        'measurements': asdict(measurements),
        'structure': {
            **asdict(structure),
            'paragraph_lengths': (
                structure.paragraph_lengths[:20]
                if len(structure.paragraph_lengths) > 20
                else structure.paragraph_lengths
            ),
            '_truncated': len(structure.paragraph_lengths) > 20,
        },
        'sentences': {
            **asdict(sentences),
            'lengths': sentences.lengths[:50] if len(sentences.lengths) > 50 else sentences.lengths,
            '_truncated': len(sentences.lengths) > 50,
        },
        'lexical': asdict(lexical),
        'stratum_raw_features': {
            'arithmetica': asdict(arithmetica),
            'musica': asdict(musica),
            'astronomia': asdict(astronomia),
            'note': (
                'Grammatica, Dialectica, Rhetorica, Geometria raw features are computable '
                'from the structure/sentences/lexical sections above. '
                'Arithmetica/Musica/Astronomia require dedicated feature extractors provided here. '
                'Intensity tagging (Stock/Implied/Selected/Original) is semantic and not provided.'
            ),
        },
        'local_density': {
            'segments': [asdict(s) for s in segments],
            'rollup': rollup,
        },
        'candidates_for_review': {
            'total_flagged': len(candidates),
            'by_type': candidate_totals,
            'shown_per_type_cap': MAX_CANDIDATES_PER_TYPE,
            'truncated_types': candidates_truncated,
            'items': candidates_by_type,
        },
        'preprocessing': {
            'markup_excluded': not keep_markup,
            'excluded_bytes': strip_stats,
            'prose_bytes': len(prose.encode('utf-8')),
            'note': (
                'Word, sentence, lexical, Arithmetica, Musica and candidate figures are '
                'computed over prose with markup removed; total_bytes and section '
                'detection (exact markdown headings) read the source. Pass --keep-markup '
                'to measure the source verbatim instead.'
            ),
        },
    }


STRATA = [
    'grammatica', 'dialectica', 'rhetorica',
    'arithmetica', 'geometria', 'musica', 'astronomia',
]

ND_WEIGHT = {'Stock': 0.0, 'Implied': 0.1, 'Selected': 0.3, 'Original': 1.0}
RI_WEIGHT = {'Stock': 1.0, 'Implied': 0.7, 'Selected': 0.0, 'Original': 0.0}


ZDICT_CAP = 32768  # zlib compressobj zdict hard limit


def _as_utf8_bytes(value, field_name: str) -> bytes:
    """Accept str or bytes for the optional ledger document/substrate fields."""
    if isinstance(value, (bytes, bytearray)):
        return bytes(value)
    if isinstance(value, str):
        return value.encode('utf-8')
    raise TypeError(f'{field_name} must be str or bytes')


def compress_upper_bound(data: bytes, substrate: bytes | None = None) -> tuple[int, str]:
    """
    A lossless upper bound on K(d | substrate), via zlib level 9.

    K is uncomputable, so no estimate of it can be validated. A real compressor
    still bounds it from above: whatever zlib achieves, the true minimum is no
    larger. That one-sided fact is the only mechanical anchor this framework has.

    Container overhead is deliberately NOT subtracted. The bound is an achievable
    encoding length; stripping the header would report a number no encoder can hit.

    Returns (length, mode) where mode is 'primed' or 'unconditioned'.
    """
    if substrate:
        # RAW deflate (wbits=-15), not the zlib wrapper. The wrapped form costs 10
        # extra bytes per measurement — a 2-byte header, a 4-byte DICTID and a
        # 4-byte Adler-32 trailer — and DICTID re-identifies a dictionary the caller
        # has already declared as a parameter. Round-trip verified: raw deflate plus
        # the declared substrate reconstructs the document exactly, so this is a
        # decodable encoding and therefore a valid upper bound, 10 B tighter.
        # On the tightest calibration case that is a third of the available margin.
        co = zlib.compressobj(9, zlib.DEFLATED, -15, 8,
                              zlib.Z_DEFAULT_STRATEGY, substrate[:ZDICT_CAP])
        return len(co.compress(data) + co.flush()), 'primed'
    return len(zlib.compress(data, 9)), 'unconditioned'


def score_ledger(ledger: dict) -> dict:
    """
    Compute SCR / ND / RI from a completed stratum ledger.

    Arithmetic only, no judgment: the analyst supplies the compressed sizes and
    intensity tags, this reproduces the three metrics exactly as SKILL.md Step 5
    defines them and shows the per-stratum contributions.

    ND and RI are byte-weighted sums over compressed sizes, NOT unweighted
    per-stratum averages. Eyeballing them is the documented failure mode this
    mode exists to remove.

    Expected shape:
        {"raw_bytes": 14304,
         "strata": {"grammatica": {"compressed": 85, "intensity": "Selected"}, ...}}
    """
    errors = []

    raw_field = ledger.get('raw_bytes')
    raw = 0.0
    if isinstance(raw_field, (int, float)) and not isinstance(raw_field, bool) and raw_field > 0:
        raw = float(raw_field)
    else:
        errors.append('raw_bytes must be a positive number')

    strata = ledger.get('strata')
    if not isinstance(strata, dict):
        errors.append('strata must be an object keyed by the seven stratum names')
        strata = {}

    missing = [s for s in STRATA if s not in strata]
    if missing:
        errors.append(f'missing strata: {", ".join(missing)}')
    unknown = [s for s in strata if s not in STRATA]
    if unknown:
        errors.append(f'unknown strata: {", ".join(unknown)}')

    rows = {}
    for name in STRATA:
        row = strata.get(name)
        if not isinstance(row, dict):
            continue
        size = row.get('compressed')
        tag = row.get('intensity')
        if not isinstance(size, (int, float)) or size < 0:
            errors.append(f'{name}: compressed must be a non-negative number')
            continue
        if tag not in ND_WEIGHT:
            errors.append(
                f'{name}: intensity must be one of Stock, Implied, Selected, Original '
                f'(got {tag!r})'
            )
            continue
        rows[name] = (float(size), tag)

    if errors:
        return {'ok': False, 'errors': errors}

    total = sum(size for size, _ in rows.values())

    # A compressed core larger than the document it compresses is incoherent, and
    # the tool used to accept it and report the resulting SCR (0.14 observed).
    # This is also the weak form of the compression floor: K_tau <= |d|.
    if total > raw:
        return {'ok': False, 'errors': [
            f'total compressed ({total:g} B) exceeds raw_bytes ({raw:g} B). '
            'The telos-preserving core cannot be larger than the text; check the '
            'ledger rows or the measured raw length.'
        ]}
    if total <= 0:
        return {'ok': False, 'errors': ['total compressed size is zero']}

    # The compression floor: sum of compressed sizes must not exceed C(d | D).
    # A violation is a PROVABLE estimation error — the analyst has claimed the
    # telos-preserving core is larger than a known lossless encoding of the whole
    # document. Measured 2026-08-03 over the three calibration ledgers: 0 violations,
    # but Hopkins sits at 55.5% of |d| against a 60.7% threshold, so this is a live
    # gate on dense short text. It is near-vacuous on sparse pedagogical prose, where
    # English compresses at a near-constant ratio and the bound lands around 2.46x|d|.
    floor_info = {'checked': False,
                  'reason': 'no document supplied; pass --ledger-document to enable'}
    doc_field = ledger.get('document')
    if doc_field is not None:
        try:
            doc_bytes = _as_utf8_bytes(doc_field, 'document')
        except TypeError as exc:
            return {'ok': False, 'errors': [str(exc)]}
        if len(doc_bytes) != int(raw):
            return {'ok': False, 'errors': [
                f'document is {len(doc_bytes)} bytes but raw_bytes is {raw:g}; '
                'the SCR numerator and the compression floor must describe the '
                'same object.'
            ]}
        sub_bytes = None
        sub_field = ledger.get('substrate_text')
        if sub_field is not None:
            try:
                sub_bytes = _as_utf8_bytes(sub_field, 'substrate_text')
            except TypeError as exc:
                return {'ok': False, 'errors': [str(exc)]}
        c_bound, mode = compress_upper_bound(doc_bytes, sub_bytes)
        if total > c_bound:
            return {'ok': False, 'errors': [
                f'total compressed ({total:g} B) exceeds the zlib {mode} upper bound '
                f'C(d|D)={c_bound} B. The telos-preserving core cannot exceed a lossless '
                f'compression of the document, so at least one ledger row is overstated. '
                f'(One-sided: this catches cores claimed too large and cannot detect '
                f'cores claimed too small.)'
            ]}
        floor_info = {
            'checked': True,
            'mode': mode,
            'C': c_bound,
            'margin_bytes': round(c_bound - total, 2),
            'SCR_lower_bound': round(raw / c_bound, 4),
            'note': ('Necessary, not sufficient. Passing does not validate any estimate; '
                     'it only means no row is provably impossible.'),
        }

    contributions = {}
    nd_num = 0.0
    ri_num = 0.0
    for name, (size, tag) in rows.items():
        nd_c = size * ND_WEIGHT[tag]
        ri_c = size * RI_WEIGHT[tag]
        nd_num += nd_c
        ri_num += ri_c
        contributions[name] = {
            'compressed': size,
            'intensity': tag,
            'share_of_core': round(size / total, 4),
            'nd_contribution': round(nd_c, 3),
            'ri_contribution': round(ri_c, 3),
        }

    dominant = max(rows, key=lambda n: rows[n][0])

    return {
        'ok': True,
        'raw_bytes': raw_field,
        'total_compressed': round(total, 2),
        'metrics': {
            'SCR': round(raw / total, 2),
            'ND': round(nd_num / total, 3),
            'RI': round(ri_num / total, 3),
        },
        'arithmetic': {
            'SCR': f'{raw} / {round(total, 2)}',
            'ND': f'{round(nd_num, 2)} / {round(total, 2)}',
            'RI': f'{round(ri_num, 2)} / {round(total, 2)}',
        },
        'per_stratum': contributions,
        'dominant_stratum': dominant,
        'dominant_share_of_core': round(rows[dominant][0] / total, 4),
        'compression_floor': floor_info,
        'notes': [
            'ND and RI are byte-weighted over COMPRESSED sizes, not over raw bytes '
            'and not averaged per stratum.',
            'RI answers "how much of the irreducible core is a substrate pointer", '
            'not "how much of this text could be looked up". An all-Stock ledger '
            'scores exactly 1.0.',
            f'{dominant} carries {round(rows[dominant][0] / total * 100)}% of the core, '
            'so it dominates ND by construction; read the stratum profile alongside '
            'the number.',
        ],
    }


def main():
    parser = argparse.ArgumentParser(
        description='ISDA Preprocessor. Measurement, not judgment. Seven-stratum support.',
        epilog=(
            'Outputs raw data for semantic analysis. Does NOT classify strata. '
            '--telos and --substrate are recorded as metadata and emit warnings if missing. '
            '--ledger scores a completed ledger (SCR/ND/RI) and is pure arithmetic.'
        )
    )
    parser.add_argument('file', nargs='?', help='Path to text file')
    parser.add_argument('--text', '-t', help='Inline text to analyze')
    parser.add_argument('--stdin', '-s', action='store_true', help='Read from stdin')
    parser.add_argument('--pretty', '-p', action='store_true', help='Pretty-print JSON')
    parser.add_argument(
        '--telos',
        help='The task/purpose the text is trying to achieve. '
             'Recorded in output metadata. Strongly recommended.'
    )
    parser.add_argument(
        '--substrate',
        help='The retrieval substrate against which Arithmetica/Dialectica are evaluated '
             '(public / corpus / context + name). Strongly recommended.'
    )
    parser.add_argument(
        '--keep-markup', action='store_true',
        help='Measure the source verbatim instead of stripping markup first. '
             'Default is to exclude frontmatter, fenced and inline code, HTML '
             'comments, table rows, and link targets from every prose statistic, '
             'because counting them inflates word totals and floods the candidate '
             'list with syntax fragments.'
    )
    parser.add_argument(
        '--ledger',
        help='Score a completed stratum ledger instead of measuring text. Takes a JSON '
             'file (or - for stdin) of {"raw_bytes": N, "strata": {"grammatica": '
             '{"compressed": N, "intensity": "Stock|Implied|Selected|Original"}, ...}} '
             'and computes SCR/ND/RI with the arithmetic shown. Use this rather than '
             'estimating the metrics: ND and RI are byte-weighted sums.'
    )

    parser.add_argument(
        '--ledger-document',
        help='Path to the source document, enabling the compression-floor check when '
             'scoring a ledger. Without it the floor is skipped and says so in the output.'
    )
    parser.add_argument(
        '--ledger-substrate',
        help='Path to substrate text used as a zlib dictionary (capped at 32 KiB) for a '
             'tighter, substrate-primed bound. Without it the floor uses unconditioned C(d).'
    )

    args = parser.parse_args()

    if args.ledger:
        if args.ledger == '-':
            ledger_raw = sys.stdin.read()
        else:
            with open(args.ledger, 'r', encoding='utf-8') as f:
                ledger_raw = f.read()
        try:
            ledger = json.loads(ledger_raw)
        except json.JSONDecodeError as exc:
            print(json.dumps({'ok': False, 'errors': [f'invalid JSON: {exc}']}))
            sys.exit(EXIT_USAGE)
        for flag, key in (('ledger_document', 'document'),
                          ('ledger_substrate', 'substrate_text')):
            path = getattr(args, flag)
            if not path:
                continue
            try:
                with open(path, 'r', encoding='utf-8') as fh:
                    ledger[key] = fh.read()
            except (OSError, UnicodeDecodeError) as exc:
                print(json.dumps({'ok': False,
                                  'errors': [f'--{flag.replace("_", "-")}: {exc}']}))
                sys.exit(EXIT_USAGE)
        result = score_ledger(ledger)
        print(json.dumps(result, indent=2) if args.pretty else json.dumps(result))
        # A malformed ledger is a usage error, not a finding. Exit 1 is reserved
        # for "ran clean, found something actionable" in the house contract, so
        # returning it here would claim the run succeeded.
        sys.exit(EXIT_OK if result.get('ok') else EXIT_USAGE)

    if args.text:
        text = args.text
    elif args.stdin:
        text = sys.stdin.read()
    elif args.file:
        try:
            with open(args.file, 'r', encoding='utf-8') as f:
                text = f.read()
        except UnicodeDecodeError as exc:
            # A single Windows-1252 byte (a smart quote pasted from Word) used to
            # abort with a traceback and no JSON at all, breaking the contract
            # that this tool always emits a parseable report.
            print(json.dumps({
                'ok': False,
                'errors': [
                    f'{args.file} is not valid UTF-8: {exc}. '
                    'Re-encode the file, or pipe it through a decoder and use --stdin.'
                ],
            }))
            sys.exit(EXIT_USAGE)
        except OSError as exc:
            print(json.dumps({'ok': False, 'errors': [f'cannot read {args.file}: {exc}']}))
            sys.exit(EXIT_USAGE)
    else:
        parser.print_help()
        sys.exit(EXIT_USAGE)

    report = generate_report(text, args.telos, args.substrate, keep_markup=args.keep_markup)

    if args.pretty:
        print(json.dumps(report, indent=2))
    else:
        print(json.dumps(report))


if __name__ == '__main__':
    main()
