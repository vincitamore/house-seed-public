import { test, expect } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";
import { ManifestWriter } from "./manifest";
import type { PipelinePlan } from "../engine/types";

function makePlan(goal: string): PipelinePlan {
  return {
    name: "test-manifest-quoting",
    recipe: "dream-digest",
    goal,
    sources: ["a.md"],
    agents: [
      {
        concern: "x",
        layer: 0,
        role: "gatherer",
        handlePath: "h.md",
        outputPath: "o.md",
        sources: ["a.md"],
      },
    ],
    depth: 2,
    width: 2,
    totalAgents: 1,
    triggeredBy: "mercury-dream",
  } as unknown as PipelinePlan;
}

// Regression guard for inbox/investigations/mercury-manifest-yaml-writer-emits-unquoted-colon-values.md
// The manifest writer used to emit `goal: <value>` unquoted; goals routinely contain
// colons ("Dream cycle: discover ..."), producing technically-invalid YAML that only
// regula's lenient reader absorbed. Goals must now be emitted as quoted scalars.

test("goal with a colon is emitted as a quoted YAML scalar (not raw)", () => {
  const dir = mkdtempSync(join(tmpdir(), "athanor-manifest-"));
  try {
    const goal = "Dream cycle: discover patterns across recent captures";
    const w = new ManifestWriter(makePlan(goal), dir);
    w.create();
    const content = readFileSync(w.manifestPath, "utf-8");
    expect(content).toContain(`goal: ${JSON.stringify(goal)}`);
    // The raw unquoted form must NOT appear (that was the defect).
    expect(content).not.toContain("\ngoal: Dream cycle: discover");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("goal with an embedded double-quote is escaped correctly", () => {
  const dir = mkdtempSync(join(tmpdir(), "athanor-manifest-"));
  try {
    const goal = 'Audit the "sovereign" surface: exhaustively';
    const w = new ManifestWriter(makePlan(goal), dir);
    w.create();
    const content = readFileSync(w.manifestPath, "utf-8");
    expect(content).toContain(`goal: ${JSON.stringify(goal)}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
