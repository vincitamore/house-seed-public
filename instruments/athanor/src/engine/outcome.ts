/**
 * Agent Outcome Recorder
 *
 * Determines an agent's terminal status from the artifacts it left on disk,
 * rather than from how its subprocess exited.
 *
 * The forge dual-write discipline is "handle first (survives turn exhaustion),
 * then full output". A cleanly-finished run and a run whose subprocess was
 * killed *after* its write both leave the same artifacts on disk. Terminal
 * status is therefore a property of what landed, not of the exit path — a
 * synthesizer whose handle+output are present has done its job even if the
 * subprocess was later killed by the wall-clock ceiling.
 *
 * Shared by the first-dispatch path (LayerRunner) and the retry path
 * (ErrorRecovery), for both their success and their timeout/catch handlers, so
 * the landing-check is single-sourced across all four call sites.
 */

import { existsSync } from "fs";
import { resolve } from "path";
import type { AgentAssignment, PipelineState } from "./types";
import type { ManifestWriter } from "../provenance/manifest";
import { HandleValidator } from "../validation/handle";

export interface OutcomeOptions {
  /**
   * True when recording after the subprocess was killed (commonly the
   * wall-clock timeout SIGTERM). If artifacts landed before the kill the work
   * is salvaged as completed; the manifest detail notes the post-write kill.
   */
  salvage?: boolean;
  /**
   * Error string to record when NO artifacts landed — preserves the original
   * timeout/spawn error for diagnosis instead of a generic message.
   */
  errorDetail?: string;
  /** Pipeline goal, for handle validation (optional). */
  goal?: string;
}

/**
 * Record an agent's terminal outcome by inspecting which artifacts landed.
 * Sets `agent.status` and appends the matching manifest event.
 *
 * Returns true if the agent was recorded as completed (handle or output
 * present), false if it genuinely produced nothing.
 */
export function recordAgentOutcome(
  agent: AgentAssignment,
  state: PipelineState,
  manifest: ManifestWriter,
  cwd: string,
  opts: OutcomeOptions = {},
): boolean {
  const handleAbsolute = resolve(cwd, agent.handlePath);
  const outputAbsolute = resolve(cwd, agent.outputPath);
  const handleExists = existsSync(handleAbsolute);
  const outputExists = existsSync(outputAbsolute);
  const salvageNote = opts.salvage ? "salvaged after process kill; " : "";

  if (handleExists) {
    const validation = HandleValidator.validate(handleAbsolute, opts.goal);
    agent.status = "completed";
    state.verifiedHandles.set(agent.concern, agent.handlePath);
    const warn =
      validation.warnings.length > 0
        ? ` (warnings: ${validation.warnings.join(", ")})`
        : "";
    manifest.appendEvent({
      timestamp: ts(),
      source: agent.concern,
      event: "completed",
      detail: `${salvageNote}handle written${warn}`,
    });
    return true;
  }

  if (outputExists) {
    // Output landed but no compressed handle. Terminal layers (whose output is
    // the deliverable) are fully served; a downstream layer that needs the
    // handle degrades exactly as it does today for this pre-existing branch.
    agent.status = "completed";
    manifest.appendEvent({
      timestamp: ts(),
      source: agent.concern,
      event: "completed",
      detail: `${salvageNote}partial -- no handle, output exists`,
    });
    return true;
  }

  agent.status = "error";
  agent.error = opts.errorDetail ?? "No handle or output produced";
  manifest.appendEvent({
    timestamp: ts(),
    source: agent.concern,
    event: "error",
    detail: (opts.errorDetail ?? "no files produced").slice(0, 200),
  });
  return false;
}

function ts(): string {
  return new Date().toISOString().slice(0, 19);
}
