---
type: knowledge
created: 2026-09-28
updated: 2026-10-07
tags: [game-design, llm, npc, mud, agent-native, adjudication, prompt-injection, canon, design-rule]
---

# In an LLM-inhabited world, code decides whether and the model decides at most what

In a persistent world where language models speak for characters and answer players' free-form attempts, the durable split is this: **code decides whether a scarce, contested or lethal outcome happens; a model decides at most what it looks like.** Prose is derived from committed events and never parsed back into state.

## Why, on outside evidence

- **Scale does not make a model a robust rule judge.** *Seduced by the Narrative* (Chen, Shen, Guo, Zhou; arXiv 2607.02802) tested 20 adjudicators on 5,376 adversarial samples: "neither model scale nor explicit reasoning mechanisms reliably confer adjudication robustness". Pseudo-logic was the strongest attack.
- **A voice that also judges gets farmed.** In Where Winds Meet (NetEase, 2025) the same model voiced NPCs and judged quest completion. Players collected rewards by typing fake completed actions in brackets and by repeating the NPC's request back as a question (PCGamesN).
- **A world without a ledger has no stakes.** Latitude moved from AI Dungeon to deterministic systems and persistence in Voyage (2026). Long-horizon benchmarks show frontier models losing narrative state (NarrativeWorldBench, arXiv 2606.17391).
- **Hobby LLM-MUDs broke at exactly this seam.** In mud-ai the model's description of a room created exits. In mythwobble a validator silently undid moves the narration had already described.

## The refinements that survived adversarial review

1. **Hard physics vs soft physics.** The test is one question: *can this change who holds something scarce or who wins a contest?* If yes, it is code. If no (omens, hauntings, moods, ritual effects without yield), a logged ruling with precedent may make it canon. Two conditions: the ruling commits before any prose describes it, and soft facts reach hard state only through capped, builder-written rules.
2. **Canon-blind adjudication.** An outcome must not depend on whether a player's claim is true in the ledger. Otherwise the gate is an oracle any player with alts can query. Truth reaches play only through what the character believes, evidence shown in the scene, or an in-world act of checking.
3. **Judge ≠ persona.** The model that voices a character never decides the character's own contested outcome. It speaks within an outcome decided elsewhere.
4. **No world handle in NPC prompts.** An NPC's prompt is compiled only from its own record and perceptions, so it can be wrong and cannot be omniscient.

## The same rule holds for bookkeeping (S1 table dogfood, 2026-10-07)

A model GM given ledger tools and told to use them does not keep the books. On the Psephos S1 table
, 20 turns recorded no fact and 60 no precedent. The clock never moved, money held as
free text drifted ("a few coppers" became "two copper coins") and was spent on the player's behalf, and nothing stopped
a death being narrated at any health. Each was fixed by taking the duty out of the GM's discretion:

- **Record by a code-run pass.** After every turn a separate call writes what became durable, shown what is already
  recorded. It states a ruling for each roll, and recall is put up front in the next turn's message.
- **Default the clock.** A turn the GM sets no time for still takes ten minutes.
- **Count what is scarce.** Coppers are a number, and an overdraft is refused.
- **Reserve life states to code.** "Down" (at 0 health) and "dead" (harm while down) cannot be set by hand.

Once the code owned these, the GM played inside them: a drowning ran roll by roll through harm, and a man at 1 health was
narrated as failing, not dead. The pattern: a duty the model may skip is a duty it will skip, so code performs or
enforces it, and the model only fills in the wording.

## What is not settled by this

Whether an NPC's *position* (stance, which move it chooses) should be held in code or by a capable model in its own prose memory is still a measured question. The defect code-held position patches (sycophancy, weak villains) varies by model family. Source and experiment design: §2, §5 (S2).
