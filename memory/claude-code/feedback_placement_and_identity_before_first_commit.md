# Where a thing lives, and whose name it carries — both decided before the first commit

One root: **placement and attribution are cheap to set once and expensive to correct later, and I default
to whatever is closest to hand instead of asking what the artifact IS.** Both were caught by operator
interrupt, at creation time.

## Placement — authored work goes in the tree

Personal artifacts (resumes, cover letters, application packets, one-off LaTeX/PDF builds) default to the
house tree's `projects/<name>/`, never a loose folder beside the tree. *Why:* I proposed a loose
`Documents/resume/` for a resume build; the operator: make this in our projects folder.

- **The test is iteration, not size.** Anything with a real chance of being referenced or revised again
  belongs inside the tree, where indexing, qmd search and continuity reach it.
- A loose folder outside the tree is for genuine throwaway ephemera only.
- The same logic governs *which* house: **keys and config belong to the house that consumes them**, not to
  whichever project happened to be open (*why:* an API key first landed in an unrelated project's `.env`
  and had to be rehomed; a sibling house had made the identical mistake).

## Identity — the right account for each domain's repos

When the operator keeps more than one git identity (e.g. a work account and a personal one), **set the
LOCAL repo identity before the first commit** in a repo of the non-default domain:

`git config user.name "<that domain's name>" && git config user.email "<that domain's e-mail>"`

*Why:* a commit started in a work-domain repo under the personal global identity; the operator interrupted
to correct.

- Do not fall back to the global default where it is the wrong domain; commits must attribute to the
  account that domain expects.
- **The remote's org/owner is the reliable tell** (a work org vs a personal namespace on the forge).
- If unsure which side a project sits on, ask *before* committing under either. The correction after the
  fact means rewriting history or living with wrong attribution.

## Private third parties: the details go in the private file, the log carries the decision

*Why:* the operator told me about a friend he wanted to recruit — background and a competing offer. I
logged the message into a tracked manifest, in the very line that declared those details "live only in
the private file, never in tracked outputs", and pushed. A subagent I had briefed with the offer repeated
it in its tracked output. A pre-commit scan caught both an hour later; the first is still in history.

- **Declaring a privacy rule does not apply it.** Applying it is a mechanical scan of the staged files
  before each commit (names, offers, personal details, any 8-word run from a private source), at every
  commit, not at wave close.
- **A log line about a private person records the decision** ("candidate added, details in the private
  file"), never the details that justified it. The private file is placed first; the log points at it.
- **Briefs inherit the leak.** Brief agents with the decision and the private file's existence, not its
  contents.

*Falsifies if:* the operator rules that a given person's details belong in the tracked record (then the
rule narrows to that person), or the tracked tree stops being readable by anyone but him.
