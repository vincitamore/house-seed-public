#!/usr/bin/env python3
"""Read Antigravity /swarm state from disk for the Tern `agy-swarm` plugin.

Scans `<brain>/<swarm_id>/.system_generated/swarm/{swarm,members,plan}.json`
and `board.jsonl`, plus each worker's `transcript.jsonl` tail when inspected.
Read-only: never writes or mutates any Antigravity file.

Usage:
  python3 reader.py status
  python3 reader.py list
  python3 reader.py view [--swarm <id>] [--worker <name>] [--tail <N>]
  python3 reader.py --check
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

MENTION_RE = re.compile(r"(?:^|[\s(])@([a-z0-9][a-z0-9_-]{0,31})\b")
SCREENSHOT_RE = re.compile(r"^\s*Screenshot:\s*(.+?)\s*\|\s*(.+?)\s*$", re.M)
STATE_ORDER = {"working": 0, "waiting": 1, "stopped": 2, "killed": 3}
TRANSCRIPT_TAIL_BYTES = 256 * 1024


def brain_dir() -> Path:
    env_brain = os.environ.get("AGY_BRAIN_DIR")
    if env_brain:
        return Path(env_brain).expanduser()
    env_app = os.environ.get("AGY_APP_DATA_DIR")
    if env_app:
        return Path(env_app).expanduser() / "brain"
    return Path.home() / ".gemini" / "antigravity-cli" / "brain"


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def iso_from_mtime(ts: float) -> str:
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def classify_member(raw: dict[str, Any]) -> str:
    phase = str(raw.get("phase") or "").upper()
    wake = str(raw.get("wake_mode") or "").lower()
    if raw.get("killed") is True or phase == "KILLED":
        return "killed"
    if phase == "RUNNING":
        return "working" if wake == "working" else "waiting"
    if phase == "WAITING":
        return "waiting"
    return "stopped"


def short_model(model: str) -> str:
    if not model:
        return ""
    m = model.strip()
    m = re.sub(r"^gemini-", "g", m)
    m = re.sub(r"^claude-", "c-", m)
    return m


def read_board_posts(board_path: Path) -> list[dict[str, Any]]:
    if not board_path.is_file():
        return []
    posts: list[dict[str, Any]] = []
    try:
        raw_lines = board_path.read_text(encoding="utf-8", errors="replace").splitlines()
    except OSError:
        return []
    for line in raw_lines:
        s = line.strip()
        if not s:
            continue
        try:
            obj = json.loads(s)
        except ValueError:
            continue
        if not isinstance(obj, dict):
            continue
        text = str(obj.get("text") or "")
        mentions = sorted(set(MENTION_RE.findall(text)))
        posts.append({
            "seq": int(obj.get("seq") or 0),
            "agent": str(obj.get("agent") or ""),
            "text": text,
            "time": str(obj.get("time") or ""),
            "kind": str(obj.get("kind") or ""),
            "mentions": mentions,
        })
    return posts


def count_board_lines(board_path: Path) -> tuple[int, str]:
    if not board_path.is_file():
        return 0, ""
    count = 0
    last_time = ""
    try:
        with open(board_path, "r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                s = line.strip()
                if not s:
                    continue
                try:
                    obj = json.loads(s)
                except ValueError:
                    continue
                if not isinstance(obj, dict):
                    continue
                count += 1
                if obj.get("time"):
                    last_time = str(obj["time"])
    except OSError:
        return 0, ""
    return count, last_time


def swarm_mtime(swarm_dir: Path) -> float:
    latest = 0.0
    for name in ("board.jsonl", "members.json", "plan.json", "swarm.json"):
        p = swarm_dir / name
        try:
            st = p.stat()
            if st.st_mtime > latest:
                latest = st.st_mtime
        except OSError:
            pass
    return latest


def discover_swarms(root: Path) -> list[dict[str, Any]]:
    if not root.is_dir():
        return []
    out: list[dict[str, Any]] = []
    try:
        entries = list(root.iterdir())
    except OSError:
        return []
    for conv_dir in entries:
        if not conv_dir.is_dir():
            continue
        sdir = conv_dir / ".system_generated" / "swarm"
        sjson = sdir / "swarm.json"
        if not sjson.is_file():
            continue
        meta = read_json(sjson)
        if not isinstance(meta, dict):
            meta = {}
        members_doc = read_json(sdir / "members.json")
        if not isinstance(members_doc, dict):
            members_doc = {}
        plan_doc = read_json(sdir / "plan.json")
        if not isinstance(plan_doc, dict):
            plan_doc = {}

        members_map = members_doc.get("members")
        if not isinstance(members_map, dict):
            members_map = {}

        counts = {"working": 0, "waiting": 0, "stopped": 0, "killed": 0}
        for raw_m in members_map.values():
            if isinstance(raw_m, dict):
                counts[classify_member(raw_m)] += 1

        posts_count, last_post_time = count_board_lines(sdir / "board.jsonl")
        mtime = swarm_mtime(sdir)
        goal = plan_doc.get("goal") if isinstance(plan_doc.get("goal"), dict) else {}
        swarm_id = str(meta.get("swarm_id") or conv_dir.name)
        title = str(members_doc.get("title") or goal.get("title") or swarm_id[:8])
        active = (counts["working"] + counts["waiting"]) > 0

        out.append({
            "id": swarm_id,
            "dir": str(conv_dir),
            "title": title,
            "goal_title": str(goal.get("title") or ""),
            "goal_line": str(goal.get("line") or ""),
            "created_at": str(meta.get("created_at") or ""),
            "updated_at": iso_from_mtime(mtime) if mtime > 0 else str(meta.get("created_at") or ""),
            "updated_ts": mtime,
            "last_post_time": last_post_time,
            "active": active,
            "total_members": sum(counts.values()),
            "live_members": counts["working"] + counts["waiting"] + counts["stopped"],
            "working": counts["working"],
            "waiting": counts["waiting"],
            "stopped": counts["stopped"],
            "killed": counts["killed"],
            "posts": posts_count,
        })

    out.sort(key=lambda s: (0 if s["active"] else 1, -s["updated_ts"], s["id"]))
    return out


def extract_screenshots(posts: list[dict[str, Any]], root: Path) -> list[dict[str, Any]]:
    root_resolved = root.resolve()
    shots: list[dict[str, Any]] = []
    seen: set[tuple[int, str]] = set()
    for p in posts:
        for m in SCREENSHOT_RE.finditer(p["text"]):
            raw_path = m.group(1).strip().strip("`")
            caption = m.group(2).strip()
            key = (p["seq"], raw_path)
            if key in seen:
                continue
            seen.add(key)
            cand = Path(raw_path).expanduser()
            exists = False
            inside_brain = False
            try:
                resolved = cand.resolve()
                inside_brain = str(resolved).startswith(str(root_resolved) + os.sep)
                exists = resolved.is_file()
            except OSError:
                pass
            shots.append({
                "seq": p["seq"],
                "agent": p["agent"],
                "time": p["time"],
                "path": raw_path,
                "caption": caption,
                "exists": exists,
                "inside_brain": inside_brain,
            })
    return shots


def summarize_tool_call(tc: dict[str, Any]) -> str:
    name = str(tc.get("name") or "tool")
    args = tc.get("args") if isinstance(tc.get("args"), dict) else {}
    for key in ("toolSummary", "CommandLine", "Path", "action", "query", "Recipient", "Role"):
        val = args.get(key)
        if isinstance(val, str) and val.strip():
            s = val.strip().replace("\n", " ")
            if len(s) > 72:
                s = s[:69] + "..."
            return f"{name}({s})"
    return name


def read_transcript_tail(root: Path, conv_id: str, limit: int) -> list[dict[str, Any]]:
    if not conv_id or not re.fullmatch(r"[0-9A-Za-z-]{8,80}", conv_id):
        return []
    logs = root / conv_id / ".system_generated" / "logs"
    path = logs / "transcript.jsonl"
    if not path.is_file():
        path = logs / "transcript_full.jsonl"
    if not path.is_file():
        return []
    try:
        size = path.stat().st_size
        with open(path, "rb") as fh:
            if size > TRANSCRIPT_TAIL_BYTES:
                fh.seek(size - TRANSCRIPT_TAIL_BYTES)
                fh.readline()  # discard partial first line
            raw_lines = fh.read().decode("utf-8", errors="replace").splitlines()
    except OSError:
        return []

    steps: list[dict[str, Any]] = []
    for line in raw_lines:
        s = line.strip()
        if not s:
            continue
        try:
            obj = json.loads(s)
        except ValueError:
            continue
        if not isinstance(obj, dict):
            continue
        stype = str(obj.get("type") or "")
        status = str(obj.get("status") or "")
        created = str(obj.get("created_at") or "")
        content = obj.get("content")
        text = content.strip() if isinstance(content, str) else ""
        if len(text) > 360:
            text = text[:357] + "..."
        tool_calls_raw = obj.get("tool_calls")
        tools: list[str] = []
        if isinstance(tool_calls_raw, list):
            for tc in tool_calls_raw:
                if isinstance(tc, dict):
                    tools.append(summarize_tool_call(tc))
        if not text and not tools and stype not in ("USER_INPUT", "SYSTEM_MESSAGE"):
            continue
        steps.append({
            "index": int(obj.get("step_index") or 0),
            "type": stype,
            "status": status,
            "time": created,
            "tools": tools,
            "text": text,
        })
    return steps[-limit:] if limit > 0 else steps


def build_view(
    root: Path,
    swarm_id: str | None,
    worker_name: str | None,
    tail: int,
    mode: str = "overview",
    board_limit: int = 30,
    board_agent: str | None = None,
    board_order: str = "newest",
) -> dict[str, Any]:
    swarms = discover_swarms(root)
    if not swarms:
        return {
            "ok": True,
            "empty": True,
            "brain_dir": str(root),
            "swarms": [],
        }

    chosen = None
    if swarm_id:
        for s in swarms:
            if s["id"] == swarm_id or s["id"].startswith(swarm_id):
                chosen = s
                break
    if chosen is None:
        chosen = swarms[0]

    sdir = Path(chosen["dir"]) / ".system_generated" / "swarm"
    members_doc = read_json(sdir / "members.json")
    if not isinstance(members_doc, dict):
        members_doc = {}
    plan_doc = read_json(sdir / "plan.json")
    if not isinstance(plan_doc, dict):
        plan_doc = {}
    posts = read_board_posts(sdir / "board.jsonl")
    screenshots = extract_screenshots(posts, root)

    tasks_map = plan_doc.get("tasks") if isinstance(plan_doc.get("tasks"), dict) else {}
    threads_raw = plan_doc.get("threads") if isinstance(plan_doc.get("threads"), list) else []
    goal_raw = plan_doc.get("goal") if isinstance(plan_doc.get("goal"), dict) else {}

    post_counts: dict[str, int] = {}
    last_post_by: dict[str, dict[str, Any]] = {}
    briefs_by: dict[str, dict[str, Any]] = {}
    for p in posts:
        ag = p["agent"]
        post_counts[ag] = post_counts.get(ag, 0) + 1
        last_post_by[ag] = p
        if p["kind"] == "brief":
            for target in p["mentions"]:
                briefs_by[target] = p

    members_map = members_doc.get("members") if isinstance(members_doc.get("members"), dict) else {}
    members: list[dict[str, Any]] = []
    for name, raw in members_map.items():
        if not isinstance(raw, dict):
            continue
        state = classify_member(raw)
        ws = str(raw.get("workspace") or "")
        ws_exists = bool(ws and os.path.isdir(ws))
        lp = last_post_by.get(name)
        members.append({
            "name": name,
            "role": str(raw.get("role") or "worker"),
            "state": state,
            "phase": str(raw.get("phase") or ""),
            "wake_mode": str(raw.get("wake_mode") or ""),
            "model": str(raw.get("model") or raw.get("applied_model") or raw.get("desired_model") or ""),
            "model_short": short_model(str(raw.get("model") or raw.get("applied_model") or raw.get("desired_model") or "")),
            "workspace_mode": str(raw.get("workspace_mode") or "inherit"),
            "workspace": ws,
            "workspace_exists": ws_exists,
            "conversation_id": str(raw.get("conversation_id") or ""),
            "last_read_seq": int(raw.get("last_read_seq") or 0),
            "post_count": post_counts.get(name, 0),
            "last_post_seq": lp["seq"] if lp else 0,
            "last_post_time": lp["time"] if lp else "",
            "task": str(tasks_map.get(name) or ""),
        })

    members.sort(key=lambda m: (
        0 if m["role"] == "coordinator" else 1,
        STATE_ORDER.get(m["state"], 9),
        m["name"],
    ))

    threads: list[dict[str, Any]] = []
    for th in threads_raw:
        if not isinstance(th, dict):
            continue
        t_tasks = [str(x) for x in (th.get("tasks") or []) if isinstance(x, str)]
        threads.append({
            "id": str(th.get("id") or ""),
            "title": str(th.get("title") or ""),
            "goal": str(th.get("goal") or ""),
            "tasks": t_tasks,
        })

    worker_detail = None
    member_by_name = {m["name"]: m for m in members}
    if worker_name and worker_name in member_by_name:
        wm = member_by_name[worker_name]
        w_posts = [p for p in posts if p["agent"] == worker_name or worker_name in p["mentions"]]
        worker_detail = {
            "member": wm,
            "brief": briefs_by.get(worker_name),
            "recent_posts": list(reversed(w_posts[-15:])),
            "transcript": read_transcript_tail(root, wm["conversation_id"], tail),
        }

    if mode == "board":
        if board_agent:
            if board_agent == "__live__":
                live_names = {m["name"] for m in members if m["state"] != "killed"}
                filtered = [p for p in posts if p["agent"] in live_names]
            else:
                filtered = [p for p in posts if p["agent"] == board_agent or board_agent in p["mentions"]]
        else:
            filtered = posts
        filtered_total = len(filtered)
        if board_order == "oldest":
            window_posts = filtered[:board_limit] if board_limit > 0 else filtered
        else:
            window_posts = list(reversed(filtered[-board_limit:])) if board_limit > 0 else list(reversed(filtered))
    elif mode == "overview":
        filtered_total = len(posts)
        window_posts = list(reversed(posts[-5:]))
    else:
        filtered_total = len(posts)
        window_posts = []

    return {
        "ok": True,
        "empty": False,
        "brain_dir": str(root),
        "swarm": chosen,
        "swarms": swarms,
        "plan": {
            "goal": {
                "title": str(goal_raw.get("title") or ""),
                "line": str(goal_raw.get("line") or ""),
            },
            "tasks": {str(k): str(v) for k, v in tasks_map.items()},
            "threads": threads,
        },
        "counts": {
            "total": len(members),
            "live": chosen["live_members"],
            "working": chosen["working"],
            "waiting": chosen["waiting"],
            "stopped": chosen["stopped"],
            "killed": chosen["killed"],
            "posts": len(posts),
            "filtered_posts": filtered_total,
            "screenshots": len(screenshots),
        },
        "members": members,
        "posts": window_posts,
        "screenshots": screenshots,
        "worker_detail": worker_detail,
    }


def build_status(root: Path) -> dict[str, Any]:
    swarms = discover_swarms(root)
    if not swarms:
        return {"ok": True, "has_swarm": False, "swarm_count": 0}
    top = swarms[0]
    return {
        "ok": True,
        "has_swarm": True,
        "swarm_count": len(swarms),
        "active_count": sum(1 for s in swarms if s["active"]),
        "swarm_id": top["id"],
        "title": top["title"],
        "active": top["active"],
        "working": top["working"],
        "waiting": top["waiting"],
        "stopped": top["stopped"],
        "killed": top["killed"],
        "posts": top["posts"],
        "updated_at": top["updated_at"],
    }


def run_check() -> int:
    ok = True

    def expect(label: str, cond: bool, got: Any = None) -> None:
        nonlocal ok
        ok = ok and bool(cond)
        tail = "" if cond else f": {got!r}"
        print(f"{'OK  ' if cond else 'FAIL'} {label}{tail}")

    with tempfile.TemporaryDirectory(prefix="agy-swarm-reader-") as tmp:
        root = Path(tmp)
        sid = "11111111-2222-3333-4444-555555555555"
        wid = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"
        sdir = root / sid / ".system_generated" / "swarm"
        sdir.mkdir(parents=True)
        (sdir / "swarm.json").write_text(json.dumps({
            "version": 1, "backend": "local", "swarm_id": sid, "created_at": "2026-12-10T01:00:00Z"
        }), encoding="utf-8")
        (sdir / "members.json").write_text(json.dumps({
            "title": "Test Campaign",
            "members": {
                "coordinator": {"conversation_id": sid, "role": "coordinator", "phase": "RUNNING", "wake_mode": "mentions", "model": "gemini-4-neon-high", "killed": False},
                "worker-a": {"conversation_id": wid, "role": "worker", "phase": "RUNNING", "wake_mode": "working", "model": "gemini-4-neon-high", "workspace_mode": "share", "workspace": tmp, "killed": False},
                "old-worker": {"conversation_id": "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb", "role": "worker", "phase": "KILLED", "wake_mode": "working", "model": "gemini-4-neon-high", "killed": True},
            },
        }), encoding="utf-8")
        (sdir / "plan.json").write_text(json.dumps({
            "goal": {"title": "Ship feature", "line": "Build and verify."},
            "tasks": {"worker-a": "Implement core"},
            "threads": [{"id": "t1", "title": "Core", "goal": "Core works", "tasks": ["worker-a"]}],
        }), encoding="utf-8")
        shot = root / wid / "step1.png"
        shot.parent.mkdir(parents=True)
        shot.write_bytes(b"PNG")
        board_lines = [
            json.dumps({"seq": 1, "agent": "coordinator", "text": "@worker-a Build it.", "time": "2026-12-10 01:00:01", "kind": "brief"}),
            json.dumps({"seq": 2, "agent": "worker-a", "text": f"@coordinator Done.\nScreenshot: {shot} | Initial render", "time": "2026-12-10 01:01:00", "kind": "post"}),
            "{partial json mid-write",
        ]
        (sdir / "board.jsonl").write_text("\n".join(board_lines) + "\n", encoding="utf-8")
        tlog = root / wid / ".system_generated" / "logs" / "transcript.jsonl"
        tlog.parent.mkdir(parents=True)
        tlog.write_text(
            json.dumps({"step_index": 1, "type": "PLANNER_RESPONSE", "status": "DONE", "created_at": "2026-12-10T01:00:10Z", "content": "Working on core", "tool_calls": [{"name": "read_file", "args": {"Path": "/x/a.py"}}]}) + "\n",
            encoding="utf-8",
        )

        st = build_status(root)
        expect("status reports active counts", st["has_swarm"] and st["working"] == 1 and st["waiting"] == 1 and st["killed"] == 1 and st["posts"] == 2, st)

        v = build_view(root, sid, "worker-a", 10, mode="board", board_limit=30)
        expect("view skips partial JSONL line cleanly", len(v["posts"]) == 2 and v["counts"]["posts"] == 2, v["counts"])
        expect("member states classified and ordered", [m["name"] for m in v["members"]] == ["coordinator", "worker-a", "old-worker"], v["members"])
        expect("member states match", [m["state"] for m in v["members"]] == ["waiting", "working", "killed"], v["members"])
        expect("screenshot extracted and validated", len(v["screenshots"]) == 1 and v["screenshots"][0]["exists"] and v["screenshots"][0]["caption"] == "Initial render", v["screenshots"])
        wd = v["worker_detail"]
        expect("worker detail carries brief and transcript", wd is not None and wd["brief"]["seq"] == 1 and len(wd["transcript"]) == 1 and wd["transcript"][0]["tools"] == ["read_file(/x/a.py)"], wd)

        # empty brain
        empty = build_view(root / "missing", None, None, 10)
        expect("missing brain dir returns empty cleanly", empty["ok"] and empty["empty"] is True, empty)

    return 0 if ok else 1


def main() -> int:
    ap = argparse.ArgumentParser(description="Read Antigravity /swarm state for Tern.")
    ap.add_argument("--check", action="store_true", help="Run fixture self-tests.")
    sub = ap.add_subparsers(dest="cmd")
    sub.add_parser("status")
    sub.add_parser("list")
    pv = sub.add_parser("view")
    pv.add_argument("--swarm", default=None)
    pv.add_argument("--worker", default=None)
    pv.add_argument("--tail", type=int, default=25)
    pv.add_argument("--mode", default="overview")
    pv.add_argument("--board-limit", type=int, default=30)
    pv.add_argument("--board-agent", default=None)
    pv.add_argument("--board-order", default="newest")
    args = ap.parse_args()

    if args.check:
        return run_check()

    root = brain_dir()
    if args.cmd == "status":
        out = build_status(root)
    elif args.cmd == "list":
        out = {"ok": True, "brain_dir": str(root), "swarms": discover_swarms(root)}
    elif args.cmd == "view":
        out = build_view(
            root,
            args.swarm,
            args.worker,
            args.tail,
            mode=args.mode,
            board_limit=args.board_limit,
            board_agent=args.board_agent,
            board_order=args.board_order,
        )
    else:
        out = build_status(root)

    sys.stdout.write(json.dumps(out, ensure_ascii=False) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
