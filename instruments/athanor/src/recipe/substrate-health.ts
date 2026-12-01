/**
 * Substrate Health Recipe (renamed from "project-health" 2026-05-11)
 *
 * Portfolio-level diagnostic across all projects' SUBSTRATE — task graph,
 * current-state authoring drift, reminder cadence. Gatherers read tasks/,
 * current-state.md, and reminders/. The synthesizer produces an energy map
 * distinguishing real structural stalls from paused-by-priority items.
 *
 * The rename clarifies that this recipe audits substrate state, not project
 * CONTENT (throughput / deliverables shipped / roadmap progress). A separate
 * future "content-audit" recipe will examine the work itself.
 *
 * Surfaced by dream-digest cycles 2026-04-23 + 2026-04-25; operator ratified
 * the rename 2026-04-27; shipped 2026-05-11.
 *
 * 2026-04-22 meta-architecture review changes:
 *   - P5: replaced "COMPLETION DRIFT" frame (rejected by operator) with
 *         two structurally-distinct sections: "Ship-ready but unshipped"
 *         (concrete gate closed, ship step missing) + "Paused-by-priority"
 *         (no stuck point, just not this cycle's focus; observe only).
 *   - P16: pipeline self-critique section made explicit in synthesizer.
 *   - Tone: rebalanced recommendations from "top 3 actions" prescriptive
 *         to "structural signals that would most change the operator's
 *         current plan if surfaced clearly."
 *
 * Topology:
 *   Project CLAUDEs ──── Gatherer A (project inventory) ──┐
 *   Active tasks ─────── Gatherer B (task state)         ──┼── Synthesizer (health report)
 *   Recent git activity ─ Gatherer C (momentum signals)  ──┘
 *
 * Skip-layer: PERMISSIVE — each gatherer covers unique material.
 *
 * Sources: project CLAUDE.md paths, tasks/ directory, reminders/, current-state.
 */

import type { RecipeDefinition } from "./types";

export const substrateHealth: RecipeDefinition = {
  name: "substrate-health",
  description:
    "Substrate diagnostic: gatherers scan tasks/, current-state.md, and reminders/; synthesizer produces energy map distinguishing ship-ready-but-unshipped items from paused-by-priority items. Audits task-graph hygiene and authoring drift, NOT project content/throughput.",
  skipLayerPolicy: "permissive",
  defaultModel: "opus",
  promptOverrides: {
    gatherer:
      `Scan the source material to build a PROJECT INVENTORY. For each project or task you find, extract:\n` +
      `- NAME and one-line description\n` +
      `- STATUS: active / blocked / stalled / complete / incubating / paused\n` +
      `- LAST ACTIVITY: most recent timestamp or change indicator\n` +
      `- DEPENDENCIES: what does it block? what blocks it?\n` +
      `- TECH STACK: key technologies (for coupling detection)\n` +
      `- STRUCTURAL SITUATION: is there a concrete gate (physical access, external review, deadline, ratification)? If no concrete gate and item simply hasn't been the focus, note that structurally — not as a motivation claim.\n\n` +
      `Do not summarize content — extract structure. Think like a portfolio manager reading status rows, not a reader writing book reports.`,
    synthesizer:
      `You have received project inventories from multiple gatherers. Produce a PORTFOLIO HEALTH REPORT.\n\n` +
      `Structure:\n\n` +
      `## 1. Energy map\n` +
      `Where is work actually happening vs where should it be? Classify active items into: momentum (accelerating), cruising (steady), stalling (decelerating despite active status), dormant (no recent activity for 30+ days). For stalling and dormant items, cite the signal that justifies the classification.\n\n` +
      `## 2. Shared blockers\n` +
      `Dependencies that multiple projects are waiting on. These are the highest-leverage items to unblock because one resolution clears several projects.\n\n` +
      `## 3. Hidden coupling\n` +
      `Projects that affect each other through shared technology, shared patterns, or shared infrastructure — even if no explicit dependency exists. A regression in a shared layer hits all of them.\n\n` +
      `## 4. Ship-ready but unshipped\n` +
      `Items whose concrete gates have closed (tests pass, artifact built, decision made, fix implemented) but where the final ship/commit/deploy step hasn't been taken. These are genuinely actionable — the work is done, only the closing gesture remains. Name each specifically with the closed-gate evidence.\n\n` +
      `## 5. Paused-by-priority\n` +
      `Items with no concrete stuck point — they simply haven't been this cycle's focus. Personal-lark projects and evolving work utilities legitimately sit at 90% indefinitely while further development may always be required; that is not a stall, it is the steady state. Observe only; do not recommend action. If an item genuinely belongs in status: paused, note that the task file should be moved — but otherwise, the right action is no action.\n\n` +
      `## 6. Resource conflicts\n` +
      `Where is the same person/skill/attention-block needed by competing priorities?\n\n` +
      `## 7. Structural signals for the operator\n` +
      `Name the structural signals that would most change the operator's current plan if surfaced clearly. There may be none in a calm period; if so, say so. Do not produce a fixed number of recommendations. Each signal should be specific (not "improve project hygiene"), should cite evidence, and should name what would change if the operator acted on it.\n\n` +
      `## 8. Pipeline self-critique\n` +
      `What did this pipeline fail to see? Are there sources that should have been included but weren't? Are there projects tracked outside the house tree whose status this report couldn't assess? Is the Ship-ready vs Paused-by-priority split working, or are items falling between the sections? This section is always required.\n\n` +
      `Be blunt. This is a diagnostic, not a progress report. If something is stuck, say so and say why structurally. If the portfolio is calm, say that — do not manufacture urgency.`,
  },
  layers: [
    {
      index: 0,
      agents: [
        {
          role: "gatherer",
          concern: "{source}",
          inputs: ["sources"],
          maxTurns: 10,
          extraTools: ["Glob", "Grep"],
        },
      ],
    },
    {
      index: 1,
      agents: [
        {
          role: "synthesizer",
          concern: "health-report",
          inputs: ["layer:0"],
          maxTurns: 12,
        },
      ],
    },
  ],
};
