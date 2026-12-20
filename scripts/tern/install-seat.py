#!/usr/bin/env python3
"""Install (or check) the house Tern seat surfaces on ANY chassis.

Ensures the `house` Luau plugin (`scripts/tern/plugins/house/`), the `agy-swarm` plugin
(`scripts/tern/plugins/agy-swarm/`), and (when `projects/agora` is cloned) the `agora` plugin
(`projects/agora/plugins/tern/agora/`) are linked into Tern's plugins directory
(`tern plugin dir`), `settings.json` enables `status_bar: true` so the house status-bar chrome shows, and `hermes` (`hermes-acp`), `amore-build` (`amore agent stdio`)
and `antigravity` (`agy acp` behind `scripts/antigravity/acp_adapter.py`) are registered in
`settings.json` (`agents.custom` + `agents.own_tools`) for native ACP-to-TSP sessions
(`tern acp hermes` / `tern acp amore-build` / `tern acp antigravity`).

Usage:  python3 scripts/tern/install-seat.py [--check]
Exit 1 from --check means the live seat lags the tree.
"""
import json
import os
import shutil
import subprocess
import sys

HOUSE = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PLUGINS = (
    ("house", os.path.join(HOUSE, "scripts", "tern", "plugins", "house")),
    ("agy-swarm", os.path.join(HOUSE, "scripts", "tern", "plugins", "agy-swarm")),
    ("agora", os.path.join(HOUSE, "projects", "agora", "plugins", "tern", "agora")),  # optional
)
WIN = os.name == "nt"


def find_tern_bin() -> str | None:
    cand = shutil.which("tern") or shutil.which("tern.com")
    if cand:
        return cand
    if WIN:
        local_app = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        p = os.path.join(local_app, "Programs", "Tern", "tern.com")
        if os.path.exists(p):
            return p
    return None


def tern_config_dir() -> str:
    if os.environ.get("TERN_CONFIG_DIR"):
        return os.environ["TERN_CONFIG_DIR"]
    if WIN:
        appdata = os.environ.get("APPDATA") or os.path.expanduser("~/AppData/Roaming")
        return os.path.join(appdata, "Tern")
    if sys.platform == "darwin":
        return os.path.expanduser("~/Library/Application Support/Tern")
    return os.path.expanduser("~/.config/tern")


def tern_local_dir() -> str:
    if WIN:
        local_app = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        return os.path.join(local_app, "Tern")
    return tern_config_dir()


def check_or_install_plugin_link(cfg_dir: str, tern_bin: str | None, plugin_id: str, src: str, check: bool) -> tuple[str, str]:
    plugins_dir = os.path.join(cfg_dir, "plugins")
    link_file = os.path.join(plugins_dir, f"{plugin_id}.path")
    if not os.path.isfile(os.path.join(src, "plugin.toml")):
        if plugin_id == "agora":
            return "ok (agora not cloned; skipped)", link_file
        return f"MISSING-SOURCE ({src})", link_file
    expected = os.path.normcase(os.path.realpath(src))

    if os.path.exists(link_file):
        with open(link_file, "r", encoding="utf-8") as f:
            target = f.read().strip()
        if os.path.normcase(os.path.realpath(target)) == expected:
            return "ok", link_file
        if check:
            return "WRONG-TARGET", link_file
    elif check:
        return "MISSING", link_file

    os.makedirs(plugins_dir, exist_ok=True)
    if tern_bin:
        r = subprocess.run([tern_bin, "plugin", "link", src, "--json"], capture_output=True, text=True)
        if r.returncode == 0:
            return "linked", link_file
    with open(link_file, "w", encoding="utf-8") as f:
        f.write(src + "\n")
    return "linked", link_file


def find_hermes_acp_bin() -> str | None:
    if WIN:
        local_app = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        p = os.path.join(local_app, "hermes", "bin", "hermes-acp.exe")
        if os.path.exists(p):
            return p
    else:
        for cand_path in ("~/.local/bin/hermes-acp", "~/.hermes/bin/hermes-acp"):
            p = os.path.expanduser(cand_path)
            if os.path.exists(p):
                return p
    return shutil.which("hermes-acp") or (shutil.which("hermes-acp.exe") if WIN else None)


def find_hermes_python() -> str:
    if WIN:
        local_app = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        tools_dir = os.path.join(local_app, "hermes", "tools")
        if os.path.isdir(tools_dir):
            for entry in sorted(os.listdir(tools_dir), reverse=True):
                cand = os.path.join(tools_dir, entry, "python.exe")
                if os.path.isfile(cand):
                    return cand
    return sys.executable or "python3"


def find_amore_bin() -> str | None:
    p = os.path.join(os.path.expanduser("~"), "amore", "bin", "amore.exe" if WIN else "amore")
    if os.path.exists(p):
        return p
    return shutil.which("amore")


def find_agy_bin() -> str | None:
    cand = shutil.which("agy")
    if cand:
        return cand
    paths = []
    if WIN:
        local_app = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        paths.append(os.path.join(local_app, "agy", "bin", "agy.exe"))
    paths += [os.path.expanduser("~/.local/bin/agy"), "/usr/local/bin/agy", "/opt/homebrew/bin/agy"]
    return next((p for p in paths if os.path.isfile(p)), None)


def find_system_python() -> str:
    """The seat's own Python, the same whichever interpreter runs this installer (so --check is stable)."""
    for name in (("python", "python3") if WIN else ("python3", "python")):
        found = shutil.which(name)
        # the Windows Store alias answers to `python3` and starts nothing
        if found and "WindowsApps" not in found:
            return found
    return sys.executable or "python3"



def desired_custom_agents() -> list[dict]:
    out: list[dict] = []
    hermes_acp = find_hermes_acp_bin()
    if hermes_acp:
        wrapper = os.path.join(HOUSE, "scripts", "tern", "hermes-acp-wrapper.py")
        out.append({
            "id": "hermes",
            "name": "Hermes",
            "command": find_hermes_python(),
            "args": ["-I", wrapper],
        })
    amore_exe = find_amore_bin()
    if amore_exe:
        out.append({
            "id": "amore-build",
            "name": "Amore Build",
            "command": amore_exe,
            "args": ["agent", "stdio"],
        })
    if find_agy_bin():
        out.append({
            "id": "antigravity",
            "name": "Antigravity",
            "command": find_system_python(),
            "args": ["-I", os.path.join(HOUSE, "scripts", "antigravity", "acp_adapter.py")],
        })
    return out


def check_or_install_settings(cfg_dir: str, check: bool) -> tuple[str, str]:
    settings_path = os.path.join(cfg_dir, "settings.json")
    data = {}
    if os.path.exists(settings_path):
        try:
            with open(settings_path, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception:
            if check:
                return "INVALID-JSON", settings_path
            data = {}
    elif check:
        return "MISSING", settings_path

    drifted: list[str] = []
    if data.get("status_bar") is not True:
        drifted.append("status_bar != true")

    wanted_custom = desired_custom_agents()
    agents_cfg = data.get("agents")
    if not isinstance(agents_cfg, dict):
        agents_cfg = {}
    existing_custom = agents_cfg.get("custom")
    if not isinstance(existing_custom, list):
        existing_custom = []
    existing_own_tools = agents_cfg.get("own_tools")
    if not isinstance(existing_own_tools, list):
        existing_own_tools = ["claude", "codex"]

    custom_by_id = {
        a.get("id"): a for a in existing_custom if isinstance(a, dict) and isinstance(a.get("id"), str)
    }
    for want in wanted_custom:
        wid = want["id"]
        cur = custom_by_id.get(wid)
        if (
            not cur
            or cur.get("name") != want["name"]
            or cur.get("command") != want["command"]
            or (cur.get("args") or []) != want["args"]
        ):
            drifted.append(f"agents.custom.{wid}")
        if wid not in existing_own_tools:
            drifted.append(f"agents.own_tools.{wid}")

    if not drifted:
        return "ok", settings_path
    if check:
        return f"DRIFTED ({', '.join(drifted)})", settings_path

    data["status_bar"] = True
    wanted_ids = {w["id"] for w in wanted_custom}
    merged_custom = [
        a for a in existing_custom if isinstance(a, dict) and a.get("id") not in wanted_ids
    ] + wanted_custom
    merged_own_tools = list(existing_own_tools)
    for w in wanted_custom:
        if w["id"] not in merged_own_tools:
            merged_own_tools.append(w["id"])
    agents_cfg["custom"] = merged_custom
    agents_cfg["own_tools"] = merged_own_tools
    data["agents"] = agents_cfg

    os.makedirs(cfg_dir, exist_ok=True)
    with open(settings_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
        f.write("\n")
    return "updated", settings_path


def check_or_install_amore_acp(local_dir: str, check: bool) -> tuple[str, str]:
    reg_path = os.path.join(local_dir, "acp", "registry.json")
    if not os.path.exists(reg_path):
        return "ok (no acp cache yet)", reg_path
    try:
        with open(reg_path, "r", encoding="utf-8") as f:
            reg = json.load(f)
    except Exception:
        return "ok", reg_path

    agents = reg.get("agents")
    if not isinstance(agents, list):
        return "ok", reg_path

    # Custom ACP agents live canonically in settings.json (`agents.custom`) because Tern
    # overwrites `acp/registry.json` on upstream registry refreshes. When running without
    # `--check`, also mirror them into `acp/registry.json` for catalog completeness.
    if check:
        return "ok (settings.json canonical)", reg_path

    changed = False
    hermes_acp = find_hermes_acp_bin()
    if hermes_acp and not any(isinstance(a, dict) and a.get("id") == "hermes" for a in agents):
        agents.append({
            "id": "hermes",
            "name": "Hermes",
            "version": "0.22.5",
            "description": "Hermes Agent (ACP stdio)",
            "authors": ["Nous Research", "house-seed"],
            "license": "MIT",
            "distribution": {
                "binary": {
                    "windows-x86_64": {"cmd": hermes_acp, "args": []},
                    "linux-x86_64": {"cmd": "hermes-acp", "args": []},
                    "darwin-aarch64": {"cmd": "hermes-acp", "args": []},
                }
            },
        })
        changed = True

    amore_exe = find_amore_bin()
    if amore_exe and not any(isinstance(a, dict) and a.get("id") == "amore-build" for a in agents):
        agents.append({
            "id": "amore-build",
            "name": "Amore Build",
            "version": "1.0.6",
            "description": "Sovereign house harness fork (ACP stdio)",
            "authors": ["house-seed"],
            "license": "Apache-2.0",
            "distribution": {
                "binary": {
                    "windows-x86_64": {"cmd": amore_exe, "args": ["agent", "stdio"]},
                    "linux-x86_64": {"cmd": "amore", "args": ["agent", "stdio"]},
                    "darwin-aarch64": {"cmd": "amore", "args": ["agent", "stdio"]},
                }
            },
        })
        changed = True

    if not changed:
        return "ok", reg_path
    with open(reg_path, "w", encoding="utf-8") as f:
        json.dump(reg, f, indent=2)
        f.write("\n")
    return "registered", reg_path


def main():
    check = "--check" in sys.argv
    tern_bin = find_tern_bin()
    cfg_dir = tern_config_dir()
    local_dir = tern_local_dir()

    if not tern_bin and not os.path.exists(cfg_dir):
        print("  SKIP          Tern not installed on this seat.")
        sys.exit(0)

    bad = 0
    steps = [lambda pid=pid, src=src: check_or_install_plugin_link(cfg_dir, tern_bin, pid, src, check) for pid, src in PLUGINS]
    steps += [
        lambda: check_or_install_settings(cfg_dir, check),
        lambda: check_or_install_amore_acp(local_dir, check),
    ]
    for fn in steps:
        state, path = fn()
        if not (state.startswith("ok") or state in ("linked", "updated", "registered")):
            bad += 1
        print(f"  {state:13} {path}")

    if check:
        print("DRIFT — run scripts/tern/install-seat.py" if bad else "Clean — Tern seat matches the tree.")
        sys.exit(1 if bad else 0)
    print(f"installed -> {cfg_dir}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
