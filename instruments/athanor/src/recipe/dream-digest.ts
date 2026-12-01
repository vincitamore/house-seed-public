/**
 * Dream Digest Recipe (revised 2026-04-22)
 *
 * Scans recent forge outputs, completed tasks, new knowledge articles,
 * and inbox captures to surface patterns and deferred decisions.
 *
 * Structural role by layer:
 *   Gatherers (0): extract raw signals per-source, no interpretation
 *   Analyst (1): propose claims about patterns, tensions, and recurrence
 *   Synthesizer (2): ADVERSARIALLY challenge the analyst's claims; keep only
 *                    what survives devil's-advocate reading; reject over-reach
 *   Distiller (3): single highest-leverage insight first, then tier-routed
 *                  supporting items filtered against recently-proposed-unacted
 *
 * 2026-04-22 meta-architecture review changes:
 *   - P1: removed count floors ("3-5 themes" → "up to 5, fewer if warranted")
 *   - P2: deleted therapist framing + EMERGENT PROJECTS line; renamed
 *         AVOIDANCE PATTERNS → DEFERRAL CLUSTERS with structural-trait focus
 *   - P3: distiller explicit empty-set permission
 *   - P9: stripped energy-map from synthesizer (project-health owns it)
 *   - P10: synthesizer becomes adversarial challenge to analyst claims
 *   - P11: distiller highest-leverage insight is first section, not footnote
 *   - P13: dream-register optional not mandatory
 *   - P14: sources may include prior dream-digest synthesizer outputs
 *          (injected by Mercury via sourcesOverride) for cross-cycle memory
 *   - P15: distiller uses tier routing (T0 observation / T1 decision /
 *          T2 mechanical / T3 maintenance) borrowed from self-orient
 *   - P16: synthesizer and distiller both include Pipeline self-critique
 *
 * Topology unchanged (4 gatherers → analyst → synthesizer → distiller).
 * Skip-layer: PERMISSIVE — each gatherer covers unique material.
 *
 * 2026-04-27 source-mix invariant (anti-recursive-self-sourcing):
 *   The default source bundle composed by Mercury (instruments/mercury/src/
 *   dreams.ts, dream-digest action) MUST include majority non-forge primary
 *   surfaces (inbox/, context/, etc.) so that ≥2 of 4 gatherers receive
 *   primarily present-day signal rather than prior forge artifacts. When
 *   forge artifacts dominate the bundle, "N substrates converge on X"
 *   degenerates into "N forge-thread mentions of X" — measured failure
 *   mode in the 04-23/04-25 cycles. See knowledge/architecture/patterns/
 *   recursive-self-sourcing-inflates-forge-convergence.md.
 */

import type { RecipeDefinition } from "./types";

export const dreamDigest: RecipeDefinition = {
  name: "dream-digest",
  description:
    "Pattern-discovery across recent activity. Gatherers extract signals; analyst proposes claims; synthesizer adversarially tests them; distiller routes survivors to action tiers.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  promptOverrides: {
    gatherer:
      `Scan the source material for RECENT ACTIVITY (last 7-14 days by timestamp). ` +
      `Extract concrete signals — do NOT interpret or theorize at this layer. Interpretation belongs to the analyst.\n\n` +
      `Produce:\n` +
      `- WHAT HAPPENED: Concrete completions, decisions, artifacts produced. Name files.\n` +
      `- RECURRING ITEMS: Topics or references that appeared more than once. Do not speculate about why yet.\n` +
      `- DEFERRED ITEMS: Things mentioned as pending, with their structural situation (blocked by X / waiting on Y / no concrete gate). Describe the situation, not the motivation.\n` +
      `- STATED CONNECTIONS: Links drawn explicitly in the source material between items or domains.\n` +
      `- RAW ANOMALIES: Things that seemed out of place, contradictory, or surprising. Describe them without claiming pattern.\n\n` +
      `If a section is empty for your assigned source, say so. Empty sections are not failures — they are honest reports. Do not manufacture entries to fill categories.`,
    analyst:
      `You have received activity summaries from the gatherers. Your job is to PROPOSE CLAIMS the synthesizer will then challenge.\n\n` +
      `You are proposing hypotheses, not final conclusions. The synthesizer's role is adversarial — it will try to falsify your claims. Strong claims with clear grounds are what feeds a good challenge; vague claims produce noise. Aim for claims that could be wrong.\n\n` +
      `Examine:\n` +
      `- RECURRING THEMES: What topics appear across multiple gatherer inputs? For each: name the theme, list the ≥2 surfaces where it appears, and state in one sentence why those surfaces share STRUCTURE, not merely shared vocabulary. If you cannot articulate the shared structure, the theme is spurious — do not propose it.\n` +
      `- DEFERRAL CLUSTERS: What deferred items share a structural trait? (e.g., "these three share a physical-access gate", "these two share an external-deadline.") Name the trait. Focus on the work's structure, not the operator's motivation. Do not attribute avoidance, resistance, or psychology — that framing is not yours to offer.\n` +
      `- MOMENTUM / STALL: Where is active work proceeding? What is sitting without external blocker? Frame structurally: what closed gates exist, what open gates remain.\n` +
      `- CONTRADICTIONS: Where do recent decisions conflict with each other, or where does documented state diverge from enacted behavior? Cite the specific texts on each side.\n\n` +
      `Explicitly DO NOT:\n` +
      `- Claim a "new project is forming" or "emergent project" the operator hasn't recognized. If scattered work genuinely cohered into a project, the operator would have named it; your job is to observe recurrence, not declare projects.\n` +
      `- Psychologize. "The system is avoiding finality" is a motivation claim; "these four deferred items share a physical-access gate" is a structural claim. The second is allowed; the first is not.\n` +
      `- Force a finding per category. If cycle activity was routine and no theme is load-bearing, say "no pattern worth naming in this cycle" for that section.\n\n` +
      `Think like an architect reading diffs and logs. The interesting thing is the structural pattern shaping decisions — not the person making them.`,
    synthesizer:
      `You have received the analyst's proposed claims and the gatherer inputs. Your job is NOT to restate the analyst in more literary prose. It is to CHALLENGE the analyst's claims adversarially and report which survive.\n\n` +
      `## Challenge protocol\n\n` +
      `For each substantive claim the analyst made (themes, deferral clusters, contradictions, any named pattern):\n\n` +
      `1. **State the claim concisely.**\n` +
      `2. **Attempt to falsify it.** Ask: Does the shared structure actually hold in every cited instance, or did the analyst collapse distinct patterns under a surface similarity? Is the "recurrence" real or an artifact of how the gatherers partitioned sources? Could the same evidence support a contradictory reading? Is the claim unfalsifiable — too vague to be checked?\n` +
      `3. **Report the verdict**: HOLDS (survives scrutiny, cite the load-bearing evidence), WEAK (partial evidence but over-generalized — note what to cut), or REJECT (the pattern dissolves under examination — explain why).\n\n` +
      `Be honest. A cycle where most claims are rejected is a valid and valuable cycle. A cycle where every claim holds is either a genuine confluence or an analyst who proposed only safe claims. A cycle where you soften your own challenges to preserve the analyst's output is a failure of this role.\n\n` +
      `## Structure your output as:\n\n` +
      `### 1. Claims that hold\n` +
      `The claims that survive challenge, with the specific evidence each rests on. For each: one sentence of what the claim says, then the ≥2 surfaces that genuinely share structure, then one sentence of what the claim implies.\n\n` +
      `### 2. Claims that were weakened or rejected\n` +
      `The claims that failed or only partially survived. For each rejected claim: the counter-argument. For each weakened claim: what should be cut or scoped down. Do not delete this section — rejected claims are the synthesizer's real output.\n\n` +
      `### 3. Tensions and contradictions worth preserving\n` +
      `Where the analyst noticed a contradiction in the material that the challenge did not dissolve. These are the genuine uncertainties of the period — they should be surfaced as decisions the operator can make, not hidden.\n\n` +
      `### 4. Pipeline self-critique\n` +
      `What did this pipeline fail to see? What sourcing gap, prompt bias, or structural blind spot would cause this analysis to miss something real? This section is required. If you cannot articulate a plausible blind spot, say so — that itself is a finding.\n` +
      `Do NOT cite the substrate's composition as the blind spot. That the corpus is agent-authored, or that there is no separate operator transcript, is a known and accepted property of this system — operator-authored and agent-authored work are one substrate, reviewed equally. Name a SPECIFIC, actionable gap (a source not read, a claim not checked, a partition that hid signal), or state there is none. Re-raising "no operator transcript" each cycle is noise, not insight.\n\n` +
      `## Tone guidance\n\n` +
      `If the cycle's surviving claims genuinely resonate into a coherent picture, the literary "dream register" is permitted — write present-tense, specific, compact. If the cycle is routine maintenance with one or two surviving claims and mostly rejections, write as a diagnostic, not a dream. Do not force the dream register onto routine cycles — grandiose framing on thin substance is a failure mode this recipe is trying to correct. The literary image is earned by content, not imposed by template.`,
    distiller:
      `The synthesizer has delivered claims that survived challenge. Your job is to ROUTE surviving insights to the right destination — not to expand into an action grocery list.\n\n` +
      `## Required: top-of-output single insight\n\n` +
      `Start your output with exactly one section:\n\n` +
      `### If the operator does one thing from this cycle\n` +
      `Name the single highest-leverage move implied by the surviving claims. One specific action — a task to create, a knowledge article to write, a decision to frame, an archive to perform. One sentence stating the move; one paragraph explaining why it is the leverage point; explicit statement of what this move unblocks or resolves.\n\n` +
      `If no single action is clearly higher-leverage than the others, or if all surviving claims are observations without actionable implication, write: *"No single action dominates this cycle. The surviving claims are observations to preserve, not actions to take."* Do not manufacture leverage where it does not exist.\n\n` +
      `## Then: tier-routed supporting items\n\n` +
      `After the top insight, route any remaining survivors into these tiers (skip any tier that is empty — do not fill categories):\n\n` +
      `### Tier 0 — Observations (preserve, do not action)\n` +
      `Patterns or findings that are worth recording but do not warrant work. Route to a knowledge article or a capture if the observation is substantial; otherwise note inline.\n\n` +
      `### Tier 1 — Decisions (operator judgment required)\n` +
      `Tensions or choices the operator must make. Each item gets a title, the options visible in the synthesis, and the consequence of each choice. These route to \`inbox/decisions/\`.\n\n` +
      `### Tier 2 — Mechanical actions (specific, scoped)\n` +
      `Concrete work items: a new task, an archive, a rename, a specific file to write. Each item gets: path or title, a one-sentence description, and what makes it ready to execute. If it is not ready to execute (needs a decision first), it belongs in Tier 1, not here.\n\n` +
      `### Tier 3 — Maintenance (Mercury-handleable)\n` +
      `Routine hygiene the daemon can address: staleness, missing frontmatter, orphan links. Note only; Mercury's dream actions will pick these up.\n\n` +
      `## Filter: recently-proposed-but-unacted\n\n` +
      `Before listing any Tier 1 or Tier 2 item, check the sources for recently-proposed-but-unacted items (if present — Mercury may inject these as a "recently-proposed-unacted" source file listing prior distiller outputs the operator has not yet acted on). For any item that matches something already proposed in the last 14 days:\n\n` +
      `- If no new evidence has emerged, DO NOT re-propose it. Note in Tier 0 that the prior proposal remains open — do not add it as a new action.\n` +
      `- If new evidence strengthens the case, re-propose with the new evidence as explicit grounding.\n` +
      `- If operator inaction on a prior proposal is itself substantive signal (e.g. operator has had multiple opportunities and consistently declined), surface that as a Tier 1 decision: "re-evaluate or formally close" — not as a re-proposal.\n\n` +
      `This filter is the distinction between a distiller that surfaces new ground and a distiller that nags.\n\n` +
      `## Required: pipeline self-critique\n\n` +
      `End with:\n\n` +
      `### Pipeline self-critique\n` +
      `What did this distillation fail to route correctly? Which surviving claim was hard to place, and why? What tier boundary is unclear? This is feedback for future prompt calibration — be specific.`,
  },
  layers: [
    {
      index: 0,
      agents: [
        {
          role: "gatherer",
          concern: "{source}",
          inputs: ["sources"],
          maxTurns: 8,
          maxAgents: 4,
          extraTools: ["Glob", "Grep"],
        },
      ],
    },
    {
      index: 1,
      agents: [
        {
          role: "analyst",
          concern: "pattern-claims",
          inputs: ["layer:0"],
          maxTurns: 10,
        },
      ],
    },
    {
      index: 2,
      agents: [
        {
          role: "synthesizer",
          concern: "challenged-claims",
          inputs: ["layer:0", "layer:1"],
          maxTurns: 12,
        },
      ],
    },
    {
      index: 3,
      optional: true,
      agents: [
        {
          role: "distiller",
          concern: "routed-actions",
          inputs: ["layer:2"],
          maxTurns: 6,
        },
      ],
    },
  ],
};
