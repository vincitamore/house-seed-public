/**
 * Source Hash
 *
 * Computes deterministic content hashes of source files for
 * staleness detection in idempotent pipeline re-runs.
 *
 * Hash algorithm: SHA-256 truncated to 12 hex chars.
 * Multi-source: sort paths, hash each file's content, produce combined hash.
 */

import { readFileSync } from "fs";
import { resolve } from "path";

export class SourceHash {
  /**
   * Compute a combined hash of multiple source files.
   * Sorted by path for determinism. Returns 12-char hex string.
   */
  static compute(sourcePaths: string[], orgRoot?: string): string {
    const hasher = new Bun.CryptoHasher("sha256");
    const sorted = [...sourcePaths].sort();
    for (const path of sorted) {
      const abs = orgRoot ? resolve(orgRoot, path) : path;
      try {
        const content = readFileSync(abs, "utf-8");
        hasher.update(content);
      } catch {
        // Source may not exist yet (e.g., handle from a prior layer not yet written)
        // Hash the path itself as a stable placeholder
        hasher.update(`__missing__:${path}`);
      }
    }
    return hasher.digest("hex").slice(0, 12);
  }

  /**
   * Extract source-hash from handle frontmatter.
   * Returns null if not present.
   */
  static extractFromHandle(handlePath: string): string | null {
    const content = readFileSync(handlePath, "utf-8");
    const match = content.match(/^source-hash:\s*([a-f0-9]{12})/m);
    return match ? match[1] : null;
  }
}
