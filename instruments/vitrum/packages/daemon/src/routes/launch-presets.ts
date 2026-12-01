// ─────────────────────────────────────────────────────────────────────────────
// GET /api/launch-presets — routes::list_launch_presets. A fixed 2-element array
// [mercury, claude] (Regime A). Item key order: id, name, icon, description, cwd,
// initial_input. `cwd` is an ABSOLUTE Windows path resolved against org_root with
// BACKSLASHES; `initial_input` ends in a CR (\r); icons are ☿ / ✵.
// Copied verbatim from routes.rs (strings, glyphs, CR terminators).
// ─────────────────────────────────────────────────────────────────────────────

import type { DaemonConfig } from '../contract.ts';
import { json } from './http.ts';

/** Join path segments and force Windows backslashes (org_root.join(...) →
 *  to_string_lossy() on Windows). Normalizes any mixed separators to `\`. */
function backslashPath(...parts: string[]): string {
  return parts.join('/').replace(/\//g, '\\');
}

export function launchPresets(config: DaemonConfig): Response {
  const orgRoot = config.orgRoot;
  const presets = [
    {
      id: 'mercury',
      name: 'Mercury',
      icon: '☿', // ☿
      description: 'Persistent agency daemon (bun start)',
      cwd: backslashPath(orgRoot, 'instruments', 'mercury'),
      initial_input: 'bun start\r',
    },
    {
      id: 'claude',
      name: 'claude',
      icon: '✵', // ✵
      description: 'Claude Code at org root',
      cwd: backslashPath(orgRoot),
      initial_input: 'claude --system-prompt "."\r',
    },
  ];
  return json(presets);
}
