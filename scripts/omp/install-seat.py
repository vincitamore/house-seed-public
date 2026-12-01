#!/usr/bin/env python3
"""Install (or check) the opus OMP (@oh-my-pi) seat surfaces on ANY chassis.

Mirrors `scripts/claude-code/install-seat.py` so `~/.omp/` is derived from the
tracked `opus` tree rather than hand-maintained per machine:

  ~/.omp/agent/extensions/<ext>/* <- scripts/omp/extensions/<ext>/*
  ~/.omp/agent/rules/*.md         <- scripts/omp/rules/*.md
  ~/.omp/agent/themes/*.json      <- scripts/omp/themes/*.json
  ~/.omp/customizations/*.ts      <- scripts/omp/customizations/*.ts
  ~/.omp/agent/lsp.json           <- scripts/omp/lsp.json
                                     (marksman off: each instance indexes every Markdown
                                     file in the house and commits ~2 GB)
  ~/.omp/agent/agents/*.md        <- derived from scripts/claude-code/agents/*.md
                                     (single source of truth; OMP frontmatter mapped)

POSIX seats get symlinks for static files (derived agents are written as files);
Windows gets file copies (non-destructive, safe while live OMP sessions run).
Also verifies that `~/.omp/agent/config.yml` carries the house root
`disabledProviders` guard (`agents-md`, `cursor`, `vscode`) required by
`context/praxis.md` so `CLAUDE.md` is not shadowed by `AGENTS.md` or duplicated
by `.cursor/rules/*.mdc`.

Usage:  python scripts/omp/install-seat.py [--check]
Exit 1 from --check means the live seat lags the tree.
"""
import hashlib
import os
import re
import shutil
import sys

OPUS = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HOME_DIR = os.path.expanduser("~")
try:
    _rel = os.path.relpath(OPUS, HOME_DIR).replace("\\", "/")
    HOUSE_TILDE = f"~/{_rel}" if not _rel.startswith("..") else OPUS.replace("\\", "/")
    HOUSE_REL = _rel if not _rel.startswith("..") else os.path.basename(OPUS)
except ValueError:
    HOUSE_TILDE = OPUS.replace("\\", "/")
    HOUSE_REL = os.path.basename(OPUS)
OMP_HOME = os.environ.get("OMP_HOME") or os.path.expanduser("~/.omp")
OMP_AGENT_DIR = os.environ.get("PI_CODING_AGENT_DIR") or os.path.join(OMP_HOME, "agent")
WIN = os.name == "nt"

SRC_ROOT = os.path.join(OPUS, "scripts", "omp")
CC_AGENTS_DIR = os.path.join(OPUS, "scripts", "claude-code", "agents")

EXTENSION_DIRS = [
    "maintenance-gate",
    "praxis-load",
    "session-orient",
]
EXTENSION_FILES = ["index.ts", "package.json"]
RULE_FILES = ["maintenance-vigilance.md"]
THEME_FILES = ["horizon.json"]
CUSTOMIZATION_FILES = [
]

# All house agents in scripts/claude-code/agents/ (including reviewer.md) are
# derived into ~/.omp/agent/agents/ so OMP gets the house Lattice/Law prompts.
SKIP_AGENT_FILES: set[str] = set()
LSP_AGENTS = {"architect", "builder", "explorer", "reviewer", "verifier"}
NO_READ_SUMMARIZE_AGENTS = {"explorer", "forge-gatherer"}
TASK_ROLE_AGENTS = {"builder", "forge-gatherer"}

def build_static_links():
    links = []
    for ext in EXTENSION_DIRS:
        for fname in EXTENSION_FILES:
            links.append((
                os.path.join(SRC_ROOT, "extensions", ext, fname),
                os.path.join(OMP_AGENT_DIR, "extensions", ext, fname),
            ))
    for fname in RULE_FILES:
        links.append((
            os.path.join(SRC_ROOT, "rules", fname),
            os.path.join(OMP_AGENT_DIR, "rules", fname),
        ))
    for fname in THEME_FILES:
        links.append((
            os.path.join(SRC_ROOT, "themes", fname),
            os.path.join(OMP_AGENT_DIR, "themes", fname),
        ))
    for fname in CUSTOMIZATION_FILES:
        links.append((
            os.path.join(SRC_ROOT, "customizations", fname),
            os.path.join(OMP_HOME, "customizations", fname),
        ))
    links.append((
        os.path.join(SRC_ROOT, "lsp.json"),
        os.path.join(OMP_AGENT_DIR, "lsp.json"),
    ))
    return links


def sha(path):
    with open(path, "rb") as f:
        return hashlib.sha256(f.read()).hexdigest()


def sha_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def install_link(src, dst):
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if WIN:
        if os.path.exists(dst) and not os.path.islink(dst) and sha(src) == sha(dst):
            return "ok"
        shutil.copyfile(src, dst)
        return "copied"
    if os.path.islink(dst) and os.path.realpath(dst) == os.path.realpath(src):
        return "ok"
    if os.path.lexists(dst):
        os.remove(dst)
    os.symlink(src, dst)
    return "linked"


def check_link(src, dst):
    if not os.path.lexists(dst):
        return "MISSING"
    if os.path.islink(dst):
        return "ok" if os.path.realpath(dst) == os.path.realpath(src) else "WRONG-TARGET"
    return "ok" if sha(src) == sha(dst) else "DRIFTED"


def derive_omp_agent(raw: str) -> str:
    """Transform a Claude Code subagent definition into OMP frontmatter format."""
    if not raw.startswith("---"):
        return raw
    end_fm = raw.find("\n---", 3)
    if end_fm == -1:
        return raw
    fm = raw[: end_fm + 4]
    body = raw[end_fm + 4 :]

    m_name = re.search(r"^name:\s*(\S+)\s*$", fm, flags=re.MULTILINE)
    agent_name = m_name.group(1).strip() if m_name else ""

    target_role = "@task" if agent_name in TASK_ROLE_AGENTS else "@slow"
    fm = re.sub(r"^model:\s*opus\s*$", f'model: "{target_role}"', fm, flags=re.MULTILINE)
    fm = re.sub(r"^skills:", "autoloadSkills:", fm, flags=re.MULTILINE)

    def _map_tools(match):
        tools_csv = match.group(1)
        mapped = []
        seen = set()
        raw_tokens = [t.strip().lower() for t in tools_csv.split(",")]
        has_search = "glob" in raw_tokens and "grep" in raw_tokens
        for t in raw_tokens:
            if t in ("read", "webfetch"):
                candidates = ["read"]
            elif t == "glob":
                candidates = ["glob"]
            elif t == "grep":
                candidates = ["grep", "find"] if has_search else ["grep"]
                if agent_name in LSP_AGENTS:
                    candidates.append("lsp")
            elif t == "bash":
                candidates = ["bash"]
            elif t in ("websearch", "web_search"):
                candidates = ["web_search"]
            elif t == "write":
                candidates = ["write"]
            elif t == "edit":
                candidates = ["edit"]
            else:
                candidates = []
            for c in candidates:
                if c not in seen:
                    seen.add(c)
                    mapped.append(c)
        return f"tools: {', '.join(mapped)}"

    fm = re.sub(r"^tools:\s*(.+)$", _map_tools, fm, flags=re.MULTILINE)
    extra_lines = []
    if agent_name in NO_READ_SUMMARIZE_AGENTS and "read-summarize:" not in fm:
        extra_lines.append("read-summarize: false")
    if agent_name == "reviewer" and "spawns:" not in fm:
        extra_lines.append("spawns: scout")
    if extra_lines:
        fm = fm[:-4] + "\n" + "\n".join(extra_lines) + "\n---"
    return fm + body

def check_or_install_agents(check: bool):
    results = []
    if not os.path.isdir(CC_AGENTS_DIR):
        return results
    dst_dir = os.path.join(OMP_AGENT_DIR, "agents")
    if not check:
        os.makedirs(dst_dir, exist_ok=True)
    for fname in sorted(os.listdir(CC_AGENTS_DIR)):
        if not fname.endswith(".md") or fname in SKIP_AGENT_FILES:
            continue
        src_path = os.path.join(CC_AGENTS_DIR, fname)
        dst_path = os.path.join(dst_dir, fname)
        with open(src_path, "r", encoding="utf-8") as f:
            derived = derive_omp_agent(f.read())
        derived_bytes = derived.encode("utf-8")
        if check:
            if not os.path.exists(dst_path):
                state = "MISSING"
            else:
                with open(dst_path, "rb") as f:
                    state = "ok" if sha_bytes(f.read()) == sha_bytes(derived_bytes) else "DRIFTED"
        else:
            if os.path.exists(dst_path):
                with open(dst_path, "rb") as f:
                    if sha_bytes(f.read()) == sha_bytes(derived_bytes):
                        results.append(("ok", dst_path))
                        continue
            with open(dst_path, "wb") as f:
                f.write(derived_bytes)
            state = "derived"
        results.append((state, dst_path))
    return results


DEFAULT_CONFIG_YML = """theme:
  dark: horizon
  light: light
memories:
  enabled: false
memory:
  backend: "off"
setupVersion: 2
defaultThinkingLevel: high
disabledProviders:
  - ollama
  - lm-studio
  - llama.cpp
  - path: __HOUSE_TILDE__
    providers:
      - agents-md
      - cursor
      - vscode
composer:
  tokenRate: true
browser:
  tern: true
tui:
  hyperlinks: always
terminal:
  showProgress: true
display:
  showTurnTime: true
  subagentLivePreview: true
lsp:
  diagnosticsOnEdit: true
bash:
  gitGuard: true
task:
  showResolvedModelBadge: true
  enableEffort: true
  enableLsp: true
"""


def check_or_install_config_disabled_providers(config_path: str, check: bool) -> tuple[bool, str]:
    """Verify ~/.omp/agent/config.yml disables agents-md and cursor for this house."""
    rendered_default = DEFAULT_CONFIG_YML.replace("__HOUSE_TILDE__", HOUSE_TILDE)
    if not os.path.exists(config_path):
        if check:
            return False, "config.yml missing"
        os.makedirs(os.path.dirname(config_path), exist_ok=True)
        with open(config_path, "w", encoding="utf-8", newline="\n") as f:
            f.write(rendered_default)
        return True, "created"
    with open(config_path, "r", encoding="utf-8") as f:
        text = f.read()
    has_house_scope = HOUSE_REL in text or HOUSE_TILDE in text
    has_agents_md = "agents-md" in text
    has_cursor = "cursor" in text
    if has_house_scope and has_agents_md and has_cursor:
        return True, "ok"
    if check:
        return False, f"missing disabledProviders scope for {HOUSE_TILDE} (agents-md, cursor)"
    entry_block = f"  - path: {HOUSE_TILDE}\n    providers:\n      - agents-md\n      - cursor\n      - vscode\n"
    if "disabledProviders:" in text:
        text = text.replace("disabledProviders:\n", "disabledProviders:\n" + entry_block, 1)
    else:
        if not text.endswith("\n"):
            text += "\n"
        text += "disabledProviders:\n  - ollama\n  - lm-studio\n  - llama.cpp\n" + entry_block
    with open(config_path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    return True, "updated"


def find_omp_bin() -> str | None:
    cand = shutil.which("omp") or shutil.which("omp.cmd") or shutil.which("omp.exe")
    if cand:
        return cand
    if WIN:
        local_app = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        p = os.path.join(local_app, "Tern", "omp", "bin", "omp.exe")
        if os.path.exists(p):
            return p
    return None


def main():
    check = "--check" in sys.argv
    if check and not find_omp_bin() and not os.path.exists(OMP_HOME):
        print("  SKIP          OMP not installed on this seat.")
        sys.exit(0)
    bad = 0
    for src, dst in build_static_links():
        state = check_link(src, dst) if check else install_link(src, dst)
        if state not in ("ok", "linked", "copied"):
            bad += 1
        print(f"  {state:13} {dst}")

    for state, dst in check_or_install_agents(check):
        if state not in ("ok", "derived"):
            bad += 1
        print(f"  {state:13} {dst}")

    config_path = os.path.join(OMP_AGENT_DIR, "config.yml")
    cfg_ok, cfg_msg = check_or_install_config_disabled_providers(config_path, check)
    if not cfg_ok:
        bad += 1
    print(f"  {'ok' if cfg_ok else 'DRIFTED':13} {config_path} ({cfg_msg})")
    if check:
        print("DRIFT — run scripts/omp/install-seat.py" if bad else "Clean — OMP seat matches the tree.")
        sys.exit(1 if bad else 0)
    print(f"installed -> {OMP_AGENT_DIR}  ({'copies (Windows)' if WIN else 'symlinks + derived agents'})")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
