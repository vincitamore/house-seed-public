/**
 * Handle Validator
 *
 * Validates forge handles against conventions:
 * - Word count (max 500, warning; <20, error)
 * - Required metadata sections (Agent, Timestamp, Full output)
 * - Output path reference present
 * - Title convention ("# Topic -- Handle")
 *
 * Returns warnings (non-blocking) and errors (blocking).
 * The pipeline engine logs warnings in manifest events and
 * treats errors as agent failures.
 */

import { readFileSync, existsSync } from "fs";

export interface HandleValidation {
  valid: boolean;
  warnings: string[];
  errors: string[];
  wordCount: number;
}

export class HandleValidator {
  static validate(handlePath: string, pipelineGoal?: string): HandleValidation {
    const result: HandleValidation = {
      valid: true,
      warnings: [],
      errors: [],
      wordCount: 0,
    };

    if (!existsSync(handlePath)) {
      result.valid = false;
      result.errors.push("Handle file does not exist");
      return result;
    }

    const content = readFileSync(handlePath, "utf-8");
    result.wordCount = content.split(/\s+/).filter(Boolean).length;

    // Word count: error if suspiciously short, warning if over limit
    if (result.wordCount < 20) {
      result.valid = false;
      result.errors.push(`Handle suspiciously short (${result.wordCount} words)`);
    } else if (result.wordCount > 500) {
      result.warnings.push(`Handle exceeds 500 words (${result.wordCount})`);
    }

    // Required metadata sections
    const requiredMetadata = [
      { pattern: /\*\*Agent:\*\*/i, name: "Agent" },
      { pattern: /\*\*Timestamp:\*\*/i, name: "Timestamp" },
      { pattern: /\*\*Full output:\*\*/i, name: "Full output" },
    ];

    for (const { pattern, name } of requiredMetadata) {
      if (!pattern.test(content)) {
        result.warnings.push(`Missing required metadata: ${name}`);
      }
    }

    // Output path reference check
    if (!/output\//.test(content)) {
      result.warnings.push("No output path reference found in handle");
    }

    // Title convention: "# Topic -- Handle"
    if (!/^#.*--\s*Handle/m.test(content)) {
      result.warnings.push("Title does not follow '# Topic -- Handle' convention");
    }

    // R8: Orientation echo — check goal fields
    // Agents naturally paraphrase the pipeline goal, so exact match
    // produces false positives. Use keyword overlap instead: extract
    // significant words (4+ chars) and warn only if overlap is very low.
    const goalMatch = content.match(/^goal:\s*(.+)/m);
    if (!goalMatch || !goalMatch[1].trim()) {
      result.warnings.push("Missing goal field in frontmatter");
    } else if (pipelineGoal) {
      const extractWords = (s: string) =>
        new Set(s.toLowerCase().match(/\b[a-z]{4,}\b/g) || []);
      const expected = extractWords(pipelineGoal);
      const actual = extractWords(goalMatch[1]);
      if (expected.size > 0) {
        let overlap = 0;
        for (const w of actual) if (expected.has(w)) overlap++;
        const ratio = overlap / expected.size;
        if (ratio < 0.25) {
          result.warnings.push(
            `Goal field may not match pipeline goal (${Math.round(ratio * 100)}% keyword overlap)`
          );
        }
      }
    }

    // Spot-check section detection (R5: informational)
    if (/## Spot-Check/.test(content)) {
      const divergent = (content.match(/DIVERGENT/g) || []).length;
      if (divergent > 0) {
        result.warnings.push(`Spot-check found ${divergent} divergent handle(s)`);
      }
    }

    return result;
  }
}
