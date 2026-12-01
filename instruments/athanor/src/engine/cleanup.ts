/**
 * Terminal-State Cleanup
 *
 * Removes temporary files after pipeline reaches terminal state.
 * Generalizes Mercury's "completed plan must be deleted" pattern:
 * terminal-state files must be cleaned up at point of completion.
 */

import { rmSync, existsSync, readdirSync } from "fs";
import { join } from "path";
import type { PipelineParams } from "./types";

export interface CleanupOptions {
  /** Remove chunk temp files (default: true) */
  cleanChunks: boolean;
  /** Remove full outputs when handles exist (default: false) */
  cleanOutputs: boolean;
}

export class TerminalCleanup {
  static run(
    pipelineName: string,
    params: PipelineParams,
    options: CleanupOptions
  ): string[] {
    const cleaned: string[] = [];
    const orgRoot = params.orgRoot ?? process.cwd();

    // Always: chunk temp files
    if (options.cleanChunks) {
      const chunkDir = join(orgRoot, "forge", ".tmp", pipelineName);
      if (existsSync(chunkDir)) {
        try {
          const files = readdirSync(chunkDir);
          rmSync(chunkDir, { recursive: true });
          cleaned.push(...files.map(f => `forge/.tmp/${pipelineName}/${f}`));
        } catch (err) {
          console.warn(`Cleanup warning: failed to remove ${chunkDir}: ${err}`);
        }
      }
    }

    // Opt-in: full outputs (when handles are sufficient)
    if (options.cleanOutputs) {
      const outputDir = join(orgRoot, "forge", "output", pipelineName);
      if (existsSync(outputDir)) {
        try {
          const files = readdirSync(outputDir);
          rmSync(outputDir, { recursive: true });
          cleaned.push(...files.map(f => `forge/output/${pipelineName}/${f}`));
        } catch (err) {
          console.warn(`Cleanup warning: failed to remove ${outputDir}: ${err}`);
        }
      }
    }

    return cleaned;
  }
}
