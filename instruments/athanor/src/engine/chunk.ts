/**
 * Chunk Materializer
 *
 * Partitions source files into token-budget chunks and writes
 * temporary chunk files that agents read as source material.
 *
 * Chunking happens at plan-build time (partitionSource computes ranges),
 * but chunk FILES are materialized just before agent execution.
 * This separation means the plan is inspectable before any I/O.
 *
 * Format-aware: detects JSON, YAML, and prose/markdown files and
 * finds structural boundaries appropriate to each format.
 *
 * Chunk files live in forge/.tmp/{pipeline}/ and are cleaned up
 * by TerminalCleanup after pipeline completion.
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "fs";
import { join, resolve, extname } from "path";
import type { AgentAssignment, PipelineParams, ChunkSpec } from "./types";

/** Character range with estimated token count */
export interface ChunkRange {
  start: number;
  end: number;
  tokens: number;
}

/** Detected content format */
type ContentFormat = "json" | "yaml" | "prose";

/**
 * Partition a source file into token-budget chunks with overlap.
 *
 * Strategy:
 * 1. Estimate total tokens (chars / 4)
 * 2. Detect format and find structural boundaries
 * 3. Greedily fill chunks to budget, splitting on boundaries
 * 4. Add overlap from the end of the previous chunk
 *
 * Format detection:
 * - .json files → split on top-level array elements or object keys
 * - .yaml/.yml files → split on top-level keys
 * - Everything else → paragraph boundaries (double newline)
 *
 * Falls back to line-boundary splitting if no structural breaks exist.
 */
export function partitionSource(
  sourcePath: string,
  budgetTokens: number,
  overlapTokens: number,
  orgRoot?: string
): ChunkRange[] {
  const abs = orgRoot ? resolve(orgRoot, sourcePath) : sourcePath;
  const content = readFileSync(abs, "utf-8");
  const totalChars = content.length;
  const budgetChars = budgetTokens * 4;
  const overlapChars = overlapTokens * 4;

  // If the file fits in one chunk, return it whole
  if (totalChars <= budgetChars) {
    return [{
      start: 0,
      end: totalChars,
      tokens: Math.ceil(totalChars / 4),
    }];
  }

  // Detect format and find structural boundaries
  const format = detectFormat(sourcePath, content);
  const boundaries = findBoundaries(content, format);

  return chunkByBoundaries(content, boundaries, budgetChars, overlapChars);
}

/**
 * Detect content format from extension and content inspection.
 */
function detectFormat(sourcePath: string, content: string): ContentFormat {
  const ext = extname(sourcePath).toLowerCase();

  if (ext === ".json") return "json";
  if (ext === ".yaml" || ext === ".yml") return "yaml";

  // Content-based fallback: check if it looks like JSON despite extension
  const trimmed = content.trimStart();
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
    try {
      // Quick validation — only parse if it starts like JSON
      JSON.parse(content);
      return "json";
    } catch {
      // Not valid JSON, treat as prose
    }
  }

  return "prose";
}

/**
 * Find structural boundaries appropriate to the content format.
 * Returns sorted array of character positions where splits are safe.
 */
function findBoundaries(content: string, format: ContentFormat): number[] {
  switch (format) {
    case "json":
      return findJsonBoundaries(content);
    case "yaml":
      return findYamlBoundaries(content);
    case "prose":
      return findProseBoundaries(content);
  }
}

/**
 * JSON boundary detection.
 *
 * Finds structural boundaries at the most useful depth:
 * - For arrays: element boundaries at depth 1
 * - For objects: top-level key boundaries, plus if those are too few,
 *   recurses into array values to find depth-2 element boundaries
 *
 * The goal is to find boundaries that produce chunks containing
 * semantically complete units (e.g., whole category objects, not
 * partial question arrays).
 *
 * Falls back to line boundaries if the structure is too flat.
 */
function findJsonBoundaries(content: string): number[] {
  const boundaries: number[] = [0];
  const trimmed = content.trimStart();

  if (trimmed.startsWith("[")) {
    findJsonArrayBoundaries(content, boundaries);
  } else if (trimmed.startsWith("{")) {
    findJsonObjectBoundaries(content, boundaries);
  }

  boundaries.push(content.length);
  const unique = [...new Set(boundaries)].sort((a, b) => a - b);

  // If top-level boundaries give reasonable chunk sizes, use them
  if (unique.length >= 3) {
    const avgSpan = content.length / (unique.length - 1);
    if (avgSpan < 64000) {
      return unique;
    }
  }

  // Top-level boundaries are too coarse — find structural boundaries at depth
  const deep: number[] = [...unique];
  findJsonDeepBoundaries(content, deep);
  const uniqueDeep = [...new Set(deep)].sort((a, b) => a - b);

  if (uniqueDeep.length > unique.length + 2) {
    return uniqueDeep;
  }

  // Last resort: line boundaries
  return findLineBoundaries(content);
}

/**
 * Walk a JSON array and record the start position of each top-level element.
 * Uses a simple depth counter — no full parse needed.
 */
function findJsonArrayBoundaries(content: string, boundaries: number[]): void {
  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];

    if (escape) {
      escape = false;
      continue;
    }

    if (ch === "\\" && inString) {
      escape = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (ch === "[" || ch === "{") {
      depth++;
    } else if (ch === "]" || ch === "}") {
      depth--;
    } else if (ch === "," && depth === 1) {
      // Top-level element separator — the boundary is after the comma
      // Find the start of the next non-whitespace (the next element)
      let next = i + 1;
      while (next < content.length && /\s/.test(content[next])) next++;
      boundaries.push(next);
    }
  }
}

/**
 * Walk a JSON object and record the start position of each top-level key.
 */
function findJsonObjectBoundaries(content: string, boundaries: number[]): void {
  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];

    if (escape) {
      escape = false;
      continue;
    }

    if (ch === "\\" && inString) {
      escape = true;
      continue;
    }

    if (ch === '"') {
      inString = !inString;
      continue;
    }

    if (inString) continue;

    if (ch === "{" || ch === "[") {
      depth++;
    } else if (ch === "}" || ch === "]") {
      depth--;
    } else if (ch === "," && depth === 1) {
      // Top-level key separator
      let next = i + 1;
      while (next < content.length && /\s/.test(content[next])) next++;
      boundaries.push(next);
    }
  }
}

/**
 * Find the best structural boundaries at any depth in a JSON document.
 *
 * Strategy: walk the entire JSON once, recording comma positions by depth.
 * Then pick the depth level whose boundary count best matches the file's
 * needs — enough boundaries for the chunker to split on, but not so many
 * that we're splitting inside individual records.
 *
 * Heuristic: choose the shallowest depth that gives at least
 * ceil(fileChars / 64000) boundaries (≈ one boundary per ~16K tokens).
 * This naturally finds category-level boundaries in nested JSON like
 * { "track": { "categories": [ {cat1}, {cat2}, ... ] } }.
 */
function findJsonDeepBoundaries(content: string, boundaries: number[]): void {
  // Single pass: collect comma positions grouped by depth
  const commasByDepth = new Map<number, number[]>();
  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];

    if (escape) { escape = false; continue; }
    if (ch === "\\" && inString) { escape = true; continue; }
    if (ch === '"') { inString = !inString; continue; }
    if (inString) continue;

    if (ch === "[" || ch === "{") {
      depth++;
    } else if (ch === "]" || ch === "}") {
      depth--;
    } else if (ch === ",") {
      let positions = commasByDepth.get(depth);
      if (!positions) {
        positions = [];
        commasByDepth.set(depth, positions);
      }
      // Record position after comma + whitespace (start of next element)
      let next = i + 1;
      while (next < content.length && /\s/.test(content[next])) next++;
      positions.push(next);
    }
  }

  // Pick the shallowest depth with enough boundaries.
  // "Enough" = at least ceil(fileSize / 64000), so chunks can be ≤ 16K tokens.
  const minBoundaries = Math.ceil(content.length / 64000);
  const depths = [...commasByDepth.keys()].sort((a, b) => a - b);

  for (const d of depths) {
    const positions = commasByDepth.get(d)!;
    if (positions.length >= minBoundaries) {
      boundaries.push(...positions);
      return;
    }
  }

  // If no single depth is sufficient, combine the two shallowest
  if (depths.length >= 2) {
    boundaries.push(...(commasByDepth.get(depths[0]) ?? []));
    boundaries.push(...(commasByDepth.get(depths[1]) ?? []));
  }
}

/**
 * YAML boundary detection.
 * Finds top-level keys (lines starting at column 0 with "key:" pattern).
 */
function findYamlBoundaries(content: string): number[] {
  const boundaries: number[] = [0];
  const pattern = /^[a-zA-Z_][a-zA-Z0-9_-]*:/gm;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(content)) !== null) {
    // Only count if it's truly at column 0 (not indented)
    if (match.index === 0 || content[match.index - 1] === "\n") {
      boundaries.push(match.index);
    }
  }

  boundaries.push(content.length);

  if (boundaries.length < 4) {
    return findLineBoundaries(content);
  }

  return [...new Set(boundaries)].sort((a, b) => a - b);
}

/**
 * Prose/markdown boundary detection.
 * Finds paragraph breaks (double newlines) and markdown headers.
 */
function findProseBoundaries(content: string): number[] {
  const boundaries: number[] = [0];

  // Paragraph breaks
  const paragraphPattern = /\n\n+/g;
  let match: RegExpExecArray | null;
  while ((match = paragraphPattern.exec(content)) !== null) {
    boundaries.push(match.index + match[0].length);
  }

  // Markdown headers (# at start of line) — strong boundaries
  const headerPattern = /^#{1,6}\s/gm;
  while ((match = headerPattern.exec(content)) !== null) {
    if (match.index === 0 || content[match.index - 1] === "\n") {
      boundaries.push(match.index);
    }
  }

  boundaries.push(content.length);
  return [...new Set(boundaries)].sort((a, b) => a - b);
}

/**
 * Fallback: line boundaries. Used when structural detection finds too few
 * boundaries (e.g., minified JSON, dense YAML).
 */
function findLineBoundaries(content: string): number[] {
  const boundaries: number[] = [0];
  let pos = 0;

  while (pos < content.length) {
    const nl = content.indexOf("\n", pos);
    if (nl === -1) break;
    boundaries.push(nl + 1);
    pos = nl + 1;
  }

  boundaries.push(content.length);
  return boundaries;
}

/**
 * Greedy chunking over a boundary set.
 * Shared by all formats — the only difference is which boundaries are provided.
 */
function chunkByBoundaries(
  content: string,
  boundaries: number[],
  budgetChars: number,
  overlapChars: number
): ChunkRange[] {
  const totalChars = content.length;
  const chunks: ChunkRange[] = [];
  let chunkStart = 0;

  while (chunkStart < totalChars) {
    const targetEnd = Math.min(chunkStart + budgetChars, totalChars);

    // Find the best boundary at or before targetEnd
    let bestBoundary = targetEnd;
    if (targetEnd < totalChars) {
      for (let i = boundaries.length - 1; i >= 0; i--) {
        if (boundaries[i] <= targetEnd && boundaries[i] > chunkStart) {
          bestBoundary = boundaries[i];
          break;
        }
      }

      // If no boundary found between chunkStart and targetEnd, hard split
      if (bestBoundary <= chunkStart) {
        bestBoundary = targetEnd;
      }
    }

    chunks.push({
      start: chunkStart,
      end: bestBoundary,
      tokens: Math.ceil((bestBoundary - chunkStart) / 4),
    });

    // Next chunk starts with overlap from the end of this chunk.
    // But if overlap would place us so close to the next boundary that
    // the resulting chunk is a runt (< 25% budget), skip overlap for
    // this transition — clean boundary breaks beat overlap continuity.
    const candidateStart = bestBoundary > overlapChars
      ? bestBoundary - overlapChars
      : bestBoundary;

    // Look ahead: find the next boundary after candidateStart + budget
    const nextTargetEnd = Math.min(candidateStart + budgetChars, totalChars);
    let nextBoundary = nextTargetEnd;
    if (nextTargetEnd < totalChars) {
      for (let j = boundaries.length - 1; j >= 0; j--) {
        if (boundaries[j] <= nextTargetEnd && boundaries[j] > candidateStart) {
          nextBoundary = boundaries[j];
          break;
        }
      }
    }

    // If the next chunk would be a runt, skip overlap
    const nextChunkSize = nextBoundary - candidateStart;
    const runtThreshold = budgetChars * 0.25;
    if (nextChunkSize < runtThreshold && bestBoundary < totalChars) {
      chunkStart = bestBoundary; // No overlap — clean break
    } else {
      chunkStart = candidateStart;
    }

    // Prevent infinite loop: if overlap causes no progress, force advance
    if (chunkStart <= chunks[chunks.length - 1].start) {
      chunkStart = bestBoundary;
    }
  }

  // Absorb runt final chunk: if the last chunk is less than 25% of budget,
  // extend the previous chunk to cover it
  if (chunks.length >= 2) {
    const last = chunks[chunks.length - 1];
    const runtThreshold = budgetChars * 0.25;
    if ((last.end - last.start) < runtThreshold) {
      const prev = chunks[chunks.length - 2];
      prev.end = last.end;
      prev.tokens = Math.ceil((prev.end - prev.start) / 4);
      chunks.pop();
    }
  }

  return chunks;
}

/**
 * Write a temporary chunk file from a source file range.
 * Returns the path to the materialized chunk file (relative to orgRoot).
 */
export function materializeChunk(
  agent: AgentAssignment,
  params: PipelineParams
): string {
  if (!agent.chunkSpec) {
    throw new Error(`materializeChunk called on agent without chunkSpec: ${agent.concern}`);
  }

  const orgRoot = params.orgRoot ?? process.cwd();
  const spec = agent.chunkSpec;
  const pipelineName = agent.handlePath.split("/")[2]; // forge/handles/{pipeline}/...

  // Read the source file and extract the range
  const sourceAbs = resolve(orgRoot, spec.sourceFile);
  const content = readFileSync(sourceAbs, "utf-8");
  const chunkContent = content.slice(spec.startChar, spec.endChar);

  // Write to forge/.tmp/{pipeline}/chunk-{index}.md
  const chunkDir = join(orgRoot, "forge", ".tmp", pipelineName);
  mkdirSync(chunkDir, { recursive: true });

  const chunkFilename = `chunk-${spec.index}-of-${spec.totalChunks}.md`;
  const chunkPath = join(chunkDir, chunkFilename);
  const chunkRelative = `forge/.tmp/${pipelineName}/${chunkFilename}`;

  // Detect format for metadata header
  const format = detectFormat(spec.sourceFile, content);

  // Write with metadata header so the agent knows its position
  const header = [
    `<!-- Chunk ${spec.index + 1} of ${spec.totalChunks} from ${spec.sourceFile} (${format}) -->`,
    `<!-- Characters ${spec.startChar}-${spec.endChar} (~${spec.estimatedTokens} tokens) -->`,
    "",
  ].join("\n");

  writeFileSync(chunkPath, header + chunkContent, "utf-8");

  return chunkRelative;
}

/**
 * Check if a chunk file already exists (for idempotency).
 */
export function chunkExists(
  agent: AgentAssignment,
  params: PipelineParams
): boolean {
  if (!agent.chunkSpec) return false;

  const orgRoot = params.orgRoot ?? process.cwd();
  const pipelineName = agent.handlePath.split("/")[2];
  const chunkFilename = `chunk-${agent.chunkSpec.index}-of-${agent.chunkSpec.totalChunks}.md`;
  const chunkPath = join(orgRoot, "forge", ".tmp", pipelineName, chunkFilename);

  return existsSync(chunkPath);
}
