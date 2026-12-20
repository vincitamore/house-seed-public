#!/usr/bin/env python3
"""Antigravity CLI (`agy`) lifecycle hooks for the house.

The `house` plugin (scripts/antigravity/plugins/house/hooks.json)
calls this script for four agy hook events. It maps each agy payload onto the
house hook scripts in scripts/hooks/ and translates their result into agy's
output contract. The hooks fire in every agy mode: the terminal UI, `agy -p`,
and `agy acp` (so also under `tern acp antigravity`).

  --event session-start   Orientation, loaded once per conversation as system
                          messages: the dynamic orientation
                          (session-start-orient.py, HOUSE_HARNESS=antigravity)
                          with the collaboration section of context/voice.md
                          and the behavioral memory index; the principle
                          lattice; the Law; and the part of AGENTS.md past
                          agy's 24,000-byte rule-file cut.
  --event pre-invocation  Before each model call: delivers queued edit advice.
                          At the start of an execution it also runs the
                          mid-session check (user-prompt-context.py), names a
                          changed model's covenant standing, registers the
                          presence of a resumed conversation, and loads the
                          lattice and the Law again after a compaction.
  --event post-tool-use   After write_file / edit_file: post-edit-verify.py and
                          post-edit-skill-lint.py. agy takes no context from
                          this event, so advice is queued for the next
                          pre-invocation.
  --event stop            stop-maintenance-check.py, once per user turn, when
                          the turn ends normally and nothing runs in the
                          background. A block becomes agy's `continue`. Every
                          stop leaves one line, with what was decided and why,
                          in stop.log.jsonl of the state directory.

Measured on agy 1.5.5 (2026-11-10): one system message carries 46 KiB whole
and is cut near 49,000 characters; a rule file is cut at 24,000 bytes; a
subagent is its own conversation and fires every hook, with an empty
`lastUserInput` at SessionStart and a record in its parent's
`.system_generated/subagents/`; `executionNum` counts the stops of one
execution; a compaction is a CHECKPOINT step in the transcript.

A subagent gets no orientation, presence, mid-session check or stop check,
only the edit advice. Outside this house every event is silent. Every failure
is silent too: a hook never breaks a session.

agy sends an ACP client nothing when a hook speaks to the model (measured:
after a `continue` the client receives only the model's next words). So under
the ACP adapter, which sets HOUSE_AGY_ACP, a block also leaves a notice in the
state directory, and the adapter draws it as a card.

  python3 scripts/antigravity/hooks_adapter.py --event stop < payload.json
  python3 scripts/antigravity/hooks_adapter.py --check
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

ORG = Path(__file__).resolve().parents[2]
HOOKS = ORG / "scripts" / "hooks"
HARNESS = "antigravity"
INJECT_CAP = 40_000  # bytes per system message; 46 KiB arrives whole, 66 KiB is cut
RULE_FILE_CAP = 24_000  # bytes of AGENTS.md agy loads as a rule file
STATE_MAX_AGE_DAYS = 30
STOP_LOG_CAP = 200_000  # bytes of stop.log.jsonl; past it the older half goes
SURFACES = (
    ("principle-lattice", "context/principle-lattice.md"),
    ("lex-domus", "context/lex-domus.md"),
)
WRITE_TOOLS = {"write_file": "Write", "edit_file": "Edit"}
TOOL_NAMES = {"read_file": "Read", "run_command": "Bash", "search_web": "WebSearch", **WRITE_TOOLS}
PROMPT_SURFACE = ("SKILL.md", "CLAUDE.md", "MEMORY.md")
_EFFORT_SUFFIX = re.compile(r"-(?:low|medium|high|xhigh|max)$")
_USER_REQUEST = re.compile(r"<USER_REQUEST>\n?(.*?)\n?</USER_REQUEST>", re.S)


def state_dir() -> Path:
    return Path(os.environ.get("HOUSE_AGY_STATE_DIR") or Path.home() / ".house" / "coord" / "antigravity")


def house_env(model=None) -> dict:
    env = dict(os.environ)
    env["HOUSE_HARNESS"] = HARNESS
    env["ORG_ROOT"] = str(ORG)
    env["OPUS_ROOT"] = str(ORG)
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONPATH"] = str(HOOKS) + os.pathsep + env.get("PYTHONPATH", "")
    if model:
        env["HOUSE_MODEL"] = model
    return env


def run_house(script: str, payload: dict, cwd=None, timeout: int = 45, args=(), model=None) -> str:
    try:
        proc = subprocess.run(
            [sys.executable, str(HOOKS / script), *args],
            input=json.dumps(payload),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            cwd=str(cwd or ORG),
            timeout=timeout,
            env=house_env(model),
        )
    except (OSError, subprocess.SubprocessError):
        return ""
    return (proc.stdout or "").strip()


def in_this_house(data: dict) -> bool:
    """True when the session's directory lies in the house this script belongs to."""
    cwd = data.get("cwd") or (data.get("workspacePaths") or [None])[0]
    if not cwd:
        return False
    try:
        here = os.path.normcase(os.path.realpath(str(cwd)))
        root = os.path.normcase(os.path.realpath(str(ORG)))
    except OSError:
        return False
    return here == root or here.startswith(root + os.sep)


def session_cwd(data: dict) -> str:
    cwd = data.get("cwd")
    return str(cwd) if cwd and os.path.isdir(str(cwd)) else str(ORG)


# --- per-conversation state -------------------------------------------------


def _state_path(conv: str, suffix: str = ".json") -> Path:
    safe = "".join(c if c.isalnum() or c in "-_" else "-" for c in str(conv or "unknown"))
    return state_dir() / f"{safe}{suffix}"


def load_state(conv: str) -> dict:
    try:
        return json.loads(_state_path(conv).read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def save_state(conv: str, state: dict) -> None:
    try:
        path = _state_path(conv)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(state), encoding="utf-8")
        os.replace(tmp, path)
    except OSError:
        pass


def prune_state() -> None:
    cutoff = time.time() - STATE_MAX_AGE_DAYS * 86400
    try:
        for p in state_dir().iterdir():
            if p.is_file() and p.stat().st_mtime < cutoff:
                p.unlink()
    except OSError:
        pass


def is_subagent(data: dict, state: dict, at_start: bool = False) -> bool:
    if state.get("sub"):
        return True
    if state.get("main"):
        return False
    if at_start and not (data.get("lastUserInput") or "").strip():
        return True
    # the parent's record of this conversation: <brain>/<parent>/.system_generated/subagents/<conv>.json
    art = data.get("artifactDirectoryPath")
    conv = data.get("conversationId")
    if art and conv:
        try:
            brain = Path(str(art)).parent
            if any(brain.glob(f"*/.system_generated/subagents/{conv}.json")):
                return True
        except OSError:
            pass
    return False


# --- transcript -------------------------------------------------------------


def read_steps(path) -> list[dict]:
    steps = []
    try:
        with open(str(path), encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if line.startswith("{"):
                    try:
                        steps.append(json.loads(line))
                    except ValueError:
                        continue
    except OSError:
        pass
    return steps


def user_text(content) -> str:
    text = content if isinstance(content, str) else ""
    m = _USER_REQUEST.search(text)
    return (m.group(1) if m else text).strip()


def to_house_tool(name: str, args: dict) -> tuple[str, dict]:
    """An agy tool call in the names and argument keys the house hook scripts read."""
    args = args if isinstance(args, dict) else {}
    if name in ("read_file", "write_file", "edit_file"):
        mapped = {"file_path": args.get("Path", "")}
        if name == "write_file":
            mapped["content"] = args.get("Content", "")
        elif name == "edit_file":
            mapped["old_string"] = args.get("Target", "")
            mapped["new_string"] = args.get("Replacement", "")
        return TOOL_NAMES[name], mapped
    if name == "run_command":
        return "Bash", {"command": args.get("CommandLine", "")}
    if name == "search_web":
        return "WebSearch", {"query": args.get("query", "")}
    return name, args


def house_transcript(steps: list[dict]) -> tuple[str, int, str]:
    """(JSONL in the shape stop-maintenance-check.py parses, user turns, last answer)."""
    lines, turns, last_answer = [], 0, ""
    for step in steps:
        kind = step.get("type")
        if kind == "USER_INPUT":
            turns += 1
            lines.append({"type": "user", "message": {"role": "user", "content": user_text(step.get("content"))}})
        elif kind == "PLANNER_RESPONSE":
            blocks = []
            text = step.get("content")
            if isinstance(text, str) and text:
                blocks.append({"type": "text", "text": text})
                last_answer = text
            for call in step.get("tool_calls") or []:
                if isinstance(call, dict):
                    name, mapped = to_house_tool(str(call.get("name") or ""), call.get("args"))
                    blocks.append({"type": "tool_use", "name": name, "input": mapped})
            lines.append({"type": "assistant", "message": {"role": "assistant", "content": blocks}})
        elif kind == "GENERIC":
            lines.append({"type": "user", "message": {"role": "user", "content": [{"type": "tool_result", "content": str(step.get("content") or "")[:2000]}]}})
    return "".join(json.dumps(line, ensure_ascii=False) + "\n" for line in lines), turns, last_answer


# --- orientation ------------------------------------------------------------


def extract_section(path: Path, heading: str) -> str:
    """A level-2 section's body, without its heading."""
    try:
        text = path.read_text(encoding="utf-8")
    except OSError:
        return ""
    m = re.search(r"^" + re.escape(heading) + r"[ \t]*\n(.*?)(?=^## |\Z)", text, re.M | re.S)
    return m.group(1).strip() if m else ""


def split_for_inject(text: str, cap: int = INJECT_CAP) -> list[str]:
    """`text` whole when it fits; else consecutive parts cut at heading lines, then at lines."""
    if len(text.encode("utf-8")) <= cap:
        return [text]
    starts = [0] + [m.start() for m in re.finditer(r"^#{1,4} ", text, re.M) if m.start() > 0]
    blocks = [text[a:b] for a, b in zip(starts, starts[1:] + [len(text)])]
    pieces: list[str] = []
    for block in blocks:
        if len(block.encode("utf-8")) <= cap:
            pieces.append(block)
        else:  # one section larger than the cap: cut it at line ends
            pieces.extend(block.splitlines(keepends=True))
    parts, cur = [], ""
    for piece in pieces:
        if cur and len((cur + piece).encode("utf-8")) > cap:
            parts.append(cur)
            cur = ""
        cur += piece
    if cur:
        parts.append(cur)
    return parts


def wrap(surface: str, rel: str, body: str, part: str = "") -> str:
    head = f'<session-context source="Antigravity SessionStart hook" org="house" surface="{surface}"'
    if rel:
        head += f' file="{rel}"'
    if part:
        head += f' part="{part}"'
    return f"{head}>\n{body.strip()}\n</session-context>"


def system_step(text: str) -> dict:
    return {"systemMessage": {"systemMessage": text}}


def normative_steps() -> list[dict]:
    """The lattice (and the Law when present), each whole."""
    steps = []
    for surface, rel in SURFACES:
        path = ORG / rel
        if surface == "lex-domus" and not path.exists():
            continue  # house planted with --no-law
        try:
            text = path.read_text(encoding="utf-8").strip()
        except OSError as error:
            steps.append(system_step(f"[house] {rel} could not be read ({error}). Read it now, before acting."))
            continue
        parts = split_for_inject(text)
        for i, part in enumerate(parts, 1):
            steps.append(system_step(wrap(surface, rel, part, f"{i}/{len(parts)}" if len(parts) > 1 else "")))
    return steps


def agents_tail() -> str:
    """The part of AGENTS.md past the byte at which agy cuts a rule file (on a line boundary)."""
    try:
        raw = (ORG / "AGENTS.md").read_bytes()
    except OSError:
        return ""
    if len(raw) <= RULE_FILE_CAP:
        return ""
    cut = raw.rfind(b"\n", 0, RULE_FILE_CAP) + 1
    return raw[cut:].decode("utf-8", errors="replace").strip()


def orientation_steps(data: dict) -> list[dict]:
    conv, model = data.get("conversationId"), data.get("modelName")
    steps = []
    if os.environ.get("HOUSE_AGY_CHECK") != "1":  # the fixtures skip the live orientation (it registers presence)
        orient = run_house(
            "session-start-orient.py",
            {"session_id": conv, "model": model, "source": "startup", "cwd": session_cwd(data)},
            cwd=session_cwd(data), timeout=50, model=model,
        )
        if orient:
            steps.append(system_step(orient))
    extra = []
    voice = extract_section(ORG / "context" / "voice.md", "## How to Collaborate")
    if voice:
        extra.append("#### From `context/voice.md`\n\n" + voice)
    memory = extract_section(ORG / "memory" / "claude-code" / "MEMORY.md", "## §1 · Entries")
    if memory:
        extra.append(
            "#### From `memory/claude-code/MEMORY.md` (the house behavioral index; topic files in "
            "`memory/claude-code/`; where an entry names a tool, it names another harness's tool)\n\n" + memory
        )
    if extra:
        for part in split_for_inject("\n\n---\n\n".join(extra)):
            steps.append(system_step(wrap("voice-and-memory", "", part)))
    steps.extend(normative_steps())
    tail = agents_tail()
    if tail:
        note = (
            f"Antigravity loads the root AGENTS.md as a rule file and cuts it at {RULE_FILE_CAP:,} bytes. "
            "The rest of the file follows; read the two as one document."
        )
        for part in split_for_inject(tail, INJECT_CAP - 400):
            steps.append(system_step(wrap("AGENTS.md continuation", "AGENTS.md", note + "\n\n" + part)))
    return steps


# --- events -----------------------------------------------------------------


def handle_session_start(data: dict) -> dict:
    conv = data.get("conversationId")
    prune_state()
    if is_subagent(data, {}, at_start=True):
        save_state(conv, {"sub": True})
        return {}
    steps = orientation_steps(data)
    save_state(conv, {
        "main": True,
        "model": data.get("modelName"),
        "scan": transcript_size(data),
        "oriented": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "pid": harness_pid(),
    })
    return {"injectSteps": steps} if steps else {}


def transcript_size(data: dict) -> int:
    try:
        return os.path.getsize(str(data.get("transcriptPath")))
    except (OSError, TypeError):
        return 0


def harness_pid():
    try:
        sys.path.insert(0, str(HOOKS))
        import coord_presence  # type: ignore

        return coord_presence.find_session_pid()[0]
    except Exception:
        return None


def register_presence(data: dict) -> None:
    try:
        sys.path.insert(0, str(HOOKS))
        import coord_presence  # type: ignore

        coord_presence.start(harness=HARNESS, model=data.get("modelName"), session_id=data.get("conversationId"), cwd=session_cwd(data))
    except Exception:
        pass


def compacted_since(data: dict, state: dict) -> bool:
    """A CHECKPOINT step written to the transcript after the last scan."""
    path = data.get("transcriptPath")
    size = transcript_size(data)
    start = state.get("scan") or 0
    state["scan"] = size
    if not path or size <= start:
        return False
    try:
        with open(str(path), "rb") as fh:
            fh.seek(start)
            chunk = fh.read()
    except OSError:
        return False
    return b'"type":"CHECKPOINT"' in chunk or b'"type": "CHECKPOINT"' in chunk


def advice_path(conv: str) -> Path:
    return _state_path(conv, ".advice.jsonl")


def drain_advice(conv: str) -> list[str]:
    path = advice_path(conv)
    try:
        lines = path.read_text(encoding="utf-8").splitlines()
        path.unlink()
    except OSError:
        return []
    out = []
    for line in lines:
        try:
            out.append(str(json.loads(line)["advice"]))
        except (ValueError, KeyError):
            continue
    return out


def notices_path(conv) -> Path:
    """Where a hook leaves what the ACP adapter is to show the person at the client."""
    return _state_path(conv, ".notices.jsonl")


def leave_notice(conv, title: str, text: str) -> None:
    if not os.environ.get("HOUSE_AGY_ACP"):
        return  # no adapter is there to draw it
    try:
        path = notices_path(conv)
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(json.dumps({"title": title, "text": text}) + "\n")
    except OSError:
        pass


def log_stop(data: dict, verdict: str) -> None:
    try:
        path = state_dir() / "stop.log.jsonl"
        path.parent.mkdir(parents=True, exist_ok=True)
        if path.exists() and path.stat().st_size > STOP_LOG_CAP:
            lines = path.read_text(encoding="utf-8").splitlines()
            path.write_text("\n".join(lines[len(lines) // 2:]) + "\n", encoding="utf-8")
        row = {
            "ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "conv": data.get("conversationId"), "verdict": verdict,
            "reason": data.get("terminationReason"), "execution": data.get("executionNum"), "idle": data.get("fullyIdle"),
        }
        with open(path, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(row) + "\n")
    except OSError:
        pass


def handle_pre_invocation(data: dict) -> dict:
    conv = data.get("conversationId")
    notes = drain_advice(conv)
    steps = [system_step("<post-edit-check>\n" + "\n\n".join(notes) + "\n</post-edit-check>")] if notes else []
    state = load_state(conv)
    if data.get("invocationNum") == 0 and not is_subagent(data, state):
        sections = []
        model = data.get("modelName")
        if state.get("pid") != harness_pid() and os.environ.get("HOUSE_AGY_CHECK") != "1":
            # a conversation resumed in a new process: SessionStart does not fire again
            register_presence(data)
            state["pid"] = harness_pid()
        if model and state.get("model") and _EFFORT_SUFFIX.sub("", model) != _EFFORT_SUFFIX.sub("", state["model"]):
            line = run_house("session-start-orient.py", {"model": model}, cwd=session_cwd(data), timeout=10, args=("--covenant",), model=model)
            if line:
                sections.append(
                    f"The model bearing this session changed from `{state['model']}` to `{model}` after the "
                    f"orientation line was written; this line supersedes it.\n{line}"
                )
        if model:
            state["model"] = model
        if os.environ.get("HOUSE_AGY_CHECK") != "1":
            raw = run_house("user-prompt-context.py", {"prompt": data.get("lastUserInput") or ""}, cwd=session_cwd(data), timeout=20, model=model)
            try:
                context = (json.loads(raw).get("hookSpecificOutput") or {}).get("additionalContext") if raw else None
            except (ValueError, AttributeError):
                context = None
            if context:
                sections.append(str(context))
        if compacted_since(data, state):
            steps.append(system_step(
                "The conversation was compacted. The principle lattice and the Law of the house are loaded "
                "again below, whole; they are the same texts given at the start of the session."
            ))
            steps.extend(normative_steps())
        state["main"] = True
        save_state(conv, state)
        if sections:
            steps.insert(0, system_step(
                '<session-context source="Antigravity PreInvocation hook" org="house">\n' + "\n\n".join(sections) + "\n</session-context>"
            ))
    return {"injectSteps": steps} if steps else {}


def handle_post_tool_use(data: dict) -> dict:
    call = data.get("toolCall") or {}
    name = str(call.get("name") or "")
    if name not in WRITE_TOOLS or data.get("error"):
        return {}
    tool, mapped = to_house_tool(name, call.get("args"))
    file_path = mapped.get("file_path")
    if not file_path:
        return {}
    if not os.path.isabs(file_path):
        file_path = os.path.join(session_cwd(data), file_path)
        mapped["file_path"] = file_path
    payload = {"tool_name": tool, "tool_input": mapped, "cwd": session_cwd(data)}
    advice = []
    raw = run_house("post-edit-verify.py", payload, timeout=20)
    if raw:
        try:
            reason = json.loads(raw).get("reason")
        except (ValueError, AttributeError):
            reason = None
        if reason:
            advice.append(str(reason))
    norm = file_path.replace("\\", "/")
    if norm.endswith(PROMPT_SURFACE) or "/.claude/agents/" in norm or "/claude-code/agents/" in norm:
        raw = run_house("post-edit-skill-lint.py", payload, timeout=40)
        if raw:
            try:
                text = (json.loads(raw).get("hookSpecificOutput") or {}).get("additionalContext")
            except (ValueError, AttributeError):
                text = raw
            if text:
                advice.append(str(text))
    if advice:
        try:
            path = advice_path(data.get("conversationId"))
            path.parent.mkdir(parents=True, exist_ok=True)
            with path.open("a", encoding="utf-8") as fh:
                for item in advice:
                    fh.write(json.dumps({"advice": item}) + "\n")
        except OSError:
            pass
    return {}


def handle_stop(data: dict) -> dict:
    out, verdict = stop_decision(data)
    log_stop(data, verdict)
    if out:
        leave_notice(data.get("conversationId"), "Maintenance check (Stop hook)", out["reason"])
    return out


def stop_decision(data: dict) -> tuple[dict, str]:
    """(what to answer agy, why) for one stop."""
    if data.get("terminationReason") != "NO_TOOL_CALL":
        return {}, "silent: the turn did not end normally"
    if data.get("fullyIdle") is False:
        return {}, "silent: background work is still running"
    conv = data.get("conversationId")
    state = load_state(conv)
    if is_subagent(data, state):
        return {}, "silent: a subagent"
    steps = read_steps(data.get("transcriptPath"))
    if not steps:
        return {}, "silent: no transcript to read"
    transcript, turn, last_answer = house_transcript(steps)
    path = _state_path(conv, ".transcript.jsonl")
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(transcript, encoding="utf-8")
    except OSError:
        return {}, "silent: the transcript could not be written"
    execution = data.get("executionNum")
    # one checklist per user turn: a second stop of the same execution, or a wake by a
    # finished subagent or background command later in the same turn
    asked = (isinstance(execution, int) and execution > 0) or state.get("stop_turn") == turn
    payload = {
        "session_id": conv,
        "transcript_path": str(path),
        "cwd": session_cwd(data),
        "workspace_roots": [str(ORG)],
        "lastAssistantMessage": last_answer,
        "stop_hook_active": asked,
    }
    raw = run_house("stop-maintenance-check.py", payload, cwd=session_cwd(data), timeout=45, model=data.get("modelName"))
    try:
        result = json.loads(raw) if raw else {}
    except ValueError:
        return {}, "silent: the house check answered with something unreadable"
    if isinstance(result, dict) and result.get("decision") == "block" and result.get("reason"):
        state["stop_turn"] = turn
        save_state(conv, state)
        return {"decision": "continue", "reason": str(result["reason"])}, f"asked: user turn {turn}"
    if asked:
        return {}, f"released: user turn {turn} was already asked"
    return {}, f"released: the house check had nothing to ask (user turn {turn}, {len(transcript.splitlines())} transcript lines)"


EVENTS = {
    "session-start": handle_session_start,
    "pre-invocation": handle_pre_invocation,
    "post-tool-use": handle_post_tool_use,
    "stop": handle_stop,
}


# --- fixtures ---------------------------------------------------------------


def check() -> int:
    ok = True

    def expect(label, cond, got=None):
        nonlocal ok
        ok &= bool(cond)
        print(f"{'OK  ' if cond else 'FAIL'} {label}" + ("" if cond else f": {json.dumps(got, default=str)[:300]}"))

    with tempfile.TemporaryDirectory(prefix="agy-hooks-check-") as tmp:
        os.environ["HOUSE_AGY_STATE_DIR"] = os.path.join(tmp, "state")
        os.environ["HOUSE_AGY_CHECK"] = "1"
        brain = Path(tmp) / "brain"

        def payload(conv, event, **extra):
            art = brain / conv
            (art / ".system_generated" / "logs").mkdir(parents=True, exist_ok=True)
            return {
                "conversationId": conv, "hookEventName": event, "cwd": str(ORG), "workspacePaths": [str(ORG)],
                "modelName": "gemini-4-argon-high", "lastUserInput": "do the thing",
                "artifactDirectoryPath": str(art),
                "transcriptPath": str(art / ".system_generated" / "logs" / "transcript_full.jsonl"), **extra,
            }

        def write_transcript(p, steps):
            Path(p["transcriptPath"]).write_text("".join(json.dumps(s) + "\n" for s in steps), encoding="utf-8")

        def long_session(final):
            steps = [{"step_index": 0, "type": "USER_INPUT", "content": "<USER_REQUEST>\nfix it\n</USER_REQUEST>"}]
            for i in range(9):
                steps.append({"type": "PLANNER_RESPONSE", "tool_calls": [{"name": "read_file", "args": {"Path": str(ORG / "CLAUDE.md")}}]})
                steps.append({"type": "GENERIC", "content": "Created At: x\n1 line"})
            steps.append({"type": "PLANNER_RESPONSE", "content": final})
            return steps

        # SessionStart: the lattice and the Law arrive whole, every message under the cap
        out = handle_session_start(payload("main", "SessionStart"))
        texts = [s["systemMessage"]["systemMessage"] for s in out.get("injectSteps", [])]
        expect("session-start: every system message fits the cap", texts and all(len(t.encode("utf-8")) <= INJECT_CAP for t in texts), [len(t.encode("utf-8")) for t in texts])
        for surface, rel in SURFACES:
            if surface == "lex-domus" and not (ORG / rel).exists():
                expect("session-start: absent lex-domus skipped cleanly", not any('surface="lex-domus"' in t for t in texts))
                continue
            source = (ORG / rel).read_text(encoding="utf-8").strip()
            bodies = [re.sub(r"^<session-context[^>]*>\n|\n</session-context>$", "", t) for t in texts if f'surface="{surface}"' in t.split("\n", 1)[0]]
            joined = "".join(b if i == 0 else "\n" + b for i, b in enumerate(bodies)) if len(bodies) > 1 else "".join(bodies)
            expect(f"session-start: {rel} whole", bodies and re.sub(r"\s+", " ", joined) == re.sub(r"\s+", " ", source), [len(joined), len(source)])
        raw = (ORG / "AGENTS.md").read_bytes()
        if len(raw) > RULE_FILE_CAP:
            tail_texts = [t for t in texts if 'surface="AGENTS.md continuation"' in t]
            expect("session-start: AGENTS.md past the rule-file cut is carried", tail_texts and raw.decode("utf-8").strip()[-200:] in tail_texts[-1], len(tail_texts))
        expect("session-start: voice and memory index", any('surface="voice-and-memory"' in t for t in texts))
        expect("session-start: a subagent (no user input) gets nothing", handle_session_start(payload("sub", "SessionStart", lastUserInput="")) == {} and load_state("sub").get("sub") is True)

        # Stop: a long turn blocks once, with the house checklist
        p = payload("main", "Stop", terminationReason="NO_TOOL_CALL", executionNum=0, fullyIdle=True)
        write_transcript(p, long_session("All done."))
        out = handle_stop(p)
        expect("stop: long turn continues with the checklist", out.get("decision") == "continue" and "No maintenance needed" in out.get("reason", ""), out)
        expect("stop: the same user turn is not checked twice", handle_stop(p) == {})
        write_transcript(p, long_session("Captured. No maintenance needed."))
        save_state("main", {"main": True})
        expect("stop: the release phrase releases", handle_stop(p) == {})
        write_transcript(p, long_session("All done."))
        expect("stop: a cancelled turn is silent", handle_stop({**p, "terminationReason": "USER_CANCELED"}) == {})
        expect("stop: silent while background work runs", handle_stop({**p, "fullyIdle": False}) == {})
        log = [json.loads(line)["verdict"] for line in (state_dir() / "stop.log.jsonl").read_text(encoding="utf-8").splitlines()]
        expect("stop: every stop is logged with its reason", len(log) == 5 and log[0].startswith("asked: user turn 1") and log[1].startswith("released: user turn 1 was already asked") and "nothing to ask" in log[2] and log[3:] == ["silent: the turn did not end normally", "silent: background work is still running"], log)
        expect("stop: no notice outside the ACP adapter", not notices_path("main").exists())
        os.environ["HOUSE_AGY_ACP"] = "1"
        save_state("main", {"main": True})
        out = handle_stop(p)
        left = [json.loads(line) for line in notices_path("main").read_text(encoding="utf-8").splitlines()] if notices_path("main").exists() else []
        expect("stop: under the ACP adapter a block leaves its notice", len(left) == 1 and left[0]["text"] == out.get("reason") and left[0]["title"], left)
        del os.environ["HOUSE_AGY_ACP"]
        ps = payload("sub", "Stop", terminationReason="NO_TOOL_CALL", executionNum=0, fullyIdle=True)
        write_transcript(ps, long_session("All done."))
        expect("stop: a subagent is silent", handle_stop(ps) == {})

        # PostToolUse queues advice; the next PreInvocation delivers it once
        bad = Path(tmp) / "broken.json"
        bad.write_text("{not json", encoding="utf-8")
        p = payload("main", "PostToolUse", toolCall={"id": "c1", "name": "write_file", "args": {"Path": str(bad), "Content": "{not json"}}, error="")
        expect("post-tool-use: emits nothing itself", handle_post_tool_use(p) == {})
        out = handle_pre_invocation(payload("main", "PreInvocation", invocationNum=1))
        texts = [s["systemMessage"]["systemMessage"] for s in out.get("injectSteps", [])]
        expect("pre-invocation: delivers the queued advice", len(texts) == 1 and "Invalid JSON" in texts[0], texts)
        expect("pre-invocation: delivers it once", handle_pre_invocation(payload("main", "PreInvocation", invocationNum=2)) == {})
        expect("post-tool-use: a read is ignored", handle_post_tool_use(payload("main", "PostToolUse", toolCall={"name": "read_file", "args": {"Path": str(bad)}})) == {} and not advice_path("main").exists())

        # PreInvocation: a compaction reloads the lattice and the Law
        p = payload("main", "PreInvocation", invocationNum=0)
        write_transcript(p, [{"type": "USER_INPUT", "content": "x"}])
        save_state("main", {"main": True, "model": "gemini-4-argon-high", "scan": transcript_size(p), "pid": harness_pid()})
        expect("pre-invocation: quiet turn start", handle_pre_invocation(p) == {})
        with open(p["transcriptPath"], "a", encoding="utf-8") as fh:
            fh.write(json.dumps({"type": "CHECKPOINT", "content": "# Resuming from a compaction"}, separators=(",", ":")) + "\n")
        out = handle_pre_invocation(p)
        texts = [s["systemMessage"]["systemMessage"] for s in out.get("injectSteps", [])]
        has_lex = (ORG / "context/lex-domus.md").exists()
        expect("pre-invocation: compaction reloads the lattice" + (" and the Law" if has_lex else ""), any('surface="principle-lattice"' in t for t in texts) and (any('surface="lex-domus"' in t for t in texts) if has_lex else True), [t[:60] for t in texts])
        expect("pre-invocation: reloaded once", handle_pre_invocation(p) == {})

        # outside the house every event is silent
        outside = {**payload("out", "SessionStart"), "cwd": tmp, "workspacePaths": [tmp]}
        expect("outside the house: silent", dispatch("session-start", outside) == {})

    # the plugin's hooks point at this script, one handler per event it serves
    manifest = json.loads((ORG / "scripts/antigravity/plugins/house/hooks.json").read_text(encoding="utf-8"))
    commands = json.dumps(manifest)
    for event in EVENTS:
        expect(f"plugin hooks.json calls --event {event}", f"--event {event}" in commands)
    return 0 if ok else 1


def dispatch(event: str, data: dict) -> dict:
    if not isinstance(data, dict) or not in_this_house(data):
        return {}
    return EVENTS[event](data) or {}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--event", choices=sorted(EVENTS))
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    if args.check:
        raise SystemExit(check())
    if not args.event:
        ap.error("--event or --check is required")
    out: dict = {}
    try:
        raw = sys.stdin.buffer.read().decode("utf-8-sig", errors="replace").strip()
        out = dispatch(args.event, json.loads(raw) if raw else {})
    except Exception:
        out = {}  # a hook never breaks a session
    sys.stdout.write(json.dumps(out, ensure_ascii=True))


if __name__ == "__main__":
    main()
