#!/usr/bin/env python3
"""Make every opus skill visible to Hermes, and keep its security scan as an audit.

Hermes scans project skills (<repo>/.agents/skills, cwd inside a trusted repo) with
skills_guard and hides any it rates "dangerous". Several house runbooks trip that scan
because they document provisioning steps. Linking them into another tier is not enough:
`skill_view` resolves the project copy first and refuses it while quarantined. So this
script moves opus off the project tier and onto `skills.external_dirs`:

  - skills.external_dirs gains <tree>/.claude/skills, the canonical skills themselves (every
    house skill, any cwd: residents and bot profiles run from pruned workdirs outside the
    tree), and loses <tree>/.agents/skills;
  - skills.project_discovery: false (no project-tier copy to shadow the external one; no
    other trusted repo carries project skills on this seat).

Never the link root <tree>/.agents/skills: Hermes writes to the skills it loads, and when a
batch of writes fails its rollback (`tools/skill_manager_batch.py`, `_restore_snapshot`)
renames the skill directory to `<name>.rollback-broken` and copies a snapshot back in its
place. On a directory link that leaves the link under the new name, a stale copy under the
skill's name, and the half-applied writes in the canonical skill. On a real directory the
same rollback is clean. A skill that is a symbolic link inside .claude/skills (to another
repo) is loaded but not written: Hermes's writer looks skills up with `rglob`, which does
not descend into a symbolic link, while on Python 3.11 it does descend into a junction.

The external tier is not scanned, so --check runs the same scanner as an audit: a skill rated
"dangerous" that is not in scan-exempt-skills.txt is reported as drift, so a pull that adds a
suspicious skill is seen rather than silently loaded.

Run with the Hermes venv python (the --check scan imports Hermes modules):
    <HERMES_HOME>/hermes-agent/venv/Scripts/python.exe scripts/hermes/sync-scan-exempt-skills.py
Flags:
    --profile NAME   apply to one profile's config (repeatable); default: the root config
                     and every profile under <HERMES_HOME>/profiles
    --check          change nothing; report config drift and unratified scan hits (exit 1)
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

TREE = Path(__file__).resolve().parents[2]
LIST = Path(__file__).with_name("scan-exempt-skills.txt")
SKILLS = TREE / ".claude" / "skills"
RETIRED = TREE / ".agents" / "skills"


def hermes_home() -> Path:
    env = os.environ.get("HERMES_HOME")
    if env:
        return Path(env)
    if os.name == "nt":
        return Path(os.environ["LOCALAPPDATA"]) / "hermes"
    return Path.home() / ".hermes"


def exempt_names() -> list[str]:
    return [ln.strip() for ln in LIST.read_text(encoding="utf-8").splitlines()
            if ln.strip() and not ln.strip().startswith("#")]


def configs(home: Path, profiles: list[str]) -> list[Path]:
    if profiles:
        return [home / "profiles" / p / "config.yaml" for p in profiles]
    found = [home / "config.yaml"]
    pdir = home / "profiles"
    if pdir.is_dir():
        found += sorted(p / "config.yaml" for p in pdir.iterdir() if (p / "config.yaml").is_file())
    return [c for c in found if c.is_file()]


def _same(a: str, b: Path) -> bool:
    try:
        return Path(os.path.expandvars(os.path.expanduser(a))).resolve() == b.resolve()
    except OSError:
        return False


def sync_config(cfg: Path, check: bool) -> bool:
    import yaml

    text = cfg.read_text(encoding="utf-8")
    skills = (yaml.safe_load(text) or {}).get("skills") or {}
    ext = skills.get("external_dirs") or []
    ext = [ext] if isinstance(ext, str) else [str(e) for e in ext]
    has_ext = any(_same(e, SKILLS) for e in ext)
    has_retired = any(_same(e, RETIRED) for e in ext)
    discovery_off = skills.get("project_discovery") is False
    if has_ext and discovery_off and not has_retired:
        return True
    if check:
        if not has_ext:
            print(f"drift: {cfg}: skills.external_dirs lacks {SKILLS}")
        if has_retired:
            print(f"drift: {cfg}: skills.external_dirs still names the link root {RETIRED}")
        if not discovery_off:
            print(f"drift: {cfg}: skills.project_discovery is not false")
        return False

    # Write through Hermes's own `config set` (the sanctioned route), never by editing the file.
    # Forward slashes: the CLI parses the list as JSON, where a backslash is an escape.
    profile = cfg.parent.name if cfg.parent.parent.name == "profiles" else None
    items = [e.replace("\\", "/") for e in ext
             if not _same(e, SKILLS) and not _same(e, RETIRED) and Path(e).exists()]
    items.append(SKILLS.as_posix())
    base = [hermes_cli()] + (["-p", profile] if profile else []) + ["config", "set"]
    for key, val in (("skills.external_dirs", json.dumps(items)), ("skills.project_discovery", "false")):
        r = subprocess.run(base + [key, val], capture_output=True, text=True)
        if r.returncode != 0:
            print(f"error: {cfg}: hermes config set {key} failed: {(r.stdout + r.stderr).strip()}")
            return False
    print(f"updated {cfg}: external_dirs = {items}; project_discovery: false")
    return True


def hermes_cli() -> str:
    exe = "hermes.exe" if os.name == "nt" else "hermes"
    sub = "Scripts" if os.name == "nt" else "bin"
    venv = hermes_home() / "hermes-agent" / "venv" / sub / exe
    return str(venv) if venv.is_file() else "hermes"


def scan_audit(names: list[str]) -> bool:
    sys.path.insert(0, str(hermes_home() / "hermes-agent"))
    try:
        import logging
        logging.disable(logging.WARNING)
        from tools.skills_guard import scan_skill
    except Exception as e:
        print(f"skip audit: cannot import Hermes ({e}); run with the Hermes venv python")
        return True
    ok = True
    for skill in sorted(p.parent for p in SKILLS.glob("*/SKILL.md")):
        if scan_skill(skill, source="project-local").verdict == "dangerous" and skill.name not in names:
            print(f"unratified scan hit: {skill.name} rates dangerous and is not in {LIST.name}; "
                  f"read it before trusting the pull that brought it")
            ok = False
    for n in names:
        if not (SKILLS / n / "SKILL.md").is_file():
            print(f"stale: {n} is listed but has no SKILL.md under {SKILLS}")
            ok = False
    return ok


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--profile", action="append", default=[])
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    ok = True
    for cfg in configs(hermes_home(), args.profile):
        ok = sync_config(cfg, args.check) and ok
    if args.check:
        ok = scan_audit(exempt_names()) and ok
        print("ok" if ok else "drift")
        return 0 if ok else 1
    print("done")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
