#!/usr/bin/env python3
"""Install (or check) the house Antigravity CLI (`agy`) seat on ANY chassis.

The house rides agy through one workspace plugin, declared in the tracked
`.agents/plugins.json`: `scripts/antigravity/plugins/house/` (the hooks
into `hooks_adapter.py`, the house MCP servers). The house skills are declared
in the tracked `.agents/skills.json`, which names `.claude/skills` itself: agy
does not follow the directory junctions in `.agents/skills/` (measured on
1.5.5; it follows symbolic links). Everything in the tree needs no install.
This script owns what is per seat or derived:

  - the plugin's subagents, derived from `scripts/claude-code/agents/*.md`
    (the one canonical set; never edit the derived copies);
  - the plugin's `mcp_config.json`, which names exactly the servers of the
    root `.mcp.json`;
  - the house skills that are links to another tree (agy skips a workspace
    entry that leaves the repository), declared by absolute path in the seat's
    `~/.gemini/config/skills.json`, so they are offered in every workspace on
    the seat;
  - this house in `trustedWorkspaces` of `~/.gemini/antigravity-cli/settings.json`;
  - a Python that the plugin's hook commands can start.

The Tern registration of the ACP adapter (`tern acp antigravity`) belongs to
`scripts/tern/install-seat.py`.

Usage:  python3 scripts/antigravity/install-seat.py [--check]
Exit 1 from --check means the live seat lags the tree.
"""
import json
import os
import re
import shutil
import sys

HOUSE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WIN = os.name == "nt"
PLUGIN_DIR = os.path.join(HOUSE, "scripts", "antigravity", "plugins", "house")
PLUGINS_JSON = os.path.join(HOUSE, ".agents", "plugins.json")
PLUGINS_ENTRY = "scripts/antigravity/plugins"
SKILLS_JSON = os.path.join(HOUSE, ".agents", "skills.json")
SKILLS_ENTRY = ".claude/skills"
SKILLS_DIR = os.path.join(HOUSE, ".claude", "skills")
GLOBAL_SKILLS_JSON = os.path.join(os.path.expanduser("~"), ".gemini", "config", "skills.json")
CC_AGENTS_DIR = os.path.join(HOUSE, "scripts", "claude-code", "agents")
AGY_HOME = os.path.join(os.path.expanduser("~"), ".gemini", "antigravity-cli")

# Claude Code tool grants -> agy's native tools (agy's own migration guide, the
# builtin `migrate-agent-settings` skill). A grant with no equivalent is dropped.
TOOL_MAP = {
    "Read": ["read_file"], "Glob": ["read_file"], "Grep": ["read_file"],
    "Edit": ["edit_file"], "MultiEdit": ["edit_file"], "Write": ["write_file"],
    "Bash": ["run_command", "manage_task"],
    "WebSearch": ["search_web"], "WebFetch": ["search_web"],
}
ALL_TOOLS = ["read_file", "edit_file", "write_file", "run_command", "manage_task", "search_web"]
# Names agy reserves for its own agents.
RESERVED_AGENT_NAMES = {"self", "browser", "research", "deepagent", "review-agent"}


def find_agy():
    cand = shutil.which("agy")
    if cand:
        return cand
    paths = []
    if WIN:
        local = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        paths.append(os.path.join(local, "agy", "bin", "agy.exe"))
    paths += [os.path.expanduser("~/.local/bin/agy"), "/usr/local/bin/agy", "/opt/homebrew/bin/agy"]
    return next((p for p in paths if os.path.isfile(p)), None)


def read_text(path):
    with open(path, "r", encoding="utf-8") as f:
        return f.read()


def write_text(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def derive_agy_agent(raw: str, fallback_name: str) -> str:
    """A Claude Code subagent definition as an agy plugin agent: the body stays the system prompt."""
    m = re.match(r"^---\n(.*?)\n---\n?(.*)$", raw.replace("\r\n", "\n"), re.S)
    front, body = (m.group(1), m.group(2)) if m else ("", raw)
    fields = {}
    for line in front.split("\n"):
        fm = re.match(r"^([A-Za-z_-]+):\s*(.*)$", line)
        if fm:
            fields[fm.group(1)] = fm.group(2).strip()
    name = fields.get("name") or fallback_name
    if name in RESERVED_AGENT_NAMES:
        name = f"house-{name}"
    description = fields.get("description") or body.strip().split("\n", 1)[0]
    grants = [g.strip() for g in fields.get("tools", "").split(",") if g.strip()]
    tools = []
    for grant in grants:
        for tool in TOOL_MAP.get(grant, []):
            if tool not in tools:
                tools.append(tool)
    if not grants:
        tools = list(ALL_TOOLS)
    out = [
        "---",
        f"name: {name}",
        f"description: {json.dumps(description, ensure_ascii=False)}",
        "subagent: true",
        "mainAgent: false",
        f"tools: [{', '.join(tools)}]",
        "---",
        "",
    ]
    return "\n".join(out) + body.lstrip("\n")


def check_or_install_agents(check: bool):
    results = []
    dst_dir = os.path.join(PLUGIN_DIR, "agents")
    wanted = {}
    if os.path.isdir(CC_AGENTS_DIR):
        for fname in sorted(os.listdir(CC_AGENTS_DIR)):
            if fname.endswith(".md"):
                wanted[fname] = derive_agy_agent(read_text(os.path.join(CC_AGENTS_DIR, fname)), fname[:-3])
    for fname, text in wanted.items():
        dst = os.path.join(dst_dir, fname)
        current = read_text(dst).replace("\r\n", "\n") if os.path.isfile(dst) else None
        if current == text:
            results.append(("ok", dst))
        elif check:
            results.append(("MISSING" if current is None else "DRIFTED", dst))
        else:
            write_text(dst, text)
            results.append(("derived", dst))
    if os.path.isdir(dst_dir):
        for fname in sorted(os.listdir(dst_dir)):
            if fname.endswith(".md") and fname not in wanted:
                dst = os.path.join(dst_dir, fname)
                if check:
                    results.append(("STALE", dst))
                else:
                    os.remove(dst)
                    results.append(("removed", dst))
    return results


def check_or_install_entry(path_json: str, entry: str, check: bool):
    """A tracked `.agents/*.json` declaration names `entry` (a path relative to the repository root)."""
    data = {}
    if os.path.isfile(path_json):
        try:
            data = json.loads(read_text(path_json))
        except ValueError:
            if check:
                return "INVALID-JSON", path_json
            data = {}
    entries = data.get("entries") if isinstance(data.get("entries"), list) else []
    if any(isinstance(e, dict) and str(e.get("path", "")).replace("\\", "/").strip("/") == entry for e in entries):
        return "ok", path_json
    if check:
        return "MISSING-ENTRY", path_json
    data["entries"] = entries + [{"path": entry}]
    write_text(path_json, json.dumps(data, indent=2) + "\n")
    return "updated", path_json


def outside_skill_entries() -> list[dict]:
    """One entry per directory outside this repository that a house skill links to. agy takes an
    absolute path there; it does not expand `~` on Windows."""
    root = os.path.normcase(os.path.realpath(HOUSE))
    by_parent: dict[str, list[str]] = {}
    if os.path.isdir(SKILLS_DIR):
        for name in sorted(os.listdir(SKILLS_DIR)):
            target = os.path.realpath(os.path.join(SKILLS_DIR, name))
            inside = os.path.normcase(target) == root or os.path.normcase(target).startswith(root + os.sep)
            if inside or not os.path.isfile(os.path.join(target, "SKILL.md")):
                continue
            by_parent.setdefault(os.path.dirname(target).replace("\\", "/"), []).append(os.path.basename(target))
    return [{"path": parent, "include_only": sorted(names)} for parent, names in sorted(by_parent.items())]


def check_or_install_global_skills(check: bool):
    wanted = outside_skill_entries()
    if not wanted and not os.path.isfile(GLOBAL_SKILLS_JSON):
        return "ok", GLOBAL_SKILLS_JSON
    data = {}
    if os.path.isfile(GLOBAL_SKILLS_JSON):
        try:
            data = json.loads(read_text(GLOBAL_SKILLS_JSON))
        except ValueError:
            return "INVALID-JSON", GLOBAL_SKILLS_JSON
    entries = data.get("entries") if isinstance(data.get("entries"), list) else []

    def same_path(entry, path):
        return isinstance(entry, dict) and os.path.normcase(str(entry.get("path", "")).replace("\\", "/").rstrip("/")) == os.path.normcase(path)

    if all(any(same_path(e, w["path"]) and e.get("include_only") == w["include_only"] for e in entries) for w in wanted):
        return "ok", GLOBAL_SKILLS_JSON
    if check:
        return "DRIFTED", GLOBAL_SKILLS_JSON
    # only the entries for these directories are this script's; any other entry is left as it stands
    data["entries"] = [e for e in entries if not any(same_path(e, w["path"]) for w in wanted)] + wanted
    write_text(GLOBAL_SKILLS_JSON, json.dumps(data, indent=2) + "\n")
    return "updated", GLOBAL_SKILLS_JSON


def check_or_install_mcp_config(check: bool):
    """The plugin names the servers of the root .mcp.json, each started through mcp.mjs."""
    dst = os.path.join(PLUGIN_DIR, "mcp_config.json")
    try:
        servers = list((json.loads(read_text(os.path.join(HOUSE, ".mcp.json"))).get("mcpServers") or {}).keys())
    except (OSError, ValueError):
        return "NO-.mcp.json", dst
    wanted = {"mcpServers": {name: {"command": "node", "args": ["mcp.mjs", name]} for name in servers}}
    try:
        current = json.loads(read_text(dst))
    except (OSError, ValueError):
        current = None
    if current == wanted:
        return "ok", dst
    if check:
        return "DRIFTED", dst
    write_text(dst, json.dumps(wanted, indent=2) + "\n")
    return "updated", dst


def check_or_install_trust(check: bool):
    path = os.path.join(AGY_HOME, "settings.json")
    data = {}
    if os.path.isfile(path):
        try:
            data = json.loads(read_text(path))
        except ValueError:
            return "INVALID-JSON", path
    trusted = data.get("trustedWorkspaces") if isinstance(data.get("trustedWorkspaces"), list) else []
    here = os.path.normcase(os.path.realpath(HOUSE))
    if any(isinstance(t, str) and os.path.normcase(os.path.realpath(t)) == here for t in trusted):
        return "ok", path
    if check:
        return "UNTRUSTED", path
    data["trustedWorkspaces"] = trusted + [HOUSE]
    write_text(path, json.dumps(data, indent=2) + "\n")
    return "updated", path


def check_python():
    """The hook commands run `python3 ... || python ...`; one of the two has to start."""
    for name in (("python", "python3") if WIN else ("python3", "python")):
        found = shutil.which(name)
        # the Windows Store alias answers to `python3` and starts nothing
        if found and "WindowsApps" not in found:
            return "ok", f"hook interpreter: {found}"
    return "NO-PYTHON", "neither `python` nor `python3` is on PATH for the plugin's hook commands"


def main():
    check = "--check" in sys.argv
    if not find_agy() and not os.path.isdir(AGY_HOME):
        print("  SKIP          Antigravity CLI not installed on this seat.")
        sys.exit(0)

    results = [
        check_or_install_entry(PLUGINS_JSON, PLUGINS_ENTRY, check),
        check_or_install_entry(SKILLS_JSON, SKILLS_ENTRY, check),
        check_or_install_global_skills(check),
        check_or_install_mcp_config(check),
    ]
    results += check_or_install_agents(check)
    results += [check_or_install_trust(check), check_python()]
    for required in ("plugin.json", "hooks.json", "mcp.mjs"):
        path = os.path.join(PLUGIN_DIR, required)
        results.append(("ok" if os.path.isfile(path) else "MISSING", path))

    good = ("ok", "derived", "updated", "removed")
    bad = 0
    for state, path in results:
        if state not in good:
            bad += 1
        print(f"  {state:13} {path}")
    if check:
        print("DRIFT — run scripts/antigravity/install-seat.py" if bad else "Clean — Antigravity seat matches the tree.")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
