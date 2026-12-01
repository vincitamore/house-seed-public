#!/usr/bin/env bun
// One-time catalog seeder. Each lens: what it looks for + the questions that fire it.
// Re-running overwrites — the catalog is hand-curated after seeding; delete this
// script's authority over any file you've hand-edited by removing it from the map.
import { mkdirSync, writeFileSync } from "fs";
import { join, dirname, resolve } from "path";

const LENSES: Record<string, { looks: string; asks: string[] }> = {
  "error-paths": {
    looks: "Every failure branch. The happy path is one path; the code's real surface is the union of its failure paths.",
    asks: [
      "For each call that can fail: what actually happens when it does — propagated, swallowed, retried, half-applied?",
      "Which catch blocks discard the error object or replace it with a vaguer one?",
      "Is there a failure mode the code treats as impossible that the environment can produce (disk full, EACCES, killed mid-write)?",
    ],
  },
  "resource-lifetime": {
    looks: "Acquisition/release symmetry: handles, sockets, locks, watchers, temp files, child processes.",
    asks: [
      "For each acquire, where is the release — and does it still run on the error path?",
      "What happens if acquisition succeeds twice (double-open) or release runs twice (double-close)?",
      "Which resources outlive the scope that reasons about them?",
    ],
  },
  "concurrency-interleaving": {
    looks: "Shared state under interleaved execution: races, atomicity assumptions, check-then-act gaps.",
    asks: [
      "Which reads assume nothing wrote between the check and the use?",
      "What breaks if two instances of this handler run at once?",
      "Which awaits open a window where the world the function captured has changed?",
    ],
  },
  "boundary-values": {
    looks: "Edges of every range: empty, one, max, off-by-one, degenerate shapes.",
    asks: [
      "What does this do on empty input, a single element, and the largest input the caller can legally send?",
      "Are loop bounds and slice indices right at both ends?",
      "Which comparisons should be >= but are >, or the reverse?",
    ],
  },
  "trust-boundaries": {
    looks: "Where unvalidated data crosses into trusted operations: parsers, interpolations, paths, spawns.",
    asks: [
      "Trace each external input to its first use in a query, path, command, or eval — what sanitizes it en route?",
      "Which internal function trusts its arguments because 'only we call it' — and is that still true?",
      "What can a hostile filename, header, or config value make this do?",
    ],
  },
  "temporal-ordering": {
    looks: "Order-of-events assumptions: init-before-use, TOCTOU, startup/shutdown races, event sequencing.",
    asks: [
      "What assumes X is initialized/connected/loaded before Y runs — and what enforces that?",
      "What breaks if this event arrives twice, or the pair arrives reversed?",
      "Is there a window between 'checked' and 'used' where the fact can rot?",
    ],
  },
  "state-completeness": {
    looks: "State machines, explicit or accidental: unhandled states, illegal transitions, orphan flags.",
    asks: [
      "Enumerate the states this object can actually be in — which combinations does the code never handle?",
      "Which transitions are possible in the wild but unrepresented in the handler (a switch with no default carrying meaning)?",
      "Which boolean pairs encode four states where only three are legal — and where is the fourth rejected?",
    ],
  },
  "symmetry": {
    looks: "Paired operations that must mirror: encode/decode, open/close, serialize/parse, add/remove, subscribe/unsubscribe.",
    asks: [
      "For each pair, does one side handle a case the other side doesn't?",
      "Round-trip: does decode(encode(x)) == x for edge inputs (unicode, empty, nesting)?",
      "Was one side of a pair updated recently while its mirror wasn't?",
    ],
  },
  "reversibility": {
    looks: "What cannot be undone: destructive writes, migrations, sends, deletes — and the missing rollback around them.",
    asks: [
      "Which operations are irreversible, and what stands between the user/agent and firing them accidentally?",
      "If this multi-step operation dies at step 3 of 5, what state is left and who cleans it?",
      "What here should be idempotent-or-transactional and is neither?",
    ],
  },
  "negative-space": {
    looks: "What the code conspicuously does NOT do. Treat the feature/handler matrix as a periodic grid: empty cells are predictions, not blanks.",
    asks: [
      "Lay out the operations × cases grid — which cells are empty, and is each emptiness a decision or an omission?",
      "What does every sibling module have that this one lacks (logging, validation, timeout, test)?",
      "Which error conditions are handled everywhere except here?",
    ],
  },
  "observability": {
    looks: "Whether failure is visible: silent catches, missing instrumentation, logs that lie or omit the discriminating datum.",
    asks: [
      "When this fails in production, what evidence exists that it failed — and does it name the input that caused it?",
      "Which catch blocks make a failure indistinguishable from success from the outside?",
      "Is anything logged at a level nobody reads for a condition somebody must act on?",
    ],
  },
  "dependency-direction": {
    looks: "Coupling that flows the wrong way: low layers importing high, siblings reaching into each other's internals, cycles.",
    asks: [
      "Which imports would make a dependency diagram cyclic or upward-pointing?",
      "What does this module know about its callers that it shouldn't?",
      "Which 'shared' constant/type actually belongs to one side of the boundary?",
    ],
  },
  "naming-truth": {
    looks: "Names that lie: getX that mutates, isX returning non-boolean, ensureX that doesn't, save that only stages.",
    asks: [
      "Does each function do exactly what its name claims — no more (hidden side effects), no less (silent partial work)?",
      "Which variables' names describe what they USED to hold?",
      "Where would a reader acting on the name alone write a bug?",
    ],
  },
  "duplication-drift": {
    looks: "Near-copies that have diverged or will: forked logic, parallel switch statements, copy-pasted validation.",
    asks: [
      "Which blocks are 90% identical — and is the 10% difference intentional or drift?",
      "When this rule changes, how many places must change with it, and what finds them?",
      "Which copy is the one that already rotted?",
    ],
  },
  "cardinality": {
    looks: "0/1/N assumptions: code written for exactly-one that will meet none or many.",
    asks: [
      "What breaks when the list is empty, when the 'unique' key matches twice, when the singleton is constructed again?",
      "Which .find() results are used without a null arm?",
      "What assumes one caller, one instance, one thread, one file — and what enforces that?",
    ],
  },
  "units-and-encodings": {
    looks: "Quantity and representation mismatches: ms vs s, bytes vs chars, UTC vs local, paths vs URLs, normalized vs raw.",
    asks: [
      "For each number crossing a boundary, do both sides agree on its unit?",
      "Where do string lengths stand in for byte lengths (or vice versa) around multi-byte content?",
      "Which timestamps mix zones, and which comparisons would flip near midnight or DST?",
    ],
  },
  "default-values": {
    looks: "What defaults commit you to: unsafe fallbacks, empty-object defaults masking missing config, ?? chains hiding absence.",
    asks: [
      "For each default, is silently-proceeding-with-it actually safer than failing loudly?",
      "Which defaults exist so the code runs in dev but are wrong in production?",
      "What distinguishes 'explicitly set to the default value' from 'never set' — and does anything downstream need to?",
    ],
  },
  "api-contract-drift": {
    looks: "Divergence between the declared contract and behavior: types wider/narrower than reality, comments describing v1, docs promising the unimplemented.",
    asks: [
      "Do the type signatures admit values the body doesn't handle (or forbid values it does)?",
      "Which comments/docstrings would mislead a caller today?",
      "What does the README/help text promise that the code no longer does?",
    ],
  },
  "resource-pressure": {
    looks: "Behavior under slow, full, and large: missing timeouts, unbounded buffers/queues/caches, quadratic growth.",
    asks: [
      "Which awaited operations have no timeout, and what hangs when they stall?",
      "What grows without bound if the consumer is slower than the producer?",
      "What is O(n²)-or-worse here, and what n does production actually see?",
    ],
  },
  "permission-least": {
    looks: "Capability held wider or longer than needed: broad tokens, world-readable files, admin paths reachable from user flows.",
    asks: [
      "Does each operation run with the least capability that suffices?",
      "Which secrets/handles live longer than their one use?",
      "What can a caller reach through this surface that its purpose doesn't require?",
    ],
  },
  "idempotency-retry": {
    looks: "What double-fires: retries around non-idempotent operations, at-least-once delivery meeting exactly-once assumptions.",
    asks: [
      "If this runs twice with the same input (retry, replay, double-click), what duplicates or corrupts?",
      "Which side effects sit before the point-of-no-return check instead of after?",
      "Is there a dedupe key where the world can deliver duplicates — and is it actually unique?",
    ],
  },
  "configuration-reality": {
    looks: "Config read but not applied, applied but not read, or dead: flags nothing checks, env vars shadowed by hardcodes.",
    asks: [
      "For each config key, find the code that changes behavior when it changes — does it exist?",
      "Which hardcoded values duplicate (and silently override) a config knob?",
      "What requires a restart to take effect that the operator will assume is live?",
    ],
  },
  "cyclicity": {
    looks: "Loops and cycles: recursion without a proven-decreasing measure, graph walks without visited-sets, event loops that re-trigger themselves.",
    asks: [
      "For each recursion/while, what strictly decreases — and can external input make it not?",
      "What happens on cyclic input (self-referencing data, symlink loops, A-imports-B-imports-A)?",
      "Can this handler's effect emit the event it handles?",
    ],
  },
  "mutation-visibility": {
    looks: "Hidden side effects: functions mutating their inputs, shared references escaping, caches going stale on mutation.",
    asks: [
      "Which functions mutate arguments the caller still holds?",
      "Where does a returned reference alias internal state the module will mutate later?",
      "Which caches/memos assume the underlying data never changes — and who changes it?",
    ],
  },
};

const dir = resolve(dirname(Bun.main), "..", "lenses");
mkdirSync(dir, { recursive: true });
for (const [name, { looks, asks }] of Object.entries(LENSES)) {
  const body = `# Lens: ${name}\n\n${looks}\n\n## Questions that fire it\n\n${asks.map(q => `- ${q}`).join("\n")}\n`;
  writeFileSync(join(dir, `${name}.md`), body);
}
console.log(`seeded ${Object.keys(LENSES).length} lenses into ${dir}`);
