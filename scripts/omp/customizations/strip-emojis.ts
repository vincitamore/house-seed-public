#!/usr/bin/env bun
/**
 * strip-emojis.ts
 *
 * Idempotent in-place patch of the installed `@oh-my-pi/pi-coding-agent`
 * package to replace user-facing emoji with clean typographic Unicode/ASCII
 * equivalents and suppress the zero-spend `(sub)` badge in the status line.
 *
 * CRITICAL: the `omp` binary loads the BUNDLED runtime at `dist/cli.js`
 * (`package.json` bin -> dist/cli.js). This script patches `dist/cli.js`
 * (required) and optional `pi-tui/src` mirrors when present.
 *
 * Exit codes:
 *   0 — success (including already fully stripped)
 *   1 — package root missing
 *   2 — required runtime bundle (dist/cli.js) missing
 *   3 — one or more required patterns unmatched (content drift)
 */
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const GLOBAL_NODE_MODULES = join(
  homedir(),
  ".bun",
  "install",
  "global",
  "node_modules",
  "@oh-my-pi",
);

const PKG = join(GLOBAL_NODE_MODULES, "pi-coding-agent");
const TUI_PKG = join(GLOBAL_NODE_MODULES, "pi-tui");
const DIST_CLI = join(PKG, "dist", "cli.js");

interface Replacement {
  before: string;
  after: string;
}

interface FilePatch {
  absPath: string;
  label: string;
  required?: boolean;
  replacements: Replacement[];
}

// ---------------------------------------------------------------------------
// dist/cli.js — stock UNICODE_SYMBOLS + statusline tweaks, as JS \u escapes.
// ---------------------------------------------------------------------------
const DIST_THEME: Replacement[] = [
  { before: `"status.pending":"\\u23F3"`, after: `"status.pending":".."` },
  { before: `"sep.powerlineLeft":"\\u25B6"`, after: `"sep.powerlineLeft":""` },
  { before: `"sep.powerlineRight":"\\u25C0"`, after: `"sep.powerlineRight":""` },
  { before: `"sep.powerlineThinLeft":">"`, after: `"sep.powerlineThinLeft":"\\u2502"` },
  { before: `"sep.powerlineThinRight":"<"`, after: `"sep.powerlineThinRight":"\\u2502"` },
  { before: `"icon.plan":"\\uD83D\\uDDFA"`, after: `"icon.plan":"\\u25C7"` },
  { before: `"icon.prewalk":"\\uD83C\\uDFC3"`, after: `"icon.prewalk":"\\xBB"` },
  { before: `"icon.goal":"\\uD83C\\uDFAF"`, after: `"icon.goal":"\\u25CE"` },
  { before: `"icon.folder":"\\uD83D\\uDCC1"`, after: `"icon.folder":""` },
  { before: `"icon.worktree":"\\uD83C\\uDF33"`, after: `"icon.worktree":"\\u2387"` },
  { before: `"icon.branch":"\\u2442"`, after: `"icon.branch":"\\u2387"` },
  { before: `"icon.search":"\\uD83D\\uDD0D"`, after: `"icon.search":"\\u2315"` },
  { before: `"icon.scratchFolder":"\\uD83D\\uDDD1"`, after: `"icon.scratchFolder":"\\u25CC"` },
  { before: `"icon.file":"\\uD83D\\uDCC4"`, after: `"icon.file":"\\u25A4"` },
  { before: `"icon.pin":"\\uD83D\\uDCCC"`, after: `"icon.pin":"\\u2316"` },
  { before: `"icon.tokens":"\\uD83E\\uDE99"`, after: `"icon.tokens":"\\u25C8"` },
  { before: `"icon.cost":"\\uD83D\\uDCB2"`, after: `"icon.cost":"$"` },
  { before: `"icon.subscription":"(sub)"`, after: `"icon.subscription":""` },
  { before: `"icon.advisor":"\\uD83D\\uDC41"`, after: `"icon.advisor":"\\u25C9"` },
  { before: `"icon.advisorClosed":"\\uD83D\\uDE48"`, after: `"icon.advisorClosed":"\\u25CB"` },
  { before: `"icon.ghost":"\\uD83D\\uDC7B"`, after: `"icon.ghost":"\\u25C8"` },
  { before: `"icon.agents":"\\uD83D\\uDC65"`, after: `"icon.agents":"\\u21F6"` },
  { before: `"icon.cache":"\\uD83D\\uDCBE"`, after: `"icon.cache":"\\u25C8"` },
  { before: `"icon.throughput":"\\u26A1"`, after: `"icon.throughput":"\\xBB"` },
  { before: `"icon.intelligence":"\\uD83E\\uDDE0"`, after: `"icon.intelligence":"\\u25C8"` },
  { before: `"icon.host":"\\uD83D\\uDDA5"`, after: `"icon.host":"\\u2302"` },
  { before: `"icon.session":"\\uD83C\\uDD94"`, after: `"icon.session":"\\xA7"` },
  { before: `"icon.package":"\\uD83D\\uDCE6"`, after: `"icon.package":"\\u25A3"` },
  { before: `"icon.fast":"\\u26A1"`, after: `"icon.fast":"\\xBB"` },
  { before: `"icon.extensionTool":"\\uD83D\\uDEE0"`, after: `"icon.extensionTool":"\\u2699"` },
  { before: `"icon.extensionMcp":"\\uD83D\\uDD0C"`, after: `"icon.extensionMcp":"\\u21C4"` },
  { before: `"icon.extensionHook":"\\uD83E\\uDE9D"`, after: `"icon.extensionHook":"\\u21AA"` },
  { before: `"icon.extensionContextFile":"\\uD83D\\uDCCE"`, after: `"icon.extensionContextFile":"\\u25A4"` },
  { before: `"icon.extensionInstruction":"\\uD83D\\uDCD8"`, after: `"icon.extensionInstruction":"\\u25A4"` },
  { before: `"cmd.extension":"\\uD83E\\uDDE9"`, after: `"cmd.extension":"\\u25A3"` },
  { before: `"cmd.settings":"\\uD83C\\uDF9B"`, after: `"cmd.settings":"\\u2699"` },
  { before: `"cmd.shield":"\\uD83D\\uDEE1"`, after: `"cmd.shield":"\\u25C8"` },
  { before: `"cmd.compass":"\\uD83E\\uDDED"`, after: `"cmd.compass":"\\u25CE"` },
  { before: `"cmd.inbox":"\\uD83D\\uDCE5"`, after: `"cmd.inbox":"\\u25A4"` },
  { before: `"cmd.computer":"\\uD83D\\uDDA5"`, after: `"cmd.computer":"\\u2302"` },
  { before: `"cmd.eye":"\\uD83D\\uDC41"`, after: `"cmd.eye":"\\u25C9"` },
  { before: `"cmd.stats":"\\uD83D\\uDCCA"`, after: `"cmd.stats":"\\u2261"` },
  { before: `"cmd.news":"\\uD83D\\uDCF0"`, after: `"cmd.news":"\\u25A4"` },
  { before: `"cmd.export":"\\uD83D\\uDCE4"`, after: `"cmd.export":"\\u2197"` },
  { before: `"cmd.clipboard":"\\uD83D\\uDCCB"`, after: `"cmd.clipboard":"\\u25A4"` },
  { before: `"cmd.broadcast":"\\uD83D\\uDCE1"`, after: `"cmd.broadcast":"\\u25C9"` },
  { before: `"cmd.globe":"\\uD83C\\uDF10"`, after: `"cmd.globe":"\\u25CE"` },
  { before: `"cmd.eraser":"\\uD83E\\uDDF9"`, after: `"cmd.eraser":"\\u25CC"` },
  { before: `"cmd.trash":"\\uD83D\\uDDD1"`, after: `"cmd.trash":"\\u25CC"` },
  { before: `"cmd.compress":"\\uD83D\\uDDDC"`, after: `"cmd.compress":"\\u25C8"` },
  { before: `"cmd.vibrate":"\\uD83D\\uDCF3"`, after: `"cmd.vibrate":"\\u2248"` },
  { before: `"cmd.history":"\\uD83D\\uDD58"`, after: `"cmd.history":"\\u25F7"` },
  { before: `"cmd.question":"\\u2753"`, after: `"cmd.question":"?"` },
  { before: `"cmd.rocket":"\\uD83D\\uDE80"`, after: `"cmd.rocket":"\\xBB"` },
  { before: `"cmd.stethoscope":"\\uD83E\\uDE7A"`, after: `"cmd.stethoscope":"\\u271A"` },
  { before: `"cmd.redo":"\\uD83D\\uDD01"`, after: `"cmd.redo":"\\u21BB"` },
  { before: `"cmd.bug":"\\uD83D\\uDC1B"`, after: `"cmd.bug":"!"` },
  { before: `"cmd.memory":"\\uD83E\\uDDE0"`, after: `"cmd.memory":"\\u25C8"` },
  { before: `"cmd.folderMove":"\\uD83D\\uDCC2"`, after: `"cmd.folderMove":"\\u279C"` },
  { before: `"cmd.folderPlus":"\\uD83D\\uDCC1"`, after: `"cmd.folderPlus":"+"` },
  { before: `"cmd.folderMinus":"\\uD83D\\uDCC1"`, after: `"cmd.folderMinus":"-"` },
  { before: `"cmd.hammer":"\\uD83D\\uDD28"`, after: `"cmd.hammer":"\\u2699"` },
  { before: `"cmd.cart":"\\uD83D\\uDED2"`, after: `"cmd.cart":"\\u25A3"` },
  { before: `"icon.mic":"\\uD83C\\uDFA4"`, after: `"icon.mic":"\\u25C9"` },
  { before: `"icon.camera":"\\uD83D\\uDCF7"`, after: `"icon.camera":"\\u2316"` },
  { before: `"lang.typescript":"\\uD83D\\uDFE6"`, after: `"lang.typescript":"ts"` },
  { before: `"lang.javascript":"\\uD83D\\uDFE8"`, after: `"lang.javascript":"js"` },
  { before: `"lang.python":"\\uD83D\\uDC0D"`, after: `"lang.python":"py"` },
  { before: `"lang.rust":"\\uD83E\\uDD80"`, after: `"lang.rust":"rs"` },
  { before: `"lang.go":"\\uD83D\\uDC39"`, after: `"lang.go":"go"` },
  { before: `"lang.java":"\\u2615"`, after: `"lang.java":"java"` },
  { before: `"lang.cpp":"\\u2795"`, after: `"lang.cpp":"cpp"` },
  { before: `"lang.ruby":"\\uD83D\\uDC8E"`, after: `"lang.ruby":"rb"` },
  { before: `"lang.php":"\\uD83D\\uDC18"`, after: `"lang.php":"php"` },
  { before: `"lang.swift":"\\uD83D\\uDD4A"`, after: `"lang.swift":"swift"` },
  { before: `"lang.kotlin":"\\uD83C\\uDD7A"`, after: `"lang.kotlin":"kt"` },
  { before: `"lang.shell":"\\uD83D\\uDCBB"`, after: `"lang.shell":"sh"` },
  { before: `"lang.html":"\\uD83C\\uDF10"`, after: `"lang.html":"html"` },
  { before: `"lang.css":"\\uD83C\\uDFA8"`, after: `"lang.css":"css"` },
  { before: `"lang.json":"\\uD83E\\uDDFE"`, after: `"lang.json":"json"` },
  { before: `"lang.yaml":"\\uD83D\\uDCCB"`, after: `"lang.yaml":"yaml"` },
  { before: `"lang.markdown":"\\uD83D\\uDCDD"`, after: `"lang.markdown":"md"` },
  { before: `"lang.sql":"\\uD83D\\uDDC4"`, after: `"lang.sql":"sql"` },
  { before: `"lang.docker":"\\uD83D\\uDC33"`, after: `"lang.docker":"docker"` },
  { before: `"lang.lua":"\\uD83C\\uDF19"`, after: `"lang.lua":"lua"` },
  { before: `"lang.text":"\\uD83D\\uDDD2"`, after: `"lang.text":"txt"` },
  { before: `"lang.env":"\\uD83D\\uDD27"`, after: `"lang.env":"env"` },
  { before: `"lang.toml":"\\uD83E\\uDDFE"`, after: `"lang.toml":"toml"` },
  { before: `"lang.log":"\\uD83D\\uDCDC"`, after: `"lang.log":"log"` },
  { before: `"lang.csv":"\\uD83D\\uDCD1"`, after: `"lang.csv":"csv"` },
  { before: `"lang.tsv":"\\uD83D\\uDCD1"`, after: `"lang.tsv":"tsv"` },
  { before: `"lang.image":"\\uD83D\\uDDBC"`, after: `"lang.image":"img"` },
  { before: `"lang.pdf":"\\uD83D\\uDCD5"`, after: `"lang.pdf":"pdf"` },
  { before: `"lang.archive":"\\uD83D\\uDDDC"`, after: `"lang.archive":"zip"` },
  { before: `"chip.image":"\\uD83D\\uDDBC"`, after: `"chip.image":"\\u25A3"` },
  { before: `"chip.video":"\\uD83C\\uDF9E"`, after: `"chip.video":"\\u25B6"` },
  { before: `"chip.paste":"\\uD83D\\uDCC4"`, after: `"chip.paste":"\\u25A4"` },
  { before: `"tab.appearance":"\\uD83C\\uDFA8"`, after: `"tab.appearance":"[A]"` },
  { before: `"tab.model":"\\uD83E\\uDD16"`, after: `"tab.model":"[M]"` },
  { before: `"tab.context":"\\uD83D\\uDCCB"`, after: `"tab.context":"[X]"` },
  { before: `"tab.files":"\\uD83D\\uDCC1"`, after: `"tab.files":"[F]"` },
  { before: `"tab.shell":"\\uD83D\\uDCBB"`, after: `"tab.shell":"[S]"` },
  { before: `"tab.tools":"\\uD83D\\uDD27"`, after: `"tab.tools":"[T]"` },
  { before: `"tab.memory":"\\uD83E\\uDDE0"`, after: `"tab.memory":"[Y]"` },
  { before: `"tab.tasks":"\\uD83D\\uDCE6"`, after: `"tab.tasks":"[K]"` },
  { before: `"tab.providers":"\\uD83C\\uDF10"`, after: `"tab.providers":"[P]"` },
  { before: `"tool.lsp":"\\uD83D\\uDCA1"`, after: `"tool.lsp":"lsp"` },
  { before: `"tool.exa":"\\uD83D\\uDD2D"`, after: `"tool.exa":"exa"` },
  { before: `"tool.browser":"\\uD83C\\uDF10"`, after: `"tool.browser":"web"` },
  { before: `"tool.debug":"\\uD83D\\uDC1E"`, after: `"tool.debug":"dbg"` },
  { before: `"tool.mcp":"\\uD83D\\uDD0C"`, after: `"tool.mcp":"mcp"` },
  { before: `"tool.launch":"\\uD83D\\uDE80"`, after: `"tool.launch":"srv"` },
  { before: `"tool.memory":"\\uD83E\\uDDE0"`, after: `"tool.memory":"mem"` },
  { before: `"tool.delete":"\\uD83D\\uDDD1"`, after: `"tool.delete":"del"` },
];

const DIST_STATUSLINE: Replacement[] = [
  {
    before: `else if(e.usingSubscription)o.push(t.getSymbolPreset()==="nerd"&&t.icon.subscription?t.icon.subscription:"(sub)"),s=a;`,
    after: `else if(e.usingSubscription&&t.icon.subscription)o.push(t.icon.subscription),s=a;`,
  },
  {
    before: 'if(r.getSymbolPreset()==="nerd"){let s=r.icon.subscription;return s?`${s} ${o}`:`S${o}`}return`S${o}`',
    after: 'if(r.getSymbolPreset()==="nerd"){let s=r.icon.subscription;return s?`${s} ${o}`:`$${o}`}return`$${o}`',
  },
];

const DIST_WELCOME: Replacement[] = [
  {
    before: `Please use nerdfont \\uD83D\\uDE2D.`,
    after: `Please use nerdfont.`,
  },
];

const FILES: FilePatch[] = [
  {
    absPath: DIST_CLI,
    label: "dist/cli.js",
    required: true,
    replacements: [...DIST_THEME, ...DIST_STATUSLINE, ...DIST_WELCOME],
  },
  {
    absPath: join(TUI_PKG, "src", "status-line", "metrics.ts"),
    label: "pi-tui/src/status-line/metrics.ts",
    required: false,
    replacements: [
      {
        before: `\t} else if (options.usingSubscription) {\n\t\tparts.push(\n\t\t\tuiTheme.getSymbolPreset() === "nerd" && uiTheme.icon.subscription ? uiTheme.icon.subscription : "(sub)",\n\t\t);\n\t\tshownUnit = primaryUnit;\n\t}`,
        after: `\t} else if (options.usingSubscription && uiTheme.icon.subscription) {\n\t\tparts.push(uiTheme.icon.subscription);\n\t\tshownUnit = primaryUnit;\n\t}`,
      },
      {
        before: 'return icon ? `${icon} ${formatted}` : `S${formatted}`;\n\t}\n\treturn `S${formatted}`;',
        after: 'return icon ? `${icon} ${formatted}` : `$${formatted}`;\n\t}\n\treturn `$${formatted}`;',
      },
    ],
  },
  {
    absPath: join(TUI_PKG, "src", "prompt", "welcome.ts"),
    label: "pi-tui/src/prompt/welcome.ts",
    required: false,
    replacements: [
      {
        before: `return "Please use nerdfont 😭.";`,
        after: `return "Please use nerdfont.";`,
      },
    ],
  },
];

interface Outcome {
  label: string;
  applied: number;
  alreadyApplied: number;
  missing: string[];
  required: boolean;
}

function applyOne(
  absPath: string,
  label: string,
  reps: Replacement[],
  required: boolean,
): Outcome {
  const content = readFileSync(absPath, "utf-8");
  let next = content;
  const outcome: Outcome = {
    label,
    applied: 0,
    alreadyApplied: 0,
    missing: [],
    required,
  };
  for (const r of reps) {
    if (next.includes(r.before)) {
      next = next.split(r.before).join(r.after);
      outcome.applied++;
    } else if (next.includes(r.after)) {
      outcome.alreadyApplied++;
    } else {
      outcome.missing.push(r.before.slice(0, 70));
    }
  }
  if (next !== content) {
    writeFileSync(absPath, next, "utf-8");
  }
  return outcome;
}

function main(): void {
  try {
    statSync(PKG);
  } catch {
    console.error(`pi-coding-agent package not found at ${PKG}`);
    process.exit(1);
  }

  let totalApplied = 0;
  let totalAlready = 0;
  let requiredMissingPatterns = 0;
  let hardMissingFile = false;

  for (const fp of FILES) {
    const required = fp.required !== false;
    if (!existsSync(fp.absPath)) {
      if (required) {
        console.error(`MISSING FILE: ${fp.absPath}`);
        hardMissingFile = true;
      } else {
        console.log(`${fp.label}: skipped (not present)`);
      }
      continue;
    }
    const o = applyOne(fp.absPath, fp.label, fp.replacements, required);
    totalApplied += o.applied;
    totalAlready += o.alreadyApplied;
    if (required) requiredMissingPatterns += o.missing.length;
    const status =
      o.missing.length > 0
        ? `INCOMPLETE (${o.missing.length} unmatched)`
        : o.applied > 0
          ? `applied ${o.applied}`
          : `already stripped`;
    const note =
      !required && o.missing.length > 0
        ? ` (optional; ${o.missing.length} unmatched ignored)`
        : "";
    console.log(`${fp.label}: ${status}${note}`);
    if (required) {
      for (const m of o.missing) {
        console.log(`  unmatched: ${m}...`);
      }
    }
  }

  console.log("---");
  console.log(
    `summary: ${totalApplied} replaced, ${totalAlready} already-applied, ${requiredMissingPatterns} required-unmatched`,
  );

  if (hardMissingFile) process.exit(2);
  if (requiredMissingPatterns > 0) {
    console.error(
      "One or more required patterns in dist/cli.js did not match. Upstream bundle layout likely shifted — update strip-emojis.ts.",
    );
    process.exit(3);
  }
}

main();
