#!/usr/bin/env bun
/**
 * vitrum — the glass. Its bare invocation launches the OpenTUI dashboard (the
 * viewing surface). The org-write verbs live in `regula` (@vitrum/regula names the
 * org-write discipline; vitrum names the surface you view it through).
 *
 *   vitrum              → open the dashboard
 *   vitrum dash         → same (compat alias)
 *   vitrum --help | -h  → the note below
 *   vitrum <anything>   → the note on stderr, exit 64
 */
import { launchDash, resolveTuiEntry } from './dash-launch';

const NOTE =
  'vitrum opens the dashboard (the glass). Org verbs (status, task, knowledge, inbox, ' +
  'reminder, lint, search, links, graph, athanor, mercury, …) live in `regula`.';

const argv = process.argv.slice(2);

if (argv.length === 0) {
  await launchDash([]); // never returns
}

if (argv[0] === 'dash') {
  await launchDash(argv.slice(1)); // compat alias — passes through any trailing args
}

if (argv[0] === '--help' || argv[0] === '-h') {
  process.stdout.write(NOTE + '\n');
  process.exit(0);
}

// Hidden: print the TUI entry the bare invocation WOULD spawn (no launch) — lets a
// smoke assert the spawn target resolves without taking over the terminal.
if (argv[0] === '--print-entry') {
  process.stdout.write((await resolveTuiEntry()) + '\n');
  process.exit(0);
}

// Anything else: the note on stderr, USAGE exit.
process.stderr.write(NOTE + '\n');
process.exit(64);
