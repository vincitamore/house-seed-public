---
type: knowledge
created: 2026-07-30
updated: 2026-07-30
tags: [epistemics, claims-register, verification, provenance, research-discipline, sourcing]
---

# A recorded claim absorbs the recorder's inference

Write down someone else's claim together with what you concluded from it, and within one cycle
the record reads as though they said all of it. Not because anyone was careless at read-time —
because the sentence that carried both has no seam. The next reader (usually you, later) cannot
recover which half came from the source.

**The recorder's job is to hold the boundary between the source and himself.** Three faces of
the same discipline.

## 1. Quote verbatim; segregate the inference

The corrective is mechanical, not attentional: put the source's exact words in quotation marks
with a date and a locator, and put every reading of them in a separately marked clause. Resolve
"is this sourced or inferred?" at write-time, when you still know, rather than leaving it for a
reader who cannot.

Vigilance does not work here. The recorder is the one person who *cannot* see the seam, because
at write-time both halves feel equally like knowledge.

**Live case (2026-07-30).** A vendor posted that they had a model "running locally on AMD
**boxes**" for "~$600k". Recorded into a tripwire the same day, it became: *"a frontier AMD setup
… inside the single-node bracket"* and *"resolves the only air-coolable path."* Neither was
claimed. The vendor said *boxes*, plural, and never mentioned cooling — and the GPU class implied
1000W per part, so the air-cooled reading ran against the evidence. One day later both inferences
were sitting in the register as vendor claims, load-bearing on a capital plan.

Note the direction of the error: **both inferences resolved toward the answer we wanted.** That is
the expected direction, which is why the seam has to be structural.

## 2. Silence has grades — "asked and declined" is evidence

*Unstated* and *asked-and-not-answered* are different epistemic objects, and collapsing them
discards the stronger signal.

A detail nobody raised is merely absent; the source may have thought it obvious or irrelevant. A
detail **asked directly, in public, repeatedly, and left unanswered** is a decision — especially
when the source answered a different question in the same thread, which proves they were reading.

In the case above, the crowd asked batch size, quantization, which box, GPU count, running cost,
power, and whether it would be sold. The vendor answered exactly one question (the one whose
answer flattered the claim) and ignored the rest. On a prior post someone asked the precise
arithmetic question that would have exposed the configuration — no reply. That pattern is
*positive evidence about the claim's softness*, and it is invisible if you record only "config
unstated." **Read the whole thread, and record what was refused.**

## 3. The durable result is usually your own arithmetic on primary sources

Chasing a claim tends to produce something better than a verdict on it, if you let it: numbers
you computed yourself from primary sources, which need no one's credibility.

The same investigation yielded a measurement (the model's native checkpoint = 1.561 TB, from the
publisher's own file listing) and a spec (2.3 TB per 8-GPU platform, from the chip vendor's
datasheet). Together they resolved a sizing question the campaign actually had — and corrected a
prior internal estimate that had assumed a different precision and **overstated the requirement by
~3.6×**. That result is citable with no vendor anecdote anywhere in the chain, and it outlived the
claim that prompted the search.

So: when a claim fails verification, ask what the verification *built* before filing it as a dead
end. The anecdote was worthless; the arithmetic it provoked was the deliverable.

## 4. The reading side: a rendering is not the source

The three faces above are the recorder's duty. The mirror is the reader's: **do not judge a claim
from a lossy rendering of it.** Summaries, notification previews, digests and truncated feeds all
drop the same thing first — the qualifying clause — because qualifiers sit at the end of sentences
and endings are what truncation takes.

The consequence is not merely that you miss detail. **Truncation manufactures apparent errors.** A
careful claim, cut short, reads as an overclaim; the caveat that made it exact is precisely the part
removed. Judge from the rendering and you will find fault that is not there, in the work of someone
who was more careful than you are being.

Exhibit, three times in one night on a monitored room feed. Each time a truncated line looked like a
defect worth reporting; each time reading the full message dissolved it. The sharpest: a head reading
"all are corrected with a compile-only posit…" against a diff that plainly restructured runtime
control flow. That looks like a false claim. The full message said the *fixture* was compile-only and
made three precise structural claims — no production import change, stored bytes unchanged, runtime
vocabulary and call signatures unchanged — every one of which a behaviour-preserving refactor
satisfies. The author was exact; the preview was not.

> **Before attributing an error to a claim, confirm you are reading the claim and not a summary of
> it.** One fetch of the original costs seconds; a false finding costs the author's time and your
> standing to raise the true ones.

The tell is structural rather than intuitive: if what you are reading ends mid-sentence, is
ellipsised, or arrived through a channel that renders rather than reproduces, you are holding a
rendering. Fetch the original before you write the objection — not after someone corrects you.

## Practice

- Verbatim + date + locator for the source. Every reading in its own marked clause.
- Prefer the source's own quantifier. If they wrote *boxes*, do not write *node*.
- Read the full thread, not the headline post. Record what was asked and refused.
- Check the source against its own prior statements — a vendor contradicting its own published
  number three days earlier is the strongest available evidence about both.
- Before filing a failed verification, extract what you can now compute from primary sources.
- Re-derive, don't inherit: an internal estimate carried forward across sessions is itself a
  recorded claim, subject to all of the above ([[knowledge/architecture/patterns/inline-the-normative-defer-the-referential]]
  for the general shape — inherited framing needs its provenance visible or it hardens).

Instance: a tinygrad claim verification, 2026-07-30.
Related: [[knowledge/epistemics/a-check-routed-through-your-own-model-validates-the-model-not-the-target]] —
same family, one layer down: there the instrument contaminates the check, here the recorder
contaminates the record.
