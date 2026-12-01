---
type: knowledge
created: 2026-09-17
updated: 2026-09-17
tags: [decision-model, typesafe, evaluation, question-design, labels, vinculum, retrieval]
---

# Bounded-decision questions: decompose the choice, retrieve in code, and measure the labels before blaming the model

Measured on the vinculum edge-typing task (1,207 gold pairs, 15 relation types with direction), five arms on the same items with a hosted decision model ( § edge typing). Three results that hold beyond this corpus

1. **Question shape is worth more than added evidence.** One 26-way Choice over `a_<type>_b` / `b_<type>_a` options scored 0.25. The same state split into two literal questions, "which type" (undirected) and "which document is the subject", scored 0.38. Every role-encoded option is an indirection the model reads literally; decomposition removes it for free. Design the option set so each option is one literal proposition about the state.

2. **Retrieval belongs in code, and cheap retrieval reaches the oracle.** Four sentences per document that mention the other document (wikilink stem, path, or two title words) took top-1 to 0.47. Handing the model the human judge's own verbatim exhibit quote gave 0.48. Nothing the judge quoted carried more than the sentences a regex finds. Before enlarging context or paying for a bigger model, check whether a few extracted spans already match the ceiling.

3. **Find the label noise floor before modeling further.** Masking options by hard rules the labeling protocol itself states (a `motivates` target must be a task; `resolved-by` needs an open inbox item) exposed that 3.5% of gold labels violate those rules, half of them under the protocol version that introduced the rules. The remaining confusions all sat on one soft boundary (`builds-on` / `addressed-by` / `generalizes`), and a frontier LLM reading the same pairs scored 0.24. When the plateau holds across evidence arms and a stronger reader does no better, the ceiling is annotator agreement, and the next lever is a second-judge sample on the boundary, not another prompt.

Corollaries: code-owned policy (masking impossible options from frontmatter) is cheap and adds a few points while keeping the model out of decisions code can make; and a typed judgment that plateaus at 0.5 is still shippable as a *suggestion with confidence* (here 23% of pairs at 74% above a 0.8 gate) beside a human, never as an auto-ingest.

Related: [[knowledge/architecture/local-llm/vendor-calibration-does-not-transfer-fit-platt-on-house-labels-and-check-the-curve-is-monotone]] (the calibration half of the same benchmark) · [[graph/README]] (the taxonomy) · `instruments/vinculum/JUDGE-PROMPT.md` (the protocol whose rules became the mask).
