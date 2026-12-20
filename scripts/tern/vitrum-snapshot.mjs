#!/usr/bin/env node
/**
 * vitrum-snapshot.mjs — Full 8-member Vitrum + Iris engine for the Tern `house` plugin.
 *
 * Maintains an mtime-keyed incremental index cache in
 * `%LOCALAPPDATA%/Tern/plugin-data/house/index-cache.json` (~50-80ms warm) over:
 *   - All org markdown documents (`tasks/`, `inbox/`, `knowledge/`, `reminders/`,
 *     `forge/`, `context/`, `CLAUDE.md`) with 6-step wikilink + backlink resolution
 *   - `graph/edges.jsonl` (Vinculum typed semantic edges) + `graph/candidates.jsonl`
 *   - `forge/` reconstructed pipelines, dream manifests, light dreams, proposals, recipes
 *   - `~/.omp/agent/sessions/-<house-slug>/*.jsonl` (Iris session telemetry,
 *     Speculum programmatic probes, and per-session Turn Microscope)
 *   - `~/.house/coord/presence/` + `tern inspect --json` live pane status
 *
 * Modes:
 *   node vitrum-snapshot.mjs [--focus <docPath>] [--iris-session <sessionPath>]
 */
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OPUS_ROOT = (process.env.OPUS_ROOT || path.resolve(__dirname, "..", "..")).replace(/\\/g, "/");
const HOME = os.homedir().replace(/\\/g, "/");
const LOCAL_TERN_DATA = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
  "Tern",
  "plugin-data",
  "house",
);
const CACHE_PATH = path.join(LOCAL_TERN_DATA, "index-cache.json");

const argv = process.argv.slice(2);
function argVal(flag) {
  const idx = argv.indexOf(flag);
  return idx !== -1 && idx + 1 < argv.length ? argv[idx + 1] : null;
}

const focusArg = argVal("--focus");
const irisSessionArg = argVal("--iris-session");

function escXml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function parseMarkdownDoc(filePath, relPath) {
  let content;
  try {
    content = fs.readFileSync(filePath, "utf8");
  } catch {
    return null;
  }
  let title = path.basename(filePath, ".md");
  const meta = {};
  let body = content;

  if (content.startsWith("---")) {
    const end = content.indexOf("\n---", 3);
    if (end !== -1) {
      const fmText = content.slice(3, end).trim();
      body = content.slice(end + 4).replace(/^\r?\n/, "");
      let pendingKey = null;
      for (const rawLine of fmText.split(/\r?\n/)) {
        const line = rawLine.trimEnd();
        if (pendingKey && /^\s+-\s+/.test(line)) {
          meta[pendingKey].push(line.replace(/^\s+-\s+/, "").trim().replace(/^["']|["']$/g, ""));
          continue;
        }
        pendingKey = null;
        const idx = line.indexOf(":");
        if (idx === -1) continue;
        const key = line.slice(0, idx).trim();
        const val = line.slice(idx + 1).trim();
        if (!val) {
          meta[key] = [];
          pendingKey = key;
        } else if (val.startsWith("[") && val.endsWith("]")) {
          const inner = val.slice(1, -1).trim();
          meta[key] = inner
            ? inner.split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean)
            : [];
        } else {
          meta[key] = val.replace(/^["']|["']$/g, "");
        }
      }
    }
  }

  const h1 = body.match(/^#\s+(.+)$/m);
  if (h1) title = h1[1].trim();
  if (typeof meta.title === "string" && meta.title) title = meta.title;

  let excerpt = "";
  for (const rawLine of body.split(/\r?\n/)) {
    const ln = rawLine.trim();
    if (!ln || ln.startsWith("#") || ln.startsWith("<!--") || ln.startsWith(">") || ln.startsWith("---") || ln.startsWith("|") || ln.startsWith("```")) {
      continue;
    }
    excerpt = ln.replace(/\s+/g, " ").slice(0, 140);
    break;
  }

  const links = [];
  const linkRe = /\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g;
  let m;
  while ((m = linkRe.exec(content)) !== null) {
    const t = m[1].trim().replace(/\\/g, "/");
    if (t) links.push(t);
  }

  const topSeg = relPath.split("/")[0];
  const docType = typeof meta.type === "string" && meta.type ? meta.type : topSeg;

  return {
    path: relPath,
    title,
    docType,
    status: typeof meta.status === "string" ? meta.status : null,
    created: typeof meta.created === "string" ? meta.created : typeof meta.started === "string" ? meta.started : "",
    updated: typeof meta.updated === "string" ? meta.updated : "",
    tags: Array.isArray(meta.tags) ? meta.tags.slice(0, 8) : [],
    blockedOn: typeof meta["blocked-on"] === "string" && meta["blocked-on"] !== "null" ? meta["blocked-on"] : "",
    blockedBy: Array.isArray(meta["blocked-by"])
      ? meta["blocked-by"].join("; ")
      : typeof meta["blocked-by"] === "string" && meta["blocked-by"] !== "null"
        ? meta["blocked-by"]
        : "",
    reviewNeeded: typeof meta["review-needed"] === "string" ? meta["review-needed"] : "",
    remindAt: typeof meta["remind-at"] === "string" ? meta["remind-at"] : typeof meta["snoozed-until"] === "string" ? meta["snoozed-until"] : "",
    source: typeof meta.source === "string" ? meta.source : "",
    target: typeof meta.target === "string" ? meta.target : "",
    pipeline: typeof meta.pipeline === "string" ? meta.pipeline : "",
    recipe: typeof meta.recipe === "string" ? meta.recipe : "",
    goal: typeof meta.goal === "string" ? meta.goal : "",
    reviewStatus: typeof meta["review-status"] === "string" ? meta["review-status"] : "",
    totalAgents: Number(meta["total-agents"] || 0),
    depth: Number(meta.depth || 0),
    excerpt,
    links,
  };
}

function loadOrUpdateIndex() {
  let prevDocs = {};
  try {
    if (fs.existsSync(CACHE_PATH)) {
      const cached = JSON.parse(fs.readFileSync(CACHE_PATH, "utf8"));
      if (cached && cached.version === 2 && cached.docs) {
        prevDocs = cached.docs;
      }
    }
  } catch {}

  const nextDocs = {};
  const walkRoots = ["tasks", "inbox", "knowledge", "reminders", "context", "forge/sessions", "forge/dreams", "forge/proposals"];

  const visitDir = (absDir) => {
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name.startsWith(".")) continue;
      const full = path.join(absDir, e.name);
      if (e.isDirectory()) {
        visitDir(full);
      } else if (e.isFile() && e.name.endsWith(".md")) {
        const rel = path.relative(OPUS_ROOT, full).replace(/\\/g, "/");
        let st;
        try {
          st = fs.statSync(full);
        } catch {
          continue;
        }
        const prev = prevDocs[rel];
        if (prev && prev.mtimeMs === st.mtimeMs && prev.size === st.size && prev.doc) {
          nextDocs[rel] = prev;
        } else {
          const doc = parseMarkdownDoc(full, rel);
          if (doc) {
            nextDocs[rel] = { mtimeMs: st.mtimeMs, size: st.size, doc };
          }
        }
      }
    }
  };

  for (const r of walkRoots) {
    visitDir(path.join(OPUS_ROOT, r));
  }
  const claudeMd = path.join(OPUS_ROOT, "CLAUDE.md");
  if (fs.existsSync(claudeMd)) {
    const st = fs.statSync(claudeMd);
    const prev = prevDocs["CLAUDE.md"];
    if (prev && prev.mtimeMs === st.mtimeMs && prev.size === st.size && prev.doc) {
      nextDocs["CLAUDE.md"] = prev;
    } else {
      const doc = parseMarkdownDoc(claudeMd, "CLAUDE.md");
      if (doc) nextDocs["CLAUDE.md"] = { mtimeMs: st.mtimeMs, size: st.size, doc };
    }
  }

  try {
    fs.mkdirSync(LOCAL_TERN_DATA, { recursive: true });
    fs.writeFileSync(CACHE_PATH, JSON.stringify({ version: 2, docs: nextDocs }));
  } catch {}

  // Build lookup maps & resolve wikilinks + backlinks
  const docsMap = new Map();
  const lowerPathMap = new Map();
  const stemMap = new Map();

  for (const [rel, entry] of Object.entries(nextDocs)) {
    const d = { ...entry.doc, mtimeMs: entry.mtimeMs, backlinks: [], resolvedOutbound: [] };
    docsMap.set(rel, d);
    lowerPathMap.set(rel.toLowerCase(), rel);
    if (rel.endsWith(".md")) {
      lowerPathMap.set(rel.slice(0, -3).toLowerCase(), rel);
    }
    const stem = path.basename(rel, ".md").toLowerCase();
    if (!stemMap.has(stem)) stemMap.set(stem, []);
    stemMap.get(stem).push(rel);
  }

  const resolveLink = (rawTarget, sourceRel) => {
    const clean = rawTarget.replace(/^\.\//, "").trim();
    if (!clean || clean.includes("://")) return null;
    if (clean.startsWith("../")) return null;
    const low = clean.toLowerCase();
    if (lowerPathMap.has(low)) return lowerPathMap.get(low);
    if (sourceRel.includes("/")) {
      const relCand = path.posix.normalize(path.posix.join(path.posix.dirname(sourceRel), clean)).toLowerCase();
      if (lowerPathMap.has(relCand)) return lowerPathMap.get(relCand);
    }
    const stem = path.posix.basename(low, ".md");
    const matches = stemMap.get(stem);
    if (matches && matches.length === 1) return matches[0];
    return null;
  };

  let wikiEdgeCount = 0;
  for (const d of docsMap.values()) {
    const seen = new Set();
    for (const raw of d.links) {
      const targetPath = resolveLink(raw, d.path);
      if (targetPath && targetPath !== d.path && !seen.has(targetPath)) {
        seen.add(targetPath);
        d.resolvedOutbound.push(targetPath);
        const tgt = docsMap.get(targetPath);
        if (tgt) {
          tgt.backlinks.push(d.path);
          wikiEdgeCount++;
        }
      }
    }
  }

  return { docsMap, wikiEdgeCount };
}

function loadVinculumGraph(docsMap) {
  const edgesPath = path.join(OPUS_ROOT, "graph", "edges.jsonl");
  const candsPath = path.join(OPUS_ROOT, "graph", "candidates.jsonl");
  const edges = [];
  const candidates = [];
  const relationCounts = {};
  const semanticDegree = new Map();

  try {
    const lines = fs.readFileSync(edgesPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const e = JSON.parse(line);
        if (!e.source || !e.target) continue;
        const rel = e.type || "related";
        relationCounts[rel] = (relationCounts[rel] || 0) + 1;
        semanticDegree.set(e.source, (semanticDegree.get(e.source) || 0) + 1);
        semanticDegree.set(e.target, (semanticDegree.get(e.target) || 0) + 1);
        edges.push({
          source: e.source,
          target: e.target,
          sourceTitle: docsMap.get(e.source)?.title || path.posix.basename(e.source, ".md"),
          targetTitle: docsMap.get(e.target)?.title || path.posix.basename(e.target, ".md"),
          type: rel,
          directed: Boolean(e.directed),
          confidence: e.confidence || "asserted",
          mapping: e.payload?.mapping || "",
          quote: e.evidence?.quote || "",
        });
      } catch {}
    }
  } catch {}

  try {
    const lines = fs.readFileSync(candsPath, "utf8").split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const c = JSON.parse(line);
        if (!c.source || !c.target) continue;
        candidates.push({
          source: c.source,
          target: c.target,
          sourceTitle: docsMap.get(c.source)?.title || path.posix.basename(c.source, ".md"),
          targetTitle: docsMap.get(c.target)?.title || path.posix.basename(c.target, ".md"),
          type: c.type || c.relation || "candidate",
          confidence: c.confidence || c.score || "",
          rationale: c.payload?.mapping || c.rationale || c.evidence?.quote || "",
        });
      } catch {}
    }
  } catch {}

  return { edges, candidates, relationCounts, semanticDegree };
}

function buildNeighborhoodSvg(centerPath, docsMap, vinculumEdges) {
  const centerDoc = docsMap.get(centerPath);
  const centerLabel = centerDoc ? centerDoc.title : path.posix.basename(centerPath, ".md");
  const centerType = centerDoc ? centerDoc.docType : "knowledge";

  const neighbors = new Map();
  const addNeighbor = (p, edgeKind, relLabel, dir) => {
    if (!p || p === centerPath || neighbors.size >= 14) return;
    if (!neighbors.has(p)) {
      const d = docsMap.get(p);
      neighbors.set(p, {
        path: p,
        title: d ? d.title : path.posix.basename(p, ".md"),
        type: d ? d.docType : p.split("/")[0] || "doc",
        degree: d ? d.resolvedOutbound.length + d.backlinks.length : 1,
        edgeKind,
        relLabel,
        dir,
      });
    } else if (edgeKind === "semantic") {
      const existing = neighbors.get(p);
      existing.edgeKind = "semantic";
      existing.relLabel = relLabel;
    }
  };

  for (const e of vinculumEdges) {
    if (e.source === centerPath) addNeighbor(e.target, "semantic", e.type, "out");
    else if (e.target === centerPath) addNeighbor(e.source, "semantic", e.type, "in");
  }
  if (centerDoc) {
    for (const out of centerDoc.resolvedOutbound) addNeighbor(out, "wiki", "wikilink", "out");
    for (const inc of centerDoc.backlinks) addNeighbor(inc, "wiki", "backlink", "in");
  }

  const list = [...neighbors.values()];
  const W = 900;
  const H = 340;
  const cx = Math.round(W / 2);
  const cy = Math.round(H / 2);
  const rx = 310;
  const ry = 122;

  const colorForType = (t) => {
    if (t === "task" || t === "tasks") return "var(--accent)";
    if (t === "knowledge") return "var(--c3)";
    if (t === "inbox") return "var(--warning)";
    if (t === "forge") return "var(--c1)";
    if (t === "reminder" || t === "reminders") return "var(--error)";
    return "var(--c4)";
  };

  const svgLines = [
    `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">`,
    `<defs>`,
    `  <marker id="arr-wiki" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">`,
    `    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--muted)" />`,
    `  </marker>`,
    `  <marker id="arr-sem" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">`,
    `    <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />`,
    `  </marker>`,
    `</defs>`,
    `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="var(--border)" stroke-dasharray="3 6" stroke-width="1" opacity="0.55" />`,
    `<ellipse cx="${cx}" cy="${cy}" rx="${Math.round(rx * 0.52)}" ry="${Math.round(ry * 0.52)}" fill="none" stroke="var(--border)" stroke-dasharray="2 5" stroke-width="1" opacity="0.35" />`,
  ];

  const n = Math.max(list.length, 1);
  const coords = list.map((item, idx) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / n;
    const ringScale = item.edgeKind === "semantic" ? 0.86 : 1.0;
    const x = Math.round(cx + Math.cos(angle) * rx * ringScale);
    const y = Math.round(cy + Math.sin(angle) * ry * ringScale);
    return { ...item, x, y, angle };
  });

  // Draw edges first
  for (const node of coords) {
    const mx = Math.round((cx + node.x) / 2);
    const my = Math.round((cy + node.y) / 2 - 10);
    const isSem = node.edgeKind === "semantic";
    const stroke = isSem ? "var(--accent)" : "var(--border)";
    const width = isSem ? "2" : "1.2";
    const dash = isSem ? "" : `stroke-dasharray="4 3"`;
    const marker = isSem ? `marker-end="url(#arr-sem)"` : `marker-end="url(#arr-wiki)"`;
    svgLines.push(
      `<path d="M ${cx} ${cy} Q ${mx} ${my} ${node.x} ${node.y}" fill="none" stroke="${stroke}" stroke-width="${width}" ${dash} ${marker} opacity="${isSem ? "0.9" : "0.65"}" />`,
    );
    if (isSem && node.relLabel) {
      svgLines.push(
        `<rect x="${mx - 42}" y="${my - 9}" width="84" height="15" rx="4" fill="var(--surface)" stroke="var(--border)" stroke-width="0.8" />`,
        `<text x="${mx}" y="${my + 2}" text-anchor="middle" font-size="9.5" fill="var(--accent)" font-family="monospace">${escXml(node.relLabel.slice(0, 14))}</text>`,
      );
    }
  }

  // Draw neighbor nodes
  for (const node of coords) {
    const col = colorForType(node.type);
    const r = Math.min(14, 7 + Math.round(Math.log2(node.degree + 1) * 1.6));
    const shortTitle = node.title.length > 26 ? node.title.slice(0, 25) + "…" : node.title;
    const textY = node.y < cy ? node.y - r - 6 : node.y + r + 13;
    svgLines.push(
      `<circle cx="${node.x}" cy="${node.y}" r="${r}" fill="var(--surface)" stroke="${col}" stroke-width="2" />`,
      `<circle cx="${node.x}" cy="${node.y}" r="${Math.max(3, r - 4)}" fill="${col}" opacity="0.85" />`,
      `<text x="${node.x}" y="${textY}" text-anchor="middle" font-size="11" fill="var(--fg)" font-family="sans-serif">${escXml(shortTitle)}</text>`,
    );
  }

  // Draw center focal node
  const cCol = colorForType(centerType);
  const centerShort = centerLabel.length > 34 ? centerLabel.slice(0, 33) + "…" : centerLabel;
  svgLines.push(
    `<circle cx="${cx}" cy="${cy}" r="22" fill="var(--surface)" stroke="${cCol}" stroke-width="3" />`,
    `<circle cx="${cx}" cy="${cy}" r="14" fill="${cCol}" opacity="0.25" />`,
    `<circle cx="${cx}" cy="${cy}" r="6" fill="${cCol}" />`,
    `<rect x="${cx - 125}" y="${cy + 26}" width="250" height="22" rx="6" fill="var(--surface)" stroke="${cCol}" stroke-width="1.2" />`,
    `<text x="${cx}" y="${cy + 41}" text-anchor="middle" font-size="11.5" font-weight="600" fill="var(--fg)" font-family="sans-serif">${escXml(centerShort)}</text>`,
    `<text x="14" y="20" font-size="11" fill="var(--muted)" font-family="monospace">FOCUS: ${escXml(centerPath)} (${coords.length} neighbors shown)</text>`,
    `<text x="14" y="${H - 10}" font-size="10.5" fill="var(--muted)" font-family="monospace">Solid = Vinculum Semantic Edge · Dashed = Wikilink · Press [g] on any row below to refocus graph</text>`,
    `</svg>`,
  );

  return {
    centerPath,
    centerTitle: centerLabel,
    centerType,
    neighbors: coords.map((c) => ({
      path: c.path,
      title: c.title,
      type: c.type,
      edgeKind: c.edgeKind,
      relLabel: c.relLabel,
      dir: c.dir,
      degree: c.degree,
    })),
    svgMarkdown: "```svg\n" + svgLines.join("\n") + "\n```",
  };
}

function buildDocInspector(docPath, docsMap, vinculumEdges) {
  const d = docsMap.get(docPath);
  const fullPath = path.join(OPUS_ROOT, docPath);
  let body = "";
  try {
    const raw = fs.readFileSync(fullPath, "utf8");
    if (raw.startsWith("---")) {
      const end = raw.indexOf("\n---", 3);
      body = end !== -1 ? raw.slice(end + 4).trim() : raw;
    } else {
      body = raw.trim();
    }
  } catch {}
  if (body.length > 6000) {
    body = body.slice(0, 6000) + "\n\n*(… truncated in inline preview — press Enter to open full document in Tern editor)*";
  }

  const outbound = (d?.resolvedOutbound || []).slice(0, 25).map((p) => ({
    path: p,
    title: docsMap.get(p)?.title || p,
    type: docsMap.get(p)?.docType || p.split("/")[0],
  }));
  const backlinks = (d?.backlinks || []).slice(0, 25).map((p) => ({
    path: p,
    title: docsMap.get(p)?.title || p,
    type: docsMap.get(p)?.docType || p.split("/")[0],
  }));
  const semantic = [];
  for (const e of vinculumEdges) {
    if (e.source === docPath || e.target === docPath) {
      const peer = e.source === docPath ? e.target : e.source;
      semantic.push({
        peer,
        peerTitle: docsMap.get(peer)?.title || peer,
        type: e.type,
        dir: e.source === docPath ? "→" : "←",
        confidence: e.confidence,
        mapping: e.mapping || e.quote,
      });
    }
  }

  return {
    path: docPath,
    title: d?.title || path.posix.basename(docPath, ".md"),
    type: d?.docType || docPath.split("/")[0],
    status: d?.status || "",
    created: d?.created || "",
    updated: d?.updated || "",
    tags: d?.tags || [],
    outbound,
    backlinks,
    semantic: semantic.slice(0, 20),
    body,
  };
}

function collectForge(docsMap) {
  const dreamReviewQueue = [];
  const operatorPipelines = [];
  const lightDreams = [];
  const proposals = [];
  const recipes = [];

  const handleDirs = new Set();
  const outputDirs = new Set();
  try {
    for (const d of fs.readdirSync(path.join(OPUS_ROOT, "forge", "handles"), { withFileTypes: true })) {
      if (d.isDirectory()) handleDirs.add(d.name);
    }
  } catch {}
  try {
    for (const d of fs.readdirSync(path.join(OPUS_ROOT, "forge", "output"), { withFileTypes: true })) {
      if (d.isDirectory()) outputDirs.add(d.name);
    }
  } catch {}

  for (const d of docsMap.values()) {
    if (d.path.startsWith("forge/dreams/sessions/") && d.path.endsWith(".manifest.md")) {
      const rev = d.reviewStatus || "pending";
      const slug = path.posix.basename(d.path).replace(/\.manifest\.md$/, "");
      dreamReviewQueue.push({
        slug,
        path: d.path,
        title: d.goal || d.title,
        recipe: d.recipe || "dream",
        reviewStatus: rev,
        created: d.created || "",
        mtimeMs: d.mtimeMs,
      });
    } else if (d.path.startsWith("forge/sessions/") && d.path.endsWith(".manifest.md")) {
      const slug = d.pipeline || path.posix.basename(d.path).replace(/\.manifest\.md$/, "");
      operatorPipelines.push({
        slug,
        path: d.path,
        title: d.goal || d.title,
        recipe: d.recipe || "custom",
        status: d.status || "complete",
        created: d.created || "",
        totalAgents: d.totalAgents || 0,
        depth: d.depth || 0,
        hasLocalArtifacts: handleDirs.has(slug) || outputDirs.has(slug),
        mtimeMs: d.mtimeMs,
      });
    } else if (d.path.startsWith("forge/dreams/") && !d.path.startsWith("forge/dreams/sessions/")) {
      lightDreams.push({
        slug: path.posix.basename(d.path, ".md"),
        path: d.path,
        title: d.title,
        created: d.created || "",
        reviewStatus: d.reviewStatus || d.status || "pending",
        mtimeMs: d.mtimeMs,
      });
    } else if (d.path.startsWith("forge/proposals/")) {
      const parts = d.path.split("/");
      const folderState = parts.length > 3 ? parts[2] : (d.status || "pending");
      proposals.push({
        slug: path.posix.basename(d.path, ".md"),
        path: d.path,
        title: d.title,
        status: folderState,
        target: d.target || "",
        created: d.created || "",
        mtimeMs: d.mtimeMs,
      });
    }
  }

  try {
    const recDir = path.join(OPUS_ROOT, "forge", "recipes");
    for (const f of fs.readdirSync(recDir)) {
      if (!f.endsWith(".yaml") && !f.endsWith(".yml") && !f.endsWith(".md")) continue;
      const fp = path.join(recDir, f);
      const raw = fs.readFileSync(fp, "utf8");
      const descMatch = raw.match(/^description:\s*(.+)$/m);
      recipes.push({
        name: f.replace(/\.(yaml|yml|md)$/, ""),
        path: "forge/recipes/" + f,
        description: descMatch ? descMatch[1].trim().replace(/^["']|["']$/g, "") : "Athanor pipeline recipe",
      });
    }
  } catch {}

  dreamReviewQueue.sort((a, b) => {
    if (a.reviewStatus === "pending" && b.reviewStatus !== "pending") return -1;
    if (a.reviewStatus !== "pending" && b.reviewStatus === "pending") return 1;
    return b.mtimeMs - a.mtimeMs;
  });
  operatorPipelines.sort((a, b) => b.mtimeMs - a.mtimeMs);
  lightDreams.sort((a, b) => b.mtimeMs - a.mtimeMs);
  proposals.sort((a, b) => {
    if (a.status === "pending" && b.status !== "pending") return -1;
    if (a.status !== "pending" && b.status === "pending") return 1;
    return b.mtimeMs - a.mtimeMs;
  });

  const pendingDreamsCount = dreamReviewQueue.filter((d) => d.reviewStatus === "pending" || d.reviewStatus === "unreviewed").length;
  const pendingPropsCount = proposals.filter((p) => p.status === "pending").length;

  return {
    counts: {
      pendingDreams: pendingDreamsCount,
      totalDreams: dreamReviewQueue.length,
      pendingProposals: pendingPropsCount,
      totalProposals: proposals.length,
      operatorPipelines: operatorPipelines.length,
      lightDreams: lightDreams.length,
      recipes: recipes.length,
    },
    dreamReviewQueue: dreamReviewQueue.slice(0, 50),
    proposals: proposals.slice(0, 50),
    operatorPipelines: operatorPipelines.slice(0, 60),
    lightDreams: lightDreams.slice(0, 40),
    recipes,
  };
}

function collectTernPanes() {
  const candidates = [
    path.join(process.env.LOCALAPPDATA || path.join(HOME, "AppData", "Local"), "Programs", "Tern", "tern.com"),
    "tern",
  ];
  for (const bin of candidates) {
    try {
      const out = execFileSync(bin, ["inspect", "--json"], {
        encoding: "utf8",
        timeout: 2500,
        stdio: ["ignore", "pipe", "ignore"],
      });
      const parsed = JSON.parse(out);
      if (parsed && Array.isArray(parsed.panes)) return parsed.panes;
    } catch {}
  }
  return [];
}

function collectIrisAndProbes(ternPanes, selectedSessionPath) {
  const relHouse = path.relative(HOME, OPUS_ROOT).replace(/^[\\/]+/, "").replace(/[\\/]+/g, "-");
  const ompSessDir = path.join(HOME, ".omp", "agent", "sessions", `-${relHouse || path.basename(OPUS_ROOT)}`);
  const sessions = [];
  let totalInput = 0;
  let totalOutput = 0;
  let totalCacheRead = 0;

  const ternByFile = new Map();
  for (const p of ternPanes) {
    if (p.omp_session_file) {
      ternByFile.set(path.basename(p.omp_session_file), p);
    }
  }

  const toolMixCounts = {};
  const modelTurnCounts = {};
  const probeFindings = [];
  let microscopeSession = null;

  try {
    const entries = fs
      .readdirSync(ompSessDir, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith(".jsonl"))
      .map((d) => {
        const fp = path.join(ompSessDir, d.name);
        let st;
        try {
          st = fs.statSync(fp);
        } catch {
          return null;
        }
        return { name: d.name, path: fp.replace(/\\/g, "/"), mtimeMs: st.mtimeMs, size: st.size };
      })
      .filter(Boolean)
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .slice(0, 25);

    const targetPath = selectedSessionPath || (entries[0] && entries[0].path) || null;

    for (const entry of entries) {
      let raw = "";
      try {
        const fd = fs.openSync(entry.path, "r");
        const cap = Math.min(entry.size, 768 * 1024);
        const buf = Buffer.alloc(cap);
        fs.readSync(fd, buf, 0, cap, 0);
        fs.closeSync(fd);
        raw = buf.toString("utf8");
      } catch {
        continue;
      }

      const lines = raw.split(/\r?\n/);
      let title = entry.name.replace(/\.jsonl$/, "");
      let model = "";
      let turns = 0;
      let toolCalls = 0;
      let inputTokens = 0;
      let outputTokens = 0;
      let cacheRead = 0;
      let prevToolName = "";
      let consecutiveSameTool = 0;
      let maxSameToolStreak = 0;
      let streakTool = "";

      const isMicroscopeTarget = targetPath && entry.path === targetPath;
      const microTurns = [];

      for (const line of lines) {
        if (!line) continue;
        try {
          const obj = JSON.parse(line);
          if (obj.type === "session" || obj.type === "session_init") {
            if (obj.title) title = obj.title;
            if (obj.modelId) model = obj.modelId;
            else if (obj.model && typeof obj.model === "object" && obj.model.id) model = obj.model.id;
            continue;
          }
          const msg = obj.message || obj;
          const role = msg.role;
          if (role === "user") {
            if (isMicroscopeTarget && microTurns.length < 40) {
              let preview = "";
              if (typeof msg.content === "string") preview = msg.content;
              else if (Array.isArray(msg.content)) {
                for (const b of msg.content) {
                  if (b && b.type === "text" && b.text) {
                    preview = b.text;
                    break;
                  }
                }
              }
              if (!preview.includes("<session-context") && !preview.includes("<maintenance-gate>")) {
                microTurns.push({
                  idx: microTurns.length + 1,
                  role: "user",
                  model: "operator",
                  tools: "",
                  tokens: "",
                  preview: preview.replace(/\s+/g, " ").trim().slice(0, 110),
                });
              }
            }
          } else if (role === "assistant") {
            turns++;
            if (msg.model) model = msg.model;
            modelTurnCounts[model || "unknown"] = (modelTurnCounts[model || "unknown"] || 0) + 1;
            const u = msg.usage;
            let tIn = 0;
            let tOut = 0;
            let tCache = 0;
            if (u) {
              tIn = Number(u.input || u.input_tokens || 0);
              tOut = Number(u.output || u.output_tokens || 0);
              tCache = Number(u.cacheRead || u.cache_read_input_tokens || 0);
              inputTokens += tIn;
              outputTokens += tOut;
              cacheRead += tCache;
            }
            const turnTools = [];
            let textPreview = "";
            if (Array.isArray(msg.content)) {
              for (const b of msg.content) {
                if (!b || typeof b !== "object") continue;
                if ((b.type === "toolCall" || b.type === "tool_use") && b.name) {
                  toolCalls++;
                  turnTools.push(b.name);
                  toolMixCounts[b.name] = (toolMixCounts[b.name] || 0) + 1;
                  if (b.name === prevToolName) {
                    consecutiveSameTool++;
                    if (consecutiveSameTool > maxSameToolStreak) {
                      maxSameToolStreak = consecutiveSameTool;
                      streakTool = b.name;
                    }
                  } else {
                    prevToolName = b.name;
                    consecutiveSameTool = 1;
                  }
                } else if (b.type === "text" && b.text && !textPreview) {
                  textPreview = b.text.replace(/\s+/g, " ").trim().slice(0, 110);
                }
              }
            }
            if (isMicroscopeTarget && microTurns.length < 40) {
              microTurns.push({
                idx: microTurns.length + 1,
                role: "assistant",
                model: (model || "").replace(/^.*\//, ""),
                tools: turnTools.join(", "),
                tokens: `${Math.round((tIn + tCache) / 1000)}K in / ${tOut} out`,
                preview: textPreview || (turnTools.length ? `[${turnTools.length} tool call(s)]` : ""),
              });
            }
          }
        } catch {}
      }

      totalInput += inputTokens;
      totalOutput += outputTokens;
      totalCacheRead += cacheRead;

      const shortId = entry.name.replace(/\.jsonl$/, "").slice(-12);
      if (maxSameToolStreak >= 8) {
        probeFindings.push({
          probe: "repetition-streak",
          session: shortId,
          severity: maxSameToolStreak >= 14 ? "warn" : "info",
          detail: `${maxSameToolStreak}× consecutive \`${streakTool}\` calls in session ${shortId}`,
          path: entry.path,
        });
      }

      const livePane = ternByFile.get(entry.name);
      const cachePct = inputTokens + cacheRead > 0 ? Math.round((cacheRead / (inputTokens + cacheRead)) * 100) : 0;

      const sessRow = {
        id: shortId,
        title: (livePane?.title || title).slice(0, 68),
        model: (model || "unknown").replace(/^.*\//, ""),
        turns,
        toolCalls,
        inputTokens,
        outputTokens,
        cacheRead,
        cachePct,
        sizeKb: Math.round(entry.size / 1024),
        updated: new Date(entry.mtimeMs).toISOString().replace("T", " ").slice(0, 16),
        liveState: livePane ? (livePane.working ? "WORKING" : "IDLE") : "archived",
        paneId: livePane ? livePane.pane : null,
        path: entry.path,
      };
      sessions.push(sessRow);

      if (isMicroscopeTarget) {
        microscopeSession = {
          ...sessRow,
          turnsList: microTurns,
        };
      }
    }
  } catch {}

  const toolMix = Object.entries(toolMixCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([tool, count]) => ({ tool, count }));

  const modelMix = Object.entries(modelTurnCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([model, count]) => ({ model: model.replace(/^.*\//, ""), count }));

  return {
    totals: {
      sessionsScanned: sessions.length,
      inputTokens: totalInput,
      outputTokens: totalOutput,
      cacheReadTokens: totalCacheRead,
    },
    sessions,
    toolMix,
    modelMix,
    probes: probeFindings,
    microscope: microscopeSession,
  };
}

// ── Main Execution ───────────────────────────────────────────────────────────

const { docsMap, wikiEdgeCount } = loadOrUpdateIndex();
const vinculum = loadVinculumGraph(docsMap);
const ternPanes = collectTernPanes();

// 1. Tasks
const taskCounts = { active: 0, blocked: 0, review: 0, backlog: 0, incubating: 0, paused: 0, complete: 0 };
const taskItems = [];
for (const d of docsMap.values()) {
  if (!d.path.startsWith("tasks/")) continue;
  const parts = d.path.split("/");
  const folderSub = parts.length > 2 ? parts[1] : null;
  let st = folderSub === "completed" ? "complete" : folderSub || d.status || "active";
  if (st === "completed") st = "complete";
  if (st in taskCounts) taskCounts[st]++;
  if (st !== "complete") {
    taskItems.push({
      slug: path.posix.basename(d.path, ".md"),
      path: d.path,
      title: d.title,
      status: st,
      tags: d.tags,
      created: d.created,
      blockedOn: d.blockedOn,
      blockedBy: d.blockedBy,
      reviewNeeded: d.reviewNeeded,
      backlinkCount: d.backlinks.length,
      outboundCount: d.resolvedOutbound.length,
      excerpt: d.excerpt,
      mtimeMs: d.mtimeMs,
    });
  }
}
taskItems.sort((a, b) => b.mtimeMs - a.mtimeMs);

// 2. Inbox
const inboxCounts = { total: 0, decisions: 0, investigations: 0, ideas: 0, captures: 0, emails: 0, tickets: 0 };
const inboxItems = [];
for (const d of docsMap.values()) {
  if (!d.path.startsWith("inbox/")) continue;
  const parts = d.path.split("/");
  if (parts.length < 3 || parts[2] === "resolved") continue;
  const sub = parts[1];
  if (!(sub in inboxCounts)) continue;
  inboxCounts[sub]++;
  inboxCounts.total++;
  inboxItems.push({
    slug: path.posix.basename(d.path, ".md"),
    path: d.path,
    folder: sub,
    title: d.title,
    created: d.created,
    source: d.source || sub,
    tags: d.tags,
    excerpt: d.excerpt,
    backlinkCount: d.backlinks.length,
    mtimeMs: d.mtimeMs,
  });
}
inboxItems.sort((a, b) => b.mtimeMs - a.mtimeMs);

// 3. Knowledge Base (`knowledge/**`)
const kbDomainCounts = {};
const kbSubfolderTree = {};
const kbItems = [];
for (const d of docsMap.values()) {
  if (!d.path.startsWith("knowledge/")) continue;
  const parts = d.path.split("/");
  const domain = parts.length > 2 ? parts[1] : "(root)";
  const sub = parts.length > 3 ? parts[2] : null;
  kbDomainCounts[domain] = (kbDomainCounts[domain] || 0) + 1;
  if (!kbSubfolderTree[domain]) kbSubfolderTree[domain] = { count: 0, subs: {} };
  kbSubfolderTree[domain].count++;
  if (sub) {
    kbSubfolderTree[domain].subs[sub] = (kbSubfolderTree[domain].subs[sub] || 0) + 1;
  }
  const semDeg = vinculum.semanticDegree.get(d.path) || 0;
  kbItems.push({
    slug: path.posix.basename(d.path, ".md"),
    path: d.path,
    domain,
    subfolder: sub || "",
    title: d.title,
    tags: d.tags,
    created: d.created,
    updated: d.updated || d.created,
    backlinkCount: d.backlinks.length,
    outboundCount: d.resolvedOutbound.length,
    semanticCount: semDeg,
    excerpt: d.excerpt,
    score: d.backlinks.length * 2 + semDeg * 3,
    mtimeMs: d.mtimeMs,
  });
}
kbItems.sort((a, b) => b.mtimeMs - a.mtimeMs);

const kbDomains = Object.entries(kbSubfolderTree)
  .sort((a, b) => b[1].count - a[1].count)
  .map(([domain, info]) => ({
    domain,
    count: info.count,
    subfolders: Object.entries(info.subs)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count })),
  }));

// 4. Graph & Vinculum
const graphHubs = [];
let orphanCount = 0;
for (const d of docsMap.values()) {
  if (d.path.startsWith("tasks/completed/") || d.path.startsWith("inbox/captures/") || d.path.startsWith("forge/")) {
    continue;
  }
  const inDeg = d.backlinks.length;
  const outDeg = d.resolvedOutbound.length;
  const semDeg = vinculum.semanticDegree.get(d.path) || 0;
  if (inDeg === 0 && outDeg === 0 && semDeg === 0) {
    orphanCount++;
  }
  if (inDeg + outDeg + semDeg > 0) {
    graphHubs.push({
      path: d.path,
      title: d.title,
      type: d.docType,
      inDegree: inDeg,
      outDegree: outDeg,
      semanticDegree: semDeg,
      totalScore: inDeg * 2 + outDeg + semDeg * 3,
    });
  }
}
graphHubs.sort((a, b) => b.totalScore - a.totalScore);

const defaultHub =
  graphHubs.find((h) => h.semanticDegree >= 3 && h.inDegree >= 2 && h.path.startsWith("knowledge/")) ||
  graphHubs[0];
const graphCenterPath =
  (focusArg && docsMap.has(focusArg) ? focusArg : null) ||
  (defaultHub && defaultHub.path) ||
  "context/principle-lattice.md";

const graphNeighborhood = buildNeighborhoodSvg(graphCenterPath, docsMap, vinculum.edges);
const selectedDoc = buildDocInspector(focusArg || graphCenterPath, docsMap, vinculum.edges);

// 5. Forge & Dreams
const forge = collectForge(docsMap);

// 6. Reminders & Mercury
const remCounts = { active: 0, overdue: 0, within7d: 0 };
const remItems = [];
const nowMs = Date.now();
const horizonMs = nowMs + 7 * 24 * 3600 * 1000;
for (const d of docsMap.values()) {
  if (!d.path.startsWith("reminders/") || d.path.startsWith("reminders/completed/")) continue;
  const st = d.status || "pending";
  if (!["pending", "ongoing", "snoozed"].includes(st)) continue;
  remCounts.active++;
  const dueMs = d.remindAt ? Date.parse(d.remindAt) : NaN;
  let state = st;
  if (!Number.isNaN(dueMs)) {
    if (dueMs < nowMs) {
      remCounts.overdue++;
      state = "overdue";
    } else if (dueMs <= horizonMs) {
      remCounts.within7d++;
      state = "soon";
    }
  }
  remItems.push({
    slug: path.posix.basename(d.path, ".md"),
    path: d.path,
    title: d.title,
    status: state,
    remindAt: d.remindAt,
    dueMs: Number.isNaN(dueMs) ? Infinity : dueMs,
  });
}
remItems.sort((a, b) => a.dueMs - b.dueMs);

let mercuryEnabled = { dreamsEnabled: false, autoCommitLive: false };
try {
  mercuryEnabled = JSON.parse(
    fs.readFileSync(path.join(OPUS_ROOT, "instruments", "mercury", "mercury.enable.json"), "utf8"),
  );
} catch {}

let mercuryLastWake = "";
try {
  mercuryLastWake = fs.readFileSync(path.join(OPUS_ROOT, "instruments", "mercury", "mercury.wake"), "utf8").trim();
} catch {}

const mercuryLogs = [];
try {
  const hookLogPath = path.join(OPUS_ROOT, "instruments", "mercury", "hook-exec.jsonl");
  const lines = fs.readFileSync(hookLogPath, "utf8").trim().split(/\r?\n/).slice(-25).reverse();
  for (const ln of lines) {
    try {
      const r = JSON.parse(ln);
      mercuryLogs.push({
        ts: (r.ts || "").replace("T", " ").slice(0, 19),
        hook: r.hook || "",
        event: r.event || "",
        runtime: r.runtime || "claude",
        exit: r.exit_code ?? 0,
      });
    } catch {}
  }
} catch {}

const cronJobs = [];
try {
  const logPath = path.join(OPUS_ROOT, "forge", "cron", "log.jsonl");
  const lines = fs.readFileSync(logPath, "utf8").trim().split(/\r?\n/).slice(-80);
  const latestByJob = new Map();
  for (const line of lines) {
    try {
      const row = JSON.parse(line);
      if (row && row.job) latestByJob.set(row.job, row);
    } catch {}
  }
  for (const [job, row] of latestByJob.entries()) {
    cronJobs.push({
      job,
      ok: Boolean(row.ok ?? (row.exit === 0)),
      ts: (row.ts || row.finishedAt || "").replace("T", " ").slice(0, 16),
      summary: (row.summary || row.alert || "").slice(0, 110),
    });
  }
} catch {}

// 7. Peers & Iris
const presDir = path.join(HOME, ".house", "coord", "presence");
const peers = [];
try {
  for (const f of fs.readdirSync(presDir)) {
    if (!f.endsWith(".json")) continue;
    try {
      const data = JSON.parse(fs.readFileSync(path.join(presDir, f), "utf8"));
      peers.push({
        seat: data.seat || "local",
        harness: data.harness || "?",
        model: data.model || "",
        pid: data.pid || 0,
        tree: data.tree || "",
        started: (data.started || "").replace("T", " ").slice(0, 16),
        workUnit: data.work_unit || "",
      });
    } catch {}
  }
} catch {}

const iris = collectIrisAndProbes(ternPanes, irisSessionArg);

const generatedAt = new Date().toISOString().replace("T", " ").slice(0, 19) + "Z";
const statusBar = {
  updatedAt: generatedAt,
  opusRoot: OPUS_ROOT,
  activeTasks: taskCounts.active || 0,
  blockedTasks: taskCounts.blocked || 0,
  reviewTasks: taskCounts.review || 0,
  backlogTasks: taskCounts.backlog || 0,
  inboxTotal: inboxCounts.total || 0,
  inboxDecisions: inboxCounts.decisions || 0,
  inboxInvestigations: inboxCounts.investigations || 0,
  inboxCaptures: inboxCounts.captures || 0,
  kbTotal: kbItems.length || 0,
  vinculumEdges: vinculum.edges.length || 0,
  remindersActive: remCounts.active || 0,
  remindersOverdue: remCounts.overdue || 0,
  mercuryProposals: forge.counts.pendingProposals || 0,
  mercuryDreams: forge.counts.pendingDreams || 0,
  peersCount: peers.length || 0,
  irisSessions: (iris.totals && iris.totals.sessionsScanned) || 0,
};

const snapshot = {
  ok: true,
  generatedAt,
  opusRoot: OPUS_ROOT,
  statusBar,
  selectedDoc,
  tasks: {
    counts: taskCounts,
    items: taskItems.slice(0, 150),
  },
  inbox: {
    counts: inboxCounts,
    items: inboxItems.slice(0, 150),
  },
  knowledge: {
    totalArticles: kbItems.length,
    domains: kbDomains,
    items: kbItems.slice(0, 250),
  },
  graph: {
    stats: {
      totalDocs: docsMap.size,
      wikiEdges: wikiEdgeCount,
      vinculumEdges: vinculum.edges.length,
      stagedCandidates: vinculum.candidates.length,
      orphans: orphanCount,
      relationCounts: vinculum.relationCounts,
    },
    neighborhood: graphNeighborhood,
    hubs: graphHubs.slice(0, 60),
    edges: vinculum.edges.slice(0, 80),
    candidates: vinculum.candidates.slice(0, 50),
  },
  forge,
  reminders: {
    counts: remCounts,
    items: remItems.slice(0, 60),
  },
  mercury: {
    dreamsEnabled: Boolean(mercuryEnabled.dreamsEnabled),
    autoCommitLive: Boolean(mercuryEnabled.autoCommitLive),
    lastWake: mercuryLastWake.replace("T", " ").slice(0, 19),
    pendingProposals: forge.counts.pendingProposals,
    pendingDreams: forge.counts.pendingDreams,
    proposals: forge.proposals.filter((p) => p.status === "pending").slice(0, 25),
    dreams: forge.dreamReviewQueue.filter((d) => d.reviewStatus === "pending").slice(0, 25),
    logs: mercuryLogs,
    cron: cronJobs,
  },
  peers,
  iris,
};

try {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(path.join(CACHE_DIR, "snapshot-cache.json"), JSON.stringify(snapshot));
} catch {}

if (process.argv.includes("--status-only")) {
  process.stdout.write(JSON.stringify({ ok: true, statusBar }));
} else {
  process.stdout.write(JSON.stringify(snapshot));
}
