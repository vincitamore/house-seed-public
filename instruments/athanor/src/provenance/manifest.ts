/**
 * Manifest Writer
 *
 * Creates and maintains forge pipeline manifests per the provenance spec.
 * Manifests have:
 * - YAML frontmatter (status, timestamps, topology)
 * - Immutable Plan block (YAML, written once)
 * - Append-only Execution Log
 * - Outcome section (written at finalization)
 *
 * See forge/recipes/provenance.md for the specification.
 */

import { writeFileSync, readFileSync, appendFileSync, mkdirSync, existsSync } from "fs";
import { dirname } from "path";
import type { PipelinePlan, PipelineState, PipelineEvent } from "../engine/types";

export class ManifestWriter {
  private path: string;

  constructor(
    private plan: PipelinePlan,
    sessionsDir: string = "forge/sessions"
  ) {
    this.path = `${sessionsDir}/${plan.name}.manifest.md`;
  }

  get manifestPath(): string {
    return this.path;
  }

  /**
   * Create the manifest file with frontmatter, sources, plan, and empty log.
   * If `resume` is true and the manifest already exists, appends a resume marker
   * instead of overwriting. Returns true if this is a resume.
   */
  create(options?: { resume?: boolean }): boolean {
    // Ensure directory exists
    const dir = dirname(this.path);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }

    // Resume: append marker instead of overwriting if manifest exists
    if (options?.resume && existsSync(this.path)) {
      // Reset frontmatter status back to running
      let content = readFileSync(this.path, "utf-8");
      content = content.replace(/^status: \w+/m, "status: running");
      // Remove any prior Outcome section (will be rewritten on finalize)
      content = content.replace(/\n## Outcome\n[\s\S]*$/, "\n");
      writeFileSync(this.path, content, "utf-8");

      this.appendEvent({
        timestamp: timestamp(),
        source: "pipeline",
        event: "resumed",
        detail: "idempotent re-run — skipping agents with valid handles",
      });
      return true;
    }

    const ts = timestamp();

    const frontmatter = [
      "---",
      "type: forge",
      `created: '${ts.slice(0, 10)}'`,
      `pipeline: ${this.plan.name}`,
      `recipe: ${this.plan.recipe}`,
      `goal: ${JSON.stringify(this.plan.goal)}`,
      `triggered-by: ${this.plan.triggeredBy ?? 'operator'}`,
      ...(this.plan.triggeredBy === 'mercury-dream' ? [`review-status: pending`] : []),
      `started: '${ts}'`,
      `completed: null`,
      `status: planning`,
      `depth: ${this.plan.depth}`,
      `width: ${this.plan.width}`,
      `total-agents: ${this.plan.totalAgents}`,
      `tags: [forge, ${this.plan.recipe}]`,
      "---",
    ].join("\n");

    const sourcesBlock = this.plan.sources.map((s) => `- ${s}`).join("\n");

    const planYaml = this.plan.agents
      .map((a) =>
        [
          `  - concern: ${a.concern}`,
          `    layer: ${a.layer}`,
          `    type: forge-${a.role}`,
          `    handle: ${a.handlePath}`,
          `    output: ${a.outputPath}`,
          `    sources:`,
          ...a.sources.map((s) => `      - ${s}`),
        ].join("\n")
      )
      .join("\n");

    const content = [
      frontmatter,
      `# Pipeline: ${this.plan.name}`,
      "",
      "## Sources",
      sourcesBlock,
      "",
      "## Plan",
      "",
      "```yaml",
      "agents:",
      planYaml,
      "```",
      "",
      "## Execution Log",
      "<!-- Append-only. Never edit or delete prior entries. -->",
      "",
    ].join("\n");

    writeFileSync(this.path, content, "utf-8");
    return false;
  }

  /** Append a single event to the execution log */
  appendEvent(event: PipelineEvent): void {
    const ts = event.timestamp || timestamp();
    const detail = event.detail ? ` | ${event.detail}` : "";
    const line = `- ${ts} | ${event.source} | ${event.event}${detail}\n`;
    appendFileSync(this.path, line, "utf-8");
  }

  /** Finalize the manifest: update frontmatter, write outcome section */
  finalize(state: PipelineState): void {
    const ts = timestamp();
    let content = readFileSync(this.path, "utf-8");

    // Update frontmatter (handle both fresh and resumed manifests)
    content = content.replace(/completed: .*/, `completed: '${ts}'`);
    content = content.replace(/^status: \w+/m, `status: ${state.status}`);

    // Compute stats
    const succeeded = state.plan.agents.filter(
      (a) => a.status === "completed"
    ).length;
    const failed = state.plan.agents.filter(
      (a) => a.status === "error"
    ).length;
    const skipped = state.plan.agents.filter(
      (a) => a.status === "skipped"
    ).length;

    // Write outcome section
    const parts = [`Pipeline ${state.status}. ${succeeded}/${state.plan.totalAgents} agents completed.`];
    if (failed > 0) parts.push(`${failed} failed.`);
    if (skipped > 0) parts.push(`${skipped} skipped.`);
    parts.push(`Goal: ${state.plan.goal}`);

    content += `\n## Outcome\n${parts.join(" ")}\n`;

    writeFileSync(this.path, content, "utf-8");
  }
}

function timestamp(): string {
  return new Date().toISOString().slice(0, 19);
}
