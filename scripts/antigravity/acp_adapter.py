#!/usr/bin/env python3
"""ACP dialect adapter between Tern and the Antigravity CLI (`tern acp antigravity`).

Tern's own ACP client draws an agent natively (TSP): tool cards, diffs, the
permission sheet, the plan checklist, the model, effort and mode pickers. It
draws from standard ACP fields. `agy acp` (measured on 1.5.5) sends those
fields and, beside them, its internal `name` and `args` on every tool call,
and with them present Tern falls back to a raw `name key="value"` row. Its
paths arrive as `/C:/Users/...` once a call completes, its command output
carries a timestamp preamble, and a command that outlives its wait is left
`in_progress` when the turn ends, which Tern then marks failed.

This adapter sits on the stdio pipe and rewrites agent-to-client tool calls
into the shape Tern draws as native cards:

  read_file        Read card, with the line range
  write_file       Write card with the new file
  edit_file        Edit card with the diff, also while permission is pending
  run_command      Bash card: the command, its summary, clean output, and
                   Failed on a non-zero exit code
  search_web, invoke_subagent, manage_task, ask_question, send_message and
  every other tool (MCP tools included)
                   a titled card with its arguments and output

Client-to-agent traffic passes through unchanged. A line that is not JSON, or
that the rewrite cannot handle, is forwarded as it arrived.

Two more things it does for the session as a whole:

  The permission sheet. Tern draws a request's title as Markdown and, of the
  rest of the call, only a command or a diff. So a command is titled by its
  summary (the command is drawn under it), and a call that has neither a
  command nor a diff (an MCP tool, a subagent) carries its arguments in the
  title as a fenced block. When the sheet is answered the card gets its own
  title back.

  The starting mode. `agy acp` starts every session in `default` mode whatever
  `agentMode` its settings.json names (measured on 1.5.5; it does honor
  `toolPermission`). A new session is put in the `agentMode` of the settings
  file this agy reads, so one setting governs the terminal UI and Tern alike.
  A mode the client asks for afterwards (`tern acp antigravity --mode ...`,
  the mode chip) still wins.

  Hook notices. agy tells an ACP client nothing when a hook speaks to the
  model (measured on 1.5.5: after a Stop hook's `continue` the client receives
  only the model's next words). The house hooks leave what the person should
  see (the maintenance check) in a notice file per session; this adapter sets
  HOUSE_AGY_ACP for agy and its hooks, and draws each notice as a card ahead
  of the next thing agy sends for that session.

  The turns agy runs on its own. When a background command or a subagent
  finishes, agy wakes and goes on working, and it sends an ACP client nothing
  of that work, not even a permission request, until the client's next prompt;
  then everything it kept back arrives at once (measured on 1.5.5). Tern does
  draw updates that arrive between turns. So from the end of a turn this
  adapter reads the session's transcript and draws each step agy adds to it,
  as it is added. When the next prompt comes it drops the copy agy hands over,
  and joins a permission request to the card already drawn for that call. A
  call agy started on its own that gets no result is named as possibly
  waiting for approval, since that request can only arrive inside a turn.

  python scripts/antigravity/acp_adapter.py [agy acp flags...]
  python scripts/antigravity/acp_adapter.py --check    # the recorded-message fixtures

AGY_BIN names the agy binary; AGY_ACP_TRACE=<file> appends every line in both
directions, as received and as forwarded.
"""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))  # Tern starts this with `python -I`, which leaves the script's directory off the path
from hooks_adapter import notices_path  # noqa: E402  the sibling script: one definition of where a notice lies

WIN = os.name == "nt"
OPEN_STATUSES = ("pending", "in_progress")
BACKGROUND_NOTE = "Still running in the background when the turn ended."
WAKE_POLL_SECONDS = 1.0  # how often the transcript is read between turns
WAKE_QUIET_SECONDS = 20  # a call agy started on its own, this long without a result, is named
WAITING_TITLE = "Possibly waiting for your approval"
WAITING_NOTE = (
    "Antigravity started the call above on its own, after background work finished, and it has no result yet. "
    "It may be waiting for your approval: agy sends an approval request only inside a turn, so send any message to see it."
)
_STOP_HOOK_STEP = "Stop hook blocked termination"
_EXIT_CODE = re.compile(r"^Command exited with code (-?\d+)\.", re.M)

# `/C:/Users/<you>` is how agy spells a Windows path once a call completes.
_SLASH_DRIVE = re.compile(r"^/([A-Za-z]):/")
# The preamble agy puts ahead of a command's output.
_PREAMBLE_LINE = re.compile(r"^(?:Created At|Completed At): .*$|^Command exited with code -?\d+\.$|^Command output:$|^$")
_EFFORT_KEYS = ("WaitMsBeforeAsync", "IsDaemon", "toolSummary")
PERMISSION_DETAIL_CAP = 2000  # characters of arguments shown on a permission sheet


def native_path(path):
    """A path as the client's platform spells it."""
    if not isinstance(path, str) or not path:
        return path
    m = _SLASH_DRIVE.match(path)
    if m:
        path = f"{m.group(1)}:/" + path[m.end():]
        return path.replace("/", "\\") if WIN else path
    return path


def display_path(path, cwd):
    """`path` relative to the session's directory when it lies inside it."""
    path = native_path(path)
    if not isinstance(path, str) or not path or not cwd:
        return path
    # abspath first; realpath for a Windows 8.3 short name (SHORT~1) against its long form
    for resolve in (os.path.abspath, os.path.realpath):
        try:
            a, b = resolve(path), resolve(cwd)
            if os.path.normcase(a) == os.path.normcase(b) or os.path.normcase(a).startswith(os.path.normcase(b).rstrip("\\/") + os.sep):
                return os.path.relpath(a, b).replace("\\", "/")
        except (OSError, ValueError):
            continue
    return path


def clean_command_output(text):
    """Drop agy's `Created At / Completed At / exit code / Command output:` preamble."""
    if not isinstance(text, str):
        return text
    lines = text.replace("\r\n", "\n").split("\n")
    i = 0
    seen_header = False
    while i < len(lines) and _PREAMBLE_LINE.match(lines[i]):
        if lines[i]:
            seen_header = True
        i += 1
    if not seen_header:
        return text.replace("\r\n", "\n")
    return "\n".join(lines[i:])


def clean_diff_text(text, other=None):
    """agy sends diff sides with CRLF line ends and one stray trailing newline."""
    if not isinstance(text, str):
        return text
    text = text.replace("\r\n", "\n")
    if text.endswith("\n\n") and (other is None or not isinstance(other, str) or other.replace("\r\n", "\n").endswith("\n\n")):
        text = text[:-1]
    return text


def _text_block(text):
    return {"type": "content", "content": {"type": "text", "text": text}}


def _has_content(update):
    content = update.get("content")
    return isinstance(content, list) and len(content) > 0


def fenced(text: str, lang: str = "") -> str:
    """`text` as a Markdown code block whose fence is longer than any run of backticks in it."""
    ticks = "`" * max(3, max((len(run) for run in re.findall(r"`+", text)), default=0) + 1)
    return f"{ticks}{lang}\n{text}\n{ticks}"


def permission_title(name, args: dict, title):
    """The title a call carries on Tern's permission sheet, where the title is all that is shown
    of a call that has no command and no diff."""
    if name == "run_command":
        return args.get("toolSummary") or "Run command"  # the command is drawn under the title
    if name in ("read_file", "write_file", "edit_file", "search_web"):
        return title  # the path, the diff or the query is already on the sheet
    if name == "invoke_subagent":
        body, lang = args.get("Prompt"), ""
    elif name == "send_message":
        body, lang = args.get("Message"), ""
    else:
        hidden = _EFFORT_KEYS + (("Action",) if name == "manage_task" else ())
        shown = {k: v for k, v in args.items() if k not in hidden and v not in (None, "")}
        body, lang = (json.dumps(shown, indent=2, ensure_ascii=False) if shown else None), "json"
    if not isinstance(body, str) or not body.strip():
        return title
    if len(body) > PERMISSION_DETAIL_CAP:
        body = body[:PERMISSION_DETAIL_CAP] + f"\n… {len(body) - PERMISSION_DETAIL_CAP:,} more characters"
    return f"{title}\n\n{fenced(body, lang)}"


class Session:
    """What the adapter remembers about one ACP session."""

    def __init__(self, cwd=None):
        self.cwd = cwd
        self.calls: dict[str, dict] = {}  # toolCallId -> {name, args, status, kind}
        self.mode = None  # the session's permission mode, as far as it was seen
        self.last = None  # the kind of the last update sent for the session
        # the turns agy runs on its own (Adapter.poll)
        self.prompts = 0  # client prompts agy has not answered yet
        self.tail = None  # bytes of the transcript already drawn; None while it is not being read
        self.gap = False  # the transcript is drawn since the last turn ended, so agy's own copy of it is dropped
        self.user_seen = None  # when the transcript showed the next user turn
        self.wake_open: list[str] = []  # cards drawn from the transcript that have no result yet
        self.alias: dict[str, str] = {}  # agy's toolCallId -> the card already drawn for that call


class Adapter:
    def __init__(self, start_mode=None, notices=None, transcripts=None):
        self.sessions: dict[str, Session] = {}
        self.pending_new: dict[object, tuple] = {}  # request id -> (cwd, is session/new)
        self.prompts: dict[object, str] = {}  # request id -> sessionId, for session/prompt
        self.sheets: dict[object, tuple] = {}  # permission request id -> (sessionId, toolCallId, the card's title)
        self.start_mode = start_mode  # () -> the mode a new session starts in, or None
        self.notices = notices  # (sessionId) -> the notices its hooks left since the last look
        self.noticed = 0
        self.transcripts = transcripts  # (sessionId) -> the Path of the session's transcript
        self.woken = 0
        self.own: set[str] = set()  # ids of the requests this adapter sent the agent itself

    def session(self, sid):
        s = self.sessions.get(sid)
        if s is None:
            s = self.sessions[sid] = Session()
        return s

    # --- client -> agent ----------------------------------------------------

    def from_client(self, msg: dict) -> list[dict]:
        """Observe a client message (it is forwarded as it arrived). Returns the messages to send
        the client once it is forwarded."""
        method = msg.get("method")
        params = msg.get("params") if isinstance(msg.get("params"), dict) else {}
        if method in ("session/new", "session/load", "session/resume") and "id" in msg:
            sid = params.get("sessionId")
            if sid:
                self.session(sid).cwd = params.get("cwd") or self.session(sid).cwd
            else:
                self.pending_new[msg["id"]] = (params.get("cwd"), method == "session/new")
        elif method == "session/prompt" and "id" in msg and params.get("sessionId"):
            self.prompts[msg["id"]] = params["sessionId"]
            self.session(params["sessionId"]).prompts += 1
        elif method == "session/set_mode" and params.get("sessionId"):
            self.session(params["sessionId"]).mode = params.get("modeId")
        elif method == "session/set_config_option" and params.get("sessionId") and params.get("configId") == "mode":
            self.session(params["sessionId"]).mode = params.get("value")
        elif method is None and msg.get("id") in self.sheets:
            # the permission sheet is answered: the card behind it gets its own title back
            sid, call_id, title = self.sheets.pop(msg["id"])
            return [self._update(sid, {"sessionUpdate": "tool_call_update", "toolCallId": call_id, "title": title})]
        return []

    # --- agent -> client ----------------------------------------------------

    @staticmethod
    def _update(sid, update: dict) -> dict:
        return {"jsonrpc": "2.0", "method": "session/update", "params": {"sessionId": sid, "update": update}}

    def notice_cards(self, sid) -> list[dict]:
        """A card for each notice the session's hooks left since the last look."""
        cards = []
        for notice in (self.notices(sid) if self.notices and sid else []):
            self.noticed += 1
            cards.append(self._update(sid, {
                "sessionUpdate": "tool_call", "toolCallId": f"house-notice-{int(time.time() * 1000)}-{self.noticed}",
                "title": notice["title"], "kind": "other", "status": "completed", "content": [_text_block(notice["text"])],
            }))
        return cards

    def from_agent(self, msg: dict) -> tuple[list[dict], list[dict]]:
        """For one agent message: (the messages to forward to the client, in order; the requests
        to send the agent first)."""
        method = msg.get("method")
        if method == "session/update":
            params = msg.get("params") or {}
            sid, update = params.get("sessionId"), params.get("update")
            sess = self.session(sid)
            kind = update.get("sessionUpdate") if isinstance(update, dict) else None
            before = []
            if kind in ("tool_call", "tool_call_update") and update.get("toolCallId") in sess.alias:
                update["toolCallId"] = sess.alias[update["toolCallId"]]
            if self.withheld(sess):  # agy is handing over what it kept back since the last turn
                if kind == "user_message_chunk":  # the new turn starts here
                    before = self.read_wake(sid, sess)
                    sess.gap, sess.tail = False, None
                elif kind in ("agent_message_chunk", "agent_thought_chunk"):
                    return [], []  # drawn from the transcript already
                elif kind in ("tool_call", "tool_call_update") and update.get("toolCallId") not in sess.calls:
                    return [], []
            if kind in ("tool_call", "tool_call_update"):
                self.rewrite_tool_call(update, sess)
            elif kind == "current_mode_update" and update.get("currentModeId"):
                sess.mode = update["currentModeId"]
            sess.last = kind
            return self.notice_cards(sid) + before + [msg], []
        if method == "session/request_permission":
            params = msg.get("params") or {}
            sid, call = params.get("sessionId"), params.get("toolCall")
            before = []
            if isinstance(call, dict):
                sess = self.session(sid)
                name, args = self.rewrite_tool_call(call, sess, track=False)
                if self.withheld(sess) and call.get("toolCallId"):
                    before = self.read_wake(sid, sess)
                    self.join_wake_call(sess, call, name, args)
                title = call.get("title")
                sheet_title = permission_title(name, args, title)
                if sheet_title != title:
                    call["title"] = sheet_title
                    if "id" in msg and call.get("toolCallId") and isinstance(title, str):
                        self.sheets[msg["id"]] = (sid, call["toolCallId"], title)
            return before + [msg], []
        if "id" in msg and method is None:
            rid = msg["id"]
            if isinstance(rid, str) and rid in self.own:
                self.own.discard(rid)
                return [], []  # the answer to a request the client never made
            if rid in self.pending_new:
                cwd, fresh = self.pending_new.pop(rid)
                result = msg.get("result") if isinstance(msg.get("result"), dict) else {}
                sid = result.get("sessionId")
                if sid:
                    self.session(sid).cwd = cwd
                    request = self.enter_start_mode(sid, result) if fresh else None
                    modes = result.get("modes")
                    self.session(sid).mode = modes.get("currentModeId") if isinstance(modes, dict) else None
                    if request:
                        return [msg], [request]
            elif rid in self.prompts:
                sid = self.prompts.pop(rid)
                sess = self.session(sid)
                out = self.notice_cards(sid) + self.close_turn(sid)
                sess.prompts = max(0, sess.prompts - 1)
                self.open_gap(sid, sess)
                return out + [msg], []
        return [msg], []

    # --- the turns agy runs on its own ---------------------------------------

    def open_gap(self, sid, sess: Session) -> None:
        """A turn ended: from here the transcript is what shows the client the session's work."""
        sess.tail, sess.user_seen, sess.wake_open = None, None, []
        try:
            sess.tail = os.path.getsize(self.transcripts(sid)) if self.transcripts else None
        except (OSError, TypeError, ValueError):
            pass
        sess.gap = sess.tail is not None

    def withheld(self, sess: Session) -> bool:
        """True while agy hands over, at the start of a prompt, the updates it kept back since
        the last turn. They were drawn from the transcript, so its own copy is not drawn again."""
        if not sess.gap or not sess.prompts:
            return False
        if sess.user_seen is not None and time.time() - sess.user_seen > 2:
            sess.gap = False  # the new turn is in the transcript and agy never marked its start
            return False
        return True

    def poll(self, now=None) -> list[dict]:
        """What agy did on its own since the last look, in every session, as updates for the client."""
        now = time.time() if now is None else now
        out = []
        for sid, sess in list(self.sessions.items()):
            out += self.read_wake(sid, sess, now)
            if not sess.wake_open or sess.prompts or sess.mode == "auto":
                continue
            rec = sess.calls.get(sess.wake_open[0], {})
            if not rec.get("named") and now - rec.get("since", now) > WAKE_QUIET_SECONDS:
                rec["named"] = True
                self.noticed += 1
                out.append(self._update(sid, {
                    "sessionUpdate": "tool_call", "toolCallId": f"house-notice-{int(now * 1000)}-{self.noticed}",
                    "title": WAITING_TITLE, "kind": "other", "status": "completed", "content": [_text_block(WAITING_NOTE)],
                }))
        return out

    def read_wake(self, sid, sess: Session, now=None) -> list[dict]:
        """The steps agy added to the session's transcript since the last look, as updates."""
        if sess.tail is None or not self.transcripts:
            return []
        try:
            with open(self.transcripts(sid), "rb") as fh:
                if os.fstat(fh.fileno()).st_size < sess.tail:
                    sess.tail = None  # not the file that was being read
                    return []
                fh.seek(sess.tail)
                data = fh.read()
        except (OSError, TypeError, ValueError):
            return []
        out = []
        for line in data[: data.rfind(b"\n") + 1].splitlines(keepends=True):
            sess.tail += len(line)
            try:
                step = json.loads(line)
            except ValueError:
                continue
            if not isinstance(step, dict):
                continue
            if step.get("type") == "USER_INPUT":  # the next turn: agy streams from here itself
                sess.tail, sess.user_seen = None, time.time()
                break
            out += self.wake_step(sid, sess, step, time.time() if now is None else now)
        return out

    def wake_step(self, sid, sess: Session, step: dict, now: float) -> list[dict]:
        kind, content = step.get("type"), step.get("content")
        out = []
        if kind == "SYSTEM_MESSAGE":
            if isinstance(content, str) and _STOP_HOOK_STEP in content:
                out += self.notice_cards(sid)
                sess.last = "tool_call" if out else sess.last
        elif kind == "PLANNER_RESPONSE":
            if isinstance(content, str) and content.strip():
                text = ("\n\n" if sess.last == "agent_message_chunk" else "") + content.strip()
                out.append(self._update(sid, {"sessionUpdate": "agent_message_chunk", "content": {"type": "text", "text": text}}))
                sess.last = "agent_message_chunk"
            for call in step.get("tool_calls") or []:
                if not isinstance(call, dict):
                    continue
                self.woken += 1
                call_id = f"house-wake-{int(now * 1000)}-{self.woken}"
                args = call.get("args") if isinstance(call.get("args"), dict) else {}
                u = {"sessionUpdate": "tool_call", "toolCallId": call_id, "name": call.get("name"), "args": dict(args), "status": "in_progress", "rawInput": dict(args)}
                self.rewrite_tool_call(u, sess)
                sess.calls[call_id]["since"] = now
                sess.wake_open.append(call_id)
                out.append(self._update(sid, u))
                sess.last = "tool_call"
        elif kind == "GENERIC" and sess.wake_open:
            call_id = sess.wake_open.pop(0)
            rec = sess.calls.get(call_id, {})
            if rec.get("live"):
                return out  # agy reports this call itself, since it asked permission for it
            name, text = rec.get("name"), content if isinstance(content, str) else ""
            u = {"sessionUpdate": "tool_call_update", "toolCallId": call_id, "name": name, "args": dict(rec.get("args") or {})}
            if step.get("status") == "RUNNING":  # it went to the background
                u.update(status="completed", content=[_text_block(BACKGROUND_NOTE)])
                rec["backgrounded"] = True
            else:
                failed = step.get("status") == "ERROR"
                u["status"] = "failed" if failed else "completed"
                if name == "run_command":
                    code = _EXIT_CODE.search(text)
                    u["rawOutput"] = {"output": text, **({"exit_code": int(code.group(1))} if code else {})}
                    u["content"] = [_text_block(text)]
                elif failed or name not in ("write_file", "edit_file"):  # those two keep their diff
                    u["content"] = [_text_block(clean_command_output(text))]
            self.rewrite_tool_call(u, sess)
            out.append(self._update(sid, u))
            sess.last = "tool_call_update"
        return out

    def join_wake_call(self, sess: Session, call: dict, name, args) -> None:
        """A permission request agy kept back is for a call the transcript already showed: put
        it, and what agy says of that call from here on, on the card drawn for it."""
        open_calls = [(cid, sess.calls.get(cid, {})) for cid in sess.wake_open]
        match = next((cid for cid, rec in open_calls if rec.get("name") == name and rec.get("args") == args), None)
        if match is None:
            match = next((cid for cid, rec in open_calls if rec.get("name") == name), None)
        if match is None:
            sess.calls.setdefault(call["toolCallId"], {"name": name, "args": args})  # a card of its own
            return
        sess.calls[match]["live"] = True
        sess.alias[call["toolCallId"]] = match
        call["toolCallId"] = match

    def enter_start_mode(self, sid, result: dict):
        """Put a new session in the configured mode: the request for the agent, with the
        session/new result changed to say the session is already in it. None when there is
        nothing to change."""
        mode = self.start_mode() if self.start_mode else None
        modes = result.get("modes") if isinstance(result.get("modes"), dict) else None
        if not mode or not modes or modes.get("currentModeId") == mode:
            return None
        if mode not in [m.get("id") for m in modes.get("availableModes") or [] if isinstance(m, dict)]:
            return None  # a mode this account or machine does not offer
        modes["currentModeId"] = mode
        for option in result.get("configOptions") or []:
            if isinstance(option, dict) and option.get("id") == "mode":
                option["currentValue"] = mode
        rid = f"house-acp-adapter-{len(self.own) + 1}-{sid}"
        self.own.add(rid)
        return {"jsonrpc": "2.0", "id": rid, "method": "session/set_mode", "params": {"sessionId": sid, "modeId": mode}}

    def close_turn(self, sid) -> list[dict]:
        """A command still running when the turn ends is in the background, not failed."""
        out = []
        for call_id, call in self.session(sid).calls.items():
            if call.get("name") == "run_command" and call.get("status") in OPEN_STATUSES:
                call["status"] = "completed"
                call["backgrounded"] = True
                out.append({
                    "jsonrpc": "2.0",
                    "method": "session/update",
                    "params": {"sessionId": sid, "update": {
                        "sessionUpdate": "tool_call_update",
                        "toolCallId": call_id,
                        "status": "completed",
                        "content": [_text_block(BACKGROUND_NOTE)],
                    }},
                })
        return out

    def rewrite_tool_call(self, u: dict, session: Session, track: bool = True) -> tuple:
        """Rewrite one tool call in place; returns agy's own (name, args) for it."""
        call_id = u.get("toolCallId")
        known = session.calls.get(call_id, {}) if call_id else {}
        name = u.pop("name", None) or known.get("name")
        args = u.pop("args", None)
        if not isinstance(args, dict):
            args = u.get("rawInput") if isinstance(u.get("rawInput"), dict) else known.get("args") or {}
        cwd = session.cwd

        for loc in u.get("locations") or []:
            if isinstance(loc, dict) and "path" in loc:
                loc["path"] = native_path(loc["path"])
        if isinstance(u.get("rawOutput"), dict) and not u["rawOutput"]:
            del u["rawOutput"]
        for block in u.get("content") or []:
            if isinstance(block, dict) and block.get("type") == "diff":
                block["path"] = native_path(block.get("path"))
                old, new = block.get("oldText"), block.get("newText")
                if "newText" in block:
                    block["newText"] = clean_diff_text(new, old)
                if "oldText" in block:
                    block["oldText"] = clean_diff_text(old, new)

        handler = getattr(self, f"_tool_{name}", None) if isinstance(name, str) else None
        if handler:
            handler(u, args, cwd)
        else:
            self._tool_other(u, name, args)

        if track and call_id:
            rec = session.calls.setdefault(call_id, {})
            rec["name"], rec["args"] = name, args
            if u.get("status"):
                rec["status"] = u["status"]
        return name, args

    # --- per tool -----------------------------------------------------------

    def _tool_read_file(self, u, args, cwd):
        path = native_path(args.get("Path"))
        u["kind"] = "read"
        u["title"] = f"Read {display_path(path, cwd)}"
        raw = {"file_path": path}
        start, end = args.get("StartLine"), args.get("EndLine")
        if isinstance(start, int) and start > 0:
            raw["offset"] = start
            if isinstance(end, int) and end >= start:
                raw["limit"] = end - start + 1
            for loc in u.get("locations") or []:
                if isinstance(loc, dict):
                    loc.setdefault("line", start)
        u["rawInput"] = raw

    def _tool_write_file(self, u, args, cwd):
        path = native_path(args.get("Path"))
        u["kind"] = "edit"
        u["title"] = f"{'Append to' if args.get('Append') else 'Write'} {display_path(path, cwd)}"
        u["rawInput"] = {"file_path": path, "content": args.get("Content", "")}
        if not _has_content(u) and u.get("status") in OPEN_STATUSES and not args.get("Append") and isinstance(args.get("Content"), str):
            u["content"] = [{"type": "diff", "path": path, "newText": args["Content"]}]

    def _tool_edit_file(self, u, args, cwd):
        path = native_path(args.get("Path"))
        u["kind"] = "edit"
        u["title"] = f"Edit {display_path(path, cwd)}"
        u["rawInput"] = {"file_path": path, "old_string": args.get("Target", ""), "new_string": args.get("Replacement", "")}
        if not _has_content(u) and u.get("status") in OPEN_STATUSES and isinstance(args.get("Target"), str):
            u["content"] = [{"type": "diff", "path": path, "oldText": args["Target"], "newText": args.get("Replacement", "")}]

    def _tool_run_command(self, u, args, cwd):
        command = args.get("CommandLine", "")
        u["kind"] = "execute"
        u["title"] = command or "Command"
        raw = {"command": command}
        if args.get("toolSummary"):
            raw["description"] = args["toolSummary"]
        if args.get("IsDaemon"):
            raw["run_in_background"] = True
        u["rawInput"] = raw
        out = u.get("rawOutput")
        if isinstance(out, dict):
            if isinstance(out.get("output"), str):
                out["output"] = clean_command_output(out["output"])
            code = out.get("exit_code")
            if isinstance(code, int) and code != 0 and u.get("status") == "completed":
                u["status"] = "failed"
        for block in u.get("content") or []:
            inner = block.get("content") if isinstance(block, dict) else None
            if isinstance(inner, dict) and inner.get("type") == "text":
                inner["text"] = clean_command_output(inner.get("text"))

    def _tool_search_web(self, u, args, cwd):
        query = args.get("query", "")
        u["kind"] = "other"
        u["title"] = f"Web search · {query}" + (f" ({args['domain']})" if args.get("domain") else "")
        # the query stands in the title, and Tern prints rawInput after it
        u["rawInput"] = {}

    def _tool_invoke_subagent(self, u, args, cwd):
        who = args.get("Role") or args.get("TypeName") or "subagent"
        u["kind"] = "other"
        u["title"] = f"Subagent · {who}"
        u["rawInput"] = {k: v for k, v in args.items() if k not in ("Prompt", "Role", "TypeName") and v not in (None, "")}
        if not _has_content(u) and isinstance(args.get("Prompt"), str) and args["Prompt"]:
            u["content"] = [_text_block(args["Prompt"])]

    def _tool_send_message(self, u, args, cwd):
        to = str(args.get("Recipient") or "")
        u["kind"] = "other"
        u["title"] = f"Message → {to[:8] if re.fullmatch(r'[0-9a-f-]{36}', to) else to}"
        u["rawInput"] = {"recipient": to}
        if not _has_content(u) and isinstance(args.get("Message"), str) and args["Message"]:
            u["content"] = [_text_block(args["Message"])]

    def _tool_ask_question(self, u, args, cwd):
        questions = [q for q in args.get("questions") or [] if isinstance(q, dict)]
        first = str(questions[0].get("question", "")) if questions else ""
        u["kind"] = "other"
        u["title"] = f"Question · {first}" if first else "Question"
        u["rawInput"] = {}
        if not _has_content(u) and questions:
            lines = []
            for q in questions:
                lines.append(str(q.get("question", "")))
                lines.extend(f"  - {o}" for o in q.get("options") or [])
            u["content"] = [_text_block("\n".join(lines))]

    def _tool_manage_task(self, u, args, cwd):
        u["kind"] = "other"
        u["title"] = f"Task · {args.get('Action') or 'update'}"
        u["rawInput"] = {k: v for k, v in args.items() if k != "Action" and v not in (None, "")}

    def _tool_other(self, u, name, args):
        """Any tool without a card of its own, MCP tools included: its name and arguments."""
        title = u.get("title")
        if isinstance(name, str) and name and (not isinstance(title, str) or not title or title == f"Run {name}"):
            u["title"] = name
        if isinstance(args, dict):
            u["rawInput"] = {k: v for k, v in args.items() if k not in _EFFORT_KEYS}
        u.setdefault("kind", "other")


# --- the pipe ---------------------------------------------------------------


def find_agy() -> str:
    env = os.environ.get("AGY_BIN")
    if env and os.path.isfile(env):
        return env
    found = shutil.which("agy")
    if found:
        return found
    candidates = []
    if WIN:
        local = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        candidates.append(os.path.join(local, "agy", "bin", "agy.exe"))
    candidates += [os.path.expanduser("~/.local/bin/agy"), "/usr/local/bin/agy", "/opt/homebrew/bin/agy"]
    for cand in candidates:
        if os.path.isfile(cand):
            return cand
    return "agy"


class Trace:
    def __init__(self, path):
        self.fh = open(path, "a", encoding="utf-8") if path else None
        self.lock = threading.Lock()

    def write(self, direction, raw: bytes, forwarded=None):
        if not self.fh:
            return
        row = {"t": round(time.time(), 3), "d": direction, "raw": raw.decode("utf-8", "replace").rstrip("\n")}
        if forwarded is not None:
            row["out"] = forwarded
        with self.lock:
            self.fh.write(json.dumps(row) + "\n")
            self.fh.flush()


def agy_settings_path(argv: list[str]) -> Path:
    """The settings.json this `agy acp` reads: ~/.gemini/antigravity-cli unless its flags say otherwise."""

    def flag(names, default):
        for i, arg in enumerate(argv):
            for name in names:
                if arg == name and i + 1 < len(argv):
                    return argv[i + 1]
                if arg.startswith(name + "="):
                    return arg.split("=", 1)[1]
        return default

    gemini = flag(("--gemini-dir", "--gemini_dir"), ".gemini")
    app = flag(("--app-data-dir", "--app_data_dir"), "antigravity-cli")
    return Path.home() / gemini / app / "settings.json"


def agy_agent_mode(argv: list[str]):
    """`agentMode` of agy's settings.json (`accept-edits`, `auto`, `plan`), or None for the default mode."""
    try:
        value = json.loads(agy_settings_path(argv).read_text(encoding="utf-8-sig")).get("agentMode")
    except (OSError, ValueError, AttributeError):
        return None
    return value if isinstance(value, str) and value else None


def drain_notices(sid) -> list[dict]:
    """Take the notices the house hooks left for this session (hooks_adapter.leave_notice)."""
    try:
        path = notices_path(sid)
        if not path.exists():
            return []
        taken = path.with_suffix(".taken")
        os.replace(path, taken)  # a hook writing at this moment keeps the file; the next look takes it
        lines = taken.read_text(encoding="utf-8").splitlines()
        taken.unlink()
    except OSError:
        return []
    out = []
    for line in lines:
        try:
            notice = json.loads(line)
            out.append({"title": str(notice["title"]), "text": str(notice["text"])})
        except (ValueError, KeyError, TypeError):
            continue
    return out


def encode(messages: list[dict]) -> bytes:
    return b"".join(json.dumps(m, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n" for m in messages)


def serve(argv: list[str]) -> int:
    brain = agy_settings_path(argv).parent / "brain"

    def transcript(sid) -> Path:
        if not isinstance(sid, str) or not re.fullmatch(r"[0-9A-Za-z-]{8,80}", sid):
            raise ValueError(sid)
        return brain / sid / ".system_generated" / "logs" / "transcript_full.jsonl"

    adapter = Adapter(start_mode=lambda: agy_agent_mode(argv), notices=drain_notices, transcripts=transcript)
    trace = Trace(os.environ.get("AGY_ACP_TRACE"))
    state = threading.Lock()  # guards `adapter`: both directions touch it
    agent_pipe, client_pipe = threading.Lock(), threading.Lock()  # both threads write both ways
    try:
        proc = subprocess.Popen([find_agy(), "acp", *argv], stdin=subprocess.PIPE, stdout=subprocess.PIPE, env={**os.environ, "HOUSE_AGY_ACP": "1"})
    except OSError as error:
        sys.stderr.write(f"antigravity acp adapter: cannot start agy: {error}\n")
        return 127
    stdin, stdout = sys.stdin.buffer, sys.stdout.buffer

    def to_agent(data: bytes) -> None:
        with agent_pipe:
            proc.stdin.write(data)
            proc.stdin.flush()

    def to_client(data: bytes) -> None:
        with client_pipe:
            stdout.write(data)
            stdout.flush()

    def upstream():
        for raw in iter(stdin.readline, b""):
            after = []
            try:
                msg = json.loads(raw)
                if isinstance(msg, dict):
                    with state:
                        after = adapter.from_client(msg)
            except Exception:
                after = []
            trace.write(">", raw)
            try:
                to_agent(raw)
            except OSError:
                break
            if after:
                trace.write("<+", encode(after))
                to_client(encode(after))
        try:
            proc.stdin.close()
        except OSError:
            pass

    threading.Thread(target=upstream, name="acp-upstream", daemon=True).start()

    def watch():
        """Between turns agy sends nothing: draw its transcript as it grows."""
        while proc.poll() is None:
            time.sleep(WAKE_POLL_SECONDS)
            try:
                with state:  # held through the write, so these and the agent's own messages keep their order
                    found = adapter.poll()
                    if found:
                        trace.write("<+", encode(found))
                        to_client(encode(found))
            except Exception:
                pass

    threading.Thread(target=watch, name="acp-wake", daemon=True).start()

    for raw in iter(proc.stdout.readline, b""):
        with state:
            forward, requests = None, []
            try:
                msg = json.loads(raw)
                if isinstance(msg, dict):
                    forward, requests = adapter.from_agent(msg)
            except Exception:
                forward, requests = None, []
            if requests:  # before the client hears of the message: what it sends next must come after
                trace.write(">+", encode(requests))
                try:
                    to_agent(encode(requests))
                except OSError:
                    pass
            if forward is None:
                trace.write("<", raw)
                to_client(raw)
            else:
                trace.write("<", raw, [json.dumps(m, ensure_ascii=False) for m in forward])
                if forward:
                    to_client(encode(forward))
    return proc.wait()


# --- fixtures ---------------------------------------------------------------


def check() -> int:
    """Messages recorded from agy 1.5.5 (paths shortened), and what Tern must receive."""
    cwd = "C:\\w" if WIN else "/w"
    sep = "\\" if WIN else "/"
    done_path = "/C:/w/src/calc.py" if WIN else "/w/src/calc.py"
    start_path = f"{cwd}{sep}src{sep}calc.py"
    ok = True

    def expect(label, cond, got=None):
        nonlocal ok
        ok &= bool(cond)
        print(f"{'OK  ' if cond else 'FAIL'} {label}" + ("" if cond else f": {json.dumps(got)[:300]}"))

    def update(u):
        return {"jsonrpc": "2.0", "method": "session/update", "params": {"sessionId": "s1", "update": u}}

    modes = {"currentModeId": "default", "availableModes": [{"id": "default"}, {"id": "accept-edits"}, {"id": "auto"}]}
    new_result = {"sessionId": "s1", "modes": json.loads(json.dumps(modes)), "configOptions": [{"id": "mode", "currentValue": "default"}]}

    a = Adapter()
    a.from_client({"jsonrpc": "2.0", "id": 1, "method": "session/new", "params": {"cwd": cwd, "mcpServers": []}})
    forward, requests = a.from_agent({"jsonrpc": "2.0", "id": 1, "result": json.loads(json.dumps(new_result))})
    expect("session/new records the cwd", a.session("s1").cwd == cwd)
    expect("session/new: no configured mode, nothing changed", requests == [] and forward[0]["result"] == new_result, forward)

    # read_file, completed, with agy's slash-drive path
    args = {"Path": start_path, "StartLine": 2, "EndLine": 3}
    [m], _ = a.from_agent(update({"sessionUpdate": "tool_call_update", "toolCallId": "c1", "name": "read_file", "args": dict(args), "status": "completed", "kind": "read", "title": f"File {done_path}", "locations": [{"path": done_path}], "rawInput": dict(args)}))
    u = m["params"]["update"]
    expect("read: name/args removed", "name" not in u and "args" not in u, u)
    expect("read: native path, relative title, line range", u["locations"] == [{"path": start_path, "line": 2}] and u["title"] == "Read src/calc.py" and u["rawInput"] == {"file_path": start_path, "offset": 2, "limit": 2}, u)

    # edit_file, pending without content: the diff is synthesized for the permission sheet
    options = [{"optionId": "allow", "name": "Allow", "kind": "allow_once"}]
    args = {"Path": start_path, "Target": "a - b", "Replacement": "a + b"}
    perm = {"jsonrpc": "2.0", "id": "7", "method": "session/request_permission", "params": {"sessionId": "s1", "toolCall": {"sessionUpdate": "tool_call", "toolCallId": "c2", "name": "edit_file", "args": dict(args), "status": "pending", "kind": "edit", "title": "File src/calc.py", "rawInput": dict(args)}, "options": options}}
    [m], _ = a.from_agent(perm)
    call = m["params"]["toolCall"]
    expect("edit (permission): diff synthesized, Claude-style rawInput", call.get("content") == [{"type": "diff", "path": start_path, "oldText": "a - b", "newText": "a + b"}] and call["rawInput"]["old_string"] == "a - b" and call["title"] == "Edit src/calc.py" and "name" not in call, call)
    expect("edit (permission): the title is the card's own, nothing to restore", a.from_client({"jsonrpc": "2.0", "id": "7", "result": {"outcome": {"outcome": "selected", "optionId": "allow"}}}) == [])

    # edit_file, completed, with agy's CRLF + stray-newline diff and empty rawOutput
    [m], _ = a.from_agent(update({"sessionUpdate": "tool_call_update", "toolCallId": "c2", "name": "edit_file", "args": dict(args), "status": "completed", "kind": "edit", "title": f"File {done_path}", "locations": [{"path": done_path}], "rawInput": dict(args), "rawOutput": {}, "content": [{"type": "diff", "path": done_path, "oldText": "x\r\na - b\r\n\n", "newText": "x\r\na + b\r\n\n"}]}))
    u = m["params"]["update"]
    expect("edit (completed): diff cleaned, empty rawOutput dropped", u["content"] == [{"type": "diff", "path": start_path, "oldText": "x\na - b\n", "newText": "x\na + b\n"}] and "rawOutput" not in u, u)

    # write_file of a new file
    args = {"Path": f"{cwd}{sep}out.txt", "Content": "hello"}
    [m], _ = a.from_agent(update({"sessionUpdate": "tool_call", "toolCallId": "c3", "name": "write_file", "args": dict(args), "status": "in_progress", "kind": "edit", "title": "File out.txt", "rawInput": dict(args)}))
    u = m["params"]["update"]
    expect("write: titled, new-file diff", u["title"] == "Write out.txt" and u["content"] == [{"type": "diff", "path": args["Path"], "newText": "hello"}], u)

    # run_command: non-zero exit is a failure, the preamble goes
    args = {"CommandLine": "python -c x", "WaitMsBeforeAsync": 5000, "toolSummary": "Exit probe"}
    noisy = "Created At: 2026-11-10T11:50:34-06:00\nCompleted At: 2026-11-10T11:50:34-06:00\nCommand exited with code 1.\n\nCommand output:\n1\r\n"
    [m], _ = a.from_agent(update({"sessionUpdate": "tool_call_update", "toolCallId": "c4", "name": "run_command", "args": dict(args), "status": "completed", "kind": "execute", "title": "python -c x", "rawInput": dict(args), "rawOutput": {"output": noisy, "exit_code": 1}, "content": [_text_block(noisy)]}))
    u = m["params"]["update"]
    expect("command: Claude-style rawInput, clean output, failed on exit 1", u["rawInput"] == {"command": "python -c x", "description": "Exit probe"} and u["content"][0]["content"]["text"] == "1\n" and u["rawOutput"] == {"output": "1\n", "exit_code": 1} and u["status"] == "failed", u)
    expect("command output without a preamble is kept", clean_command_output("plain\noutput\n") == "plain\noutput\n")

    # run_command on the permission sheet: titled by its summary, and the card's title comes back
    perm = {"jsonrpc": "2.0", "id": "8", "method": "session/request_permission", "params": {"sessionId": "s1", "toolCall": {"sessionUpdate": "tool_call", "toolCallId": "c4", "name": "run_command", "args": dict(args), "status": "pending", "kind": "execute", "title": "python -c x", "rawInput": dict(args)}, "options": options}}
    [m], _ = a.from_agent(perm)
    call = m["params"]["toolCall"]
    expect("command (permission): summary as title, command under it", call["title"] == "Exit probe" and call["rawInput"]["command"] == "python -c x", call)
    back = a.from_client({"jsonrpc": "2.0", "id": "8", "result": {"outcome": {"outcome": "selected", "optionId": "allow"}}})
    expect("command (permission answered): the card's title is restored, once", back == [update({"sessionUpdate": "tool_call_update", "toolCallId": "c4", "title": "python -c x"})] and a.from_client({"jsonrpc": "2.0", "id": "8", "result": {}}) == [], back)
    expect("command (permission) without a summary", permission_title("run_command", {"CommandLine": "ls"}, "ls") == "Run command")

    # a command left running at turn end is closed as backgrounded, once
    args = {"CommandLine": "rg -n beta", "WaitMsBeforeAsync": 5000}
    a.from_client({"jsonrpc": "2.0", "id": 9, "method": "session/prompt", "params": {"sessionId": "s1", "prompt": []}})
    a.from_agent(update({"sessionUpdate": "tool_call", "toolCallId": "c5", "name": "run_command", "args": dict(args), "status": "in_progress", "kind": "execute", "title": "rg -n beta", "rawInput": dict(args)}))
    out, _ = a.from_agent({"jsonrpc": "2.0", "id": 9, "result": {"stopReason": "end_turn"}})
    expect("turn end: one background note, then the result", len(out) == 2 and out[0]["params"]["update"] == {"sessionUpdate": "tool_call_update", "toolCallId": "c5", "status": "completed", "content": [_text_block(BACKGROUND_NOTE)]} and out[1].get("id") == 9, out)
    a.from_client({"jsonrpc": "2.0", "id": 10, "method": "session/prompt", "params": {"sessionId": "s1", "prompt": []}})
    out, _ = a.from_agent({"jsonrpc": "2.0", "id": 10, "result": {"stopReason": "end_turn"}})
    expect("turn end: nothing left to close", len(out) == 1, out)

    # tools without a card of their own
    [m], _ = a.from_agent(update({"sessionUpdate": "tool_call", "toolCallId": "c6", "name": "invoke_subagent", "args": {"Prompt": "Reply pong", "Role": "Responder", "TypeName": "self"}, "status": "in_progress", "kind": "other", "title": "Run invoke_subagent", "rawInput": {}}))
    u = m["params"]["update"]
    expect("subagent: titled by role, prompt as content", u["title"] == "Subagent · Responder" and u["content"] == [_text_block("Reply pong")] and "name" not in u, u)
    [m], _ = a.from_agent(update({"sessionUpdate": "tool_call", "toolCallId": "c7", "name": "qmd_query", "args": {"searches": [1]}, "status": "in_progress", "kind": "other", "title": "Run qmd_query"}))
    u = m["params"]["update"]
    expect("unknown tool: its name as title, args as rawInput", u["title"] == "qmd_query" and u["rawInput"] == {"searches": [1]} and "args" not in u, u)

    # on the permission sheet such a call shows its arguments, in a fence no argument can close
    perm = {"jsonrpc": "2.0", "id": "9p", "method": "session/request_permission", "params": {"sessionId": "s1", "toolCall": {"sessionUpdate": "tool_call", "toolCallId": "c7", "name": "qmd_query", "args": {"q": "a ``` b", "toolSummary": "x"}, "status": "pending", "kind": "other", "title": "Run qmd_query"}, "options": options}}
    [m], _ = a.from_agent(perm)
    expect("unknown tool (permission): arguments fenced in the title", m["params"]["toolCall"]["title"] == 'qmd_query\n\n````json\n{\n  "q": "a ``` b"\n}\n````', m["params"]["toolCall"]["title"])
    expect("subagent (permission): the prompt", permission_title("invoke_subagent", {"Prompt": "Reply pong", "Role": "R"}, "Subagent · R") == "Subagent · R\n\n```\nReply pong\n```")
    long_title = permission_title("big_tool", {"blob": "x" * 5000}, "big_tool")
    expect("permission arguments are capped", len(long_title) < PERMISSION_DETAIL_CAP + 200 and "more characters" in long_title, len(long_title))

    # the starting mode: asked of the agent before the client hears of the session, and its answer kept back
    b = Adapter(start_mode=lambda: "auto")
    b.from_client({"jsonrpc": "2.0", "id": 1, "method": "session/new", "params": {"cwd": cwd}})
    forward, requests = b.from_agent({"jsonrpc": "2.0", "id": 1, "result": json.loads(json.dumps(new_result))})
    result = forward[0]["result"]
    expect("start mode: session/set_mode sent, the result says the session is in it", len(requests) == 1 and requests[0]["method"] == "session/set_mode" and requests[0]["params"] == {"sessionId": "s1", "modeId": "auto"} and result["modes"]["currentModeId"] == "auto" and result["configOptions"][0]["currentValue"] == "auto", [forward, requests])
    expect("start mode: the agent's answer to it is not forwarded", b.from_agent({"jsonrpc": "2.0", "id": requests[0]["id"], "result": {}}) == ([], []))
    b.from_client({"jsonrpc": "2.0", "id": 2, "method": "session/load", "params": {"cwd": cwd}})
    expect("start mode: a loaded session keeps its own mode", b.from_agent({"jsonrpc": "2.0", "id": 2, "result": json.loads(json.dumps(new_result))})[1] == [])
    c = Adapter(start_mode=lambda: "plan")
    c.from_client({"jsonrpc": "2.0", "id": 1, "method": "session/new", "params": {"cwd": cwd}})
    expect("start mode: a mode the agent does not offer is left alone", c.from_agent({"jsonrpc": "2.0", "id": 1, "result": json.loads(json.dumps(new_result))}) == ([{"jsonrpc": "2.0", "id": 1, "result": new_result}], []))
    expect("settings path follows agy's flags", agy_settings_path(["--app-data-dir", "x"]) == Path.home() / ".gemini" / "x" / "settings.json" and agy_settings_path(["--gemini_dir=g"]) == Path.home() / "g" / "antigravity-cli" / "settings.json")

    # pass-through
    chunk = update({"sessionUpdate": "agent_message_chunk", "content": {"type": "text", "text": "hi"}})
    expect("message chunks pass unchanged", a.from_agent(json.loads(json.dumps(chunk))) == ([chunk], []))

    # a notice a hook left is drawn as a card ahead of the session's next message, once
    left = {"s1": [{"title": "Maintenance check (Stop hook)", "text": "Reflect before closing."}]}
    d = Adapter(notices=lambda sid: left.pop(sid, []))
    out, _ = d.from_agent(json.loads(json.dumps(chunk)))
    card = out[0]["params"]["update"] if len(out) == 2 else {}
    expect("hook notice: a completed card ahead of the model's words", out[1:] == [chunk] and out[0]["params"]["sessionId"] == "s1" and card.get("sessionUpdate") == "tool_call" and card.get("status") == "completed" and card.get("title") == "Maintenance check (Stop hook)" and card.get("content") == [_text_block("Reflect before closing.")], out)
    expect("hook notice: shown once", d.from_agent(json.loads(json.dumps(chunk))) == ([chunk], []))
    left["s1"] = [{"title": "T", "text": "x"}]
    d.from_client({"jsonrpc": "2.0", "id": 3, "method": "session/prompt", "params": {"sessionId": "s1", "prompt": []}})
    out, _ = d.from_agent({"jsonrpc": "2.0", "id": 3, "result": {"stopReason": "end_turn"}})
    expect("hook notice: one left at the end of a turn is drawn before the turn closes", len(out) == 2 and out[0]["params"]["update"]["title"] == "T" and out[1].get("id") == 3, out)

    # the turns agy runs on its own: drawn from the transcript, and agy's late copy dropped
    import tempfile
    with tempfile.TemporaryDirectory(prefix="agy-acp-check-") as tmp:
        transcript = Path(tmp) / "transcript_full.jsonl"

        def add(*steps):
            with open(transcript, "a", encoding="utf-8") as fh:
                fh.writelines(json.dumps(s) + "\n" for s in steps)

        def kinds(messages):
            return [(m["params"]["update"].get("sessionUpdate"), m["params"]["update"].get("status")) if m.get("method") == "session/update" else m.get("method") or "result" for m in messages]

        left = {}
        w = Adapter(transcripts=lambda sid: transcript, notices=lambda sid: left.pop(sid, []))
        w.session("s1").cwd = cwd
        add({"type": "USER_INPUT", "content": "go"}, {"type": "PLANNER_RESPONSE", "content": "WAITING"})
        w.from_client({"jsonrpc": "2.0", "id": 1, "method": "session/prompt", "params": {"sessionId": "s1", "prompt": []}})
        first, _ = w.from_agent(json.loads(json.dumps(chunk)))
        w.from_agent({"jsonrpc": "2.0", "id": 1, "result": {"stopReason": "end_turn"}})
        expect("wake: a first turn is passed as it comes, and nothing of it is drawn twice", first == [chunk] and w.poll() == [], [first, w.poll()])
        version = {"CommandLine": "python --version", "WaitMsBeforeAsync": 5000}
        add({"type": "SYSTEM_MESSAGE", "content": "[Message] task finished"}, {"type": "PLANNER_RESPONSE", "tool_calls": [{"name": "run_command", "args": version}]})
        out = w.poll(now=1000.0)
        card = out[0]["params"]["update"] if out else {}
        wake_id = card.get("toolCallId")
        expect("wake: a call agy makes between turns is drawn as it starts", kinds(out) == [("tool_call", "in_progress")] and card.get("title") == "python --version" and card.get("kind") == "execute" and "name" not in card, out)
        expect("wake: a call without a result is named once, after a while", w.poll(now=1005.0) == [] and [m["params"]["update"].get("title") for m in w.poll(now=1030.0)] == [WAITING_TITLE] and w.poll(now=1060.0) == [])
        add({"type": "GENERIC", "status": "DONE", "content": "Created At: x\nCompleted At: y\nCommand exited with code 1.\n\nCommand output:\nboom\n"}, {"type": "PLANNER_RESPONSE", "content": "WOKE"})
        left["s1"] = [{"title": "Maintenance check (Stop hook)", "text": "Reflect."}]
        add({"type": "SYSTEM_MESSAGE", "content": "Stop hook blocked termination: Reflect."}, {"type": "PLANNER_RESPONSE", "content": "No maintenance needed."})
        out = w.poll()
        done = out[0]["params"]["update"] if out else {}
        expect("wake: its result, the words after it, and the stop hook's card in their order", kinds(out) == [("tool_call_update", "failed"), ("agent_message_chunk", None), ("tool_call", "completed"), ("agent_message_chunk", None)] and done.get("toolCallId") == wake_id and done.get("content") == [_text_block("boom\n")] and out[1]["params"]["update"]["content"]["text"] == "WOKE" and out[2]["params"]["update"]["title"] == "Maintenance check (Stop hook)", out)
        # the next prompt: agy hands over its own copy of all that, then starts the turn
        asked = {"CommandLine": "git push", "WaitMsBeforeAsync": 5000}
        add({"type": "PLANNER_RESPONSE", "tool_calls": [{"name": "run_command", "args": asked}]})
        w.from_client({"jsonrpc": "2.0", "id": 2, "method": "session/prompt", "params": {"sessionId": "s1", "prompt": []}})
        late = [
            update({"sessionUpdate": "tool_call", "toolCallId": "real-1", "name": "run_command", "args": dict(version), "status": "completed", "kind": "execute", "title": "python --version"}),
            json.loads(json.dumps(chunk)),
            update({"sessionUpdate": "tool_call", "toolCallId": "real-2", "name": "run_command", "args": dict(asked), "status": "pending", "kind": "execute", "title": "git push"}),
        ]
        expect("wake: agy's late copy of it is dropped", [w.from_agent(m)[0] for m in late] == [[], [], []])
        perm = {"jsonrpc": "2.0", "id": "p", "method": "session/request_permission", "params": {"sessionId": "s1", "toolCall": {"toolCallId": "real-2", "name": "run_command", "args": dict(asked), "status": "pending", "kind": "execute", "title": "git push"}, "options": options}}
        out, _ = w.from_agent(perm)
        drawn = out[0]["params"]["update"].get("toolCallId") if len(out) == 2 else None
        expect("wake: a permission request kept back lands on the card drawn for that call", kinds(out) == [("tool_call", "in_progress"), "session/request_permission"] and drawn and out[1]["params"]["toolCall"]["toolCallId"] == drawn, out)
        out, _ = w.from_agent(update({"sessionUpdate": "tool_call_update", "toolCallId": "real-2", "name": "run_command", "args": dict(asked), "status": "completed", "kind": "execute", "title": "git push", "rawOutput": {"output": "ok", "exit_code": 0}}))
        expect("wake: and so does what agy then says of that call", len(out) == 1 and out[0]["params"]["update"]["toolCallId"] == drawn and out[0]["params"]["update"]["status"] == "completed", out)
        add({"type": "GENERIC", "status": "DONE", "content": "Command exited with code 0.\n\nCommand output:\nok\n"}, {"type": "PLANNER_RESPONSE", "content": "PUSHED"}, {"type": "USER_INPUT", "content": "next"})
        mark = update({"sessionUpdate": "user_message_chunk", "content": {"type": "text", "text": "next"}})
        out, _ = w.from_agent(json.loads(json.dumps(mark)))
        expect("wake: the rest is drawn before the new turn starts, the joined call not a second time", kinds(out) == [("agent_message_chunk", None), ("user_message_chunk", None)] and out[0]["params"]["update"]["content"]["text"] == "PUSHED", out)
        expect("wake: the new turn passes as it comes", w.from_agent(json.loads(json.dumps(chunk))) == ([chunk], []) and w.poll() == [])
        add({"type": "PLANNER_RESPONSE", "content": "answer"})
        w.from_agent({"jsonrpc": "2.0", "id": 2, "result": {"stopReason": "end_turn"}})
        add({"type": "PLANNER_RESPONSE", "tool_calls": [{"name": "run_command", "args": {"CommandLine": "sleep 600"}}]}, {"type": "GENERIC", "status": "RUNNING", "content": "Tool is running as a background task"})
        out = w.poll()
        expect("wake: a command it sends to the background is closed as backgrounded", kinds(out) == [("tool_call", "in_progress"), ("tool_call_update", "completed")] and out[1]["params"]["update"]["content"] == [_text_block(BACKGROUND_NOTE)], out)
        w.session("s1").mode = "auto"
        add({"type": "PLANNER_RESPONSE", "tool_calls": [{"name": "run_command", "args": {"CommandLine": "render"}}]})
        expect("wake: in auto mode a long call is not named as waiting", kinds(w.poll(now=2000.0)) == [("tool_call", "in_progress")] and w.poll(now=2100.0) == [])
        gone = Adapter(transcripts=lambda sid: Path(tmp) / "none.jsonl")
        gone.from_client({"jsonrpc": "2.0", "id": 1, "method": "session/prompt", "params": {"sessionId": "s1", "prompt": []}})
        gone.from_agent({"jsonrpc": "2.0", "id": 1, "result": {"stopReason": "end_turn"}})
        gone.from_client({"jsonrpc": "2.0", "id": 2, "method": "session/prompt", "params": {"sessionId": "s1", "prompt": []}})
        expect("wake: without a transcript to read, agy's late copy is passed, not lost", gone.from_agent(json.loads(json.dumps(chunk))) == ([chunk], []))

    # Tern starts this script with `python -I`: it must load without its own directory on the path
    isolated = subprocess.run([sys.executable, "-I", os.path.abspath(__file__), "--loads"], capture_output=True, text=True, cwd=str(Path.home()))
    expect("loads under python -I, as Tern starts it", isolated.returncode == 0, isolated.stderr[-300:])
    return 0 if ok else 1


def main() -> int:
    argv = sys.argv[1:]
    if argv[:1] == ["--check"]:
        return check()
    if argv[:1] == ["--loads"]:
        return 0
    return serve(argv)


if __name__ == "__main__":
    sys.exit(main())
