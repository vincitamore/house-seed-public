#!/usr/bin/env python3
"""Hermes ACP stdio wrapper for Tern (`tern acp hermes`).

Spawns `hermes-acp` with stdio passthrough while rendering the Hermes welcome
banner (`HERMES_AGENT_LOGO` + `HERMES_CADUCEUS` + Available Tools & Skills panel
from `hermes_cli.banner.build_welcome_banner`) in parallel during ACP startup.
As soon as `session/new` (`configOptions`) is sent to Tern, replaces `main.e0.lockup`
inside Tern's `main.e0` (`omp.welcome`) TSP card with the full Hermes banner via
the parent `tern.com` console (`CONOUT$`). When the first prompt is submitted,
`tern acp` deletes `main.e0`, retiring the welcome banner cleanly.
"""
from __future__ import annotations

import ctypes
import ctypes.wintypes as wt
import io
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path


def _find_hermes_acp_exe() -> str:
    if os.name == "nt":
        local_app = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        p = Path(local_app) / "hermes" / "bin" / "hermes-acp.exe"
        if p.is_file():
            return str(p)
    for cand in ("~/.local/bin/hermes-acp", "~/.hermes/bin/hermes-acp"):
        p = Path(os.path.expanduser(cand))
        if p.is_file():
            return str(p)
    return shutil.which("hermes-acp") or "hermes-acp"


def _find_hermes_agent_root() -> Path | None:
    if os.name == "nt":
        local_app = os.environ.get("LOCALAPPDATA") or os.path.expanduser("~/AppData/Local")
        cand = Path(local_app) / "hermes" / "hermes-agent"
        if (cand / "hermes_cli" / "banner.py").is_file():
            return cand
    for p in (
        Path.home() / ".hermes" / "hermes-agent",
        Path.home() / ".local" / "share" / "hermes" / "hermes-agent",
    ):
        if (p / "hermes_cli" / "banner.py").is_file():
            return p
    return None


def _find_console_ancestor_pid() -> int | None:
    """Walk parent PIDs via CreateToolhelp32Snapshot to find tern.com or the shell."""
    if os.name != "nt":
        return None
    k32 = ctypes.windll.kernel32
    TH32CS_SNAPPROCESS = 0x00000002

    class PROCESSENTRY32W(ctypes.Structure):
        _fields_ = [
            ("dwSize", wt.DWORD),
            ("cntUsage", wt.DWORD),
            ("th32ProcessID", wt.DWORD),
            ("th32DefaultHeapID", ctypes.c_size_t),
            ("th32ModuleID", wt.DWORD),
            ("cntThreads", wt.DWORD),
            ("th32ParentProcessID", wt.DWORD),
            ("pcPriClassBase", wt.LONG),
            ("dwFlags", wt.DWORD),
            ("szExeFile", wt.WCHAR * 260),
        ]

    snap = k32.CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0)
    if snap == ctypes.c_void_p(-1).value:
        return None
    try:
        pe = PROCESSENTRY32W()
        pe.dwSize = ctypes.sizeof(PROCESSENTRY32W)
        table: dict[int, tuple[int, str]] = {}
        if k32.Process32FirstW(snap, ctypes.byref(pe)):
            while True:
                table[int(pe.th32ProcessID)] = (int(pe.th32ParentProcessID), pe.szExeFile.lower())
                if not k32.Process32NextW(snap, ctypes.byref(pe)):
                    break
        cur = os.getpid()
        for _ in range(12):
            info = table.get(cur)
            if not info:
                break
            ppid, name = info
            if name in ("tern.com", "powershell.exe", "pwsh.exe", "cmd.exe", "bash.exe", "zsh.exe"):
                return cur
            if ppid <= 0 or ppid == cur:
                break
            cur = ppid
    finally:
        k32.CloseHandle(snap)
    return None


def _render_hermes_banner_ansi(cwd: str, cols: int = 102) -> tuple[str, str] | None:
    try:
        root = _find_hermes_agent_root()
        if root is None:
            return None
        for k in ("PYTHONHOME", "PYTHONPATH", "VIRTUAL_ENV"):
            os.environ.pop(k, None)
        if str(root) not in sys.path:
            sys.path.insert(0, str(root))
        sys._hermes_pin_default_home = True  # type: ignore[attr-defined]
        import hermes_bootstrap  # type: ignore
        if not os.environ.get("HERMES_HOME"):
            from hermes_constants import get_default_hermes_root  # type: ignore
            os.environ["HERMES_HOME"] = str(get_default_hermes_root())

        from rich.console import Console  # type: ignore
        from hermes_cli import banner as hb  # type: ignore
        from hermes_cli.config import load_config  # type: ignore

        os.environ["COLUMNS"] = str(cols)
        cfg = hb._quiet(load_config) or {}
        model_cfg = cfg.get("model")
        if isinstance(model_cfg, dict):
            model = str(model_cfg.get("default") or model_cfg.get("name") or "claude-opus-5-5")
            provider = str(model_cfg.get("provider") or "Nous Research")
        elif isinstance(model_cfg, str) and model_cfg.strip():
            model = model_cfg.strip()
            provider = "Nous Research"
        else:
            model = "claude-opus-5-5"
            provider = "Nous Research"

        from rich.panel import Panel  # type: ignore
        from rich.table import Table  # type: ignore

        logo_buf = io.StringIO()
        logo_con = Console(
            file=logo_buf,
            force_terminal=True,
            color_system="truecolor",
            width=104,
            highlight=False,
            legacy_windows=False,
        )
        bskin = hb._quiet(hb._active_skin)
        logo_con.print(getattr(bskin, "banner_logo", None) or hb.HERMES_AGENT_LOGO)

        accent = hb._skin_color("banner_accent", "#FFBF00")
        dim = hb._skin_color("banner_dim", "#B8860B")
        text = hb._skin_color("banner_text", "#FFF8DC")

        snap = hb.load_banner_snapshot(None)
        if snap:
            tools = snap.get("tools") or []
            toolset_map = snap.get("toolset_map") or {}
            get_ts = lambda n: toolset_map.get(n, "other")
            avail = snap.get("availability") or {}
            skills_by_cat = snap.get("skills_by_category") or {}
        else:
            try:
                from model_tools import get_tool_definitions, get_toolset_for_tool  # type: ignore
                tools = get_tool_definitions(quiet_mode=True) or []
                get_ts = get_toolset_for_tool
            except Exception:
                tools = []
                get_ts = lambda _n: "other"
            avail = {}
            skills_by_cat = hb.get_available_skills()

        # Keep the panel <= 20 lines so Tern's `.sf-ansi` (20-line clamp) shows top & bottom borders whole
        caduceus_art = getattr(bskin, "banner_hero", None) or hb.HERMES_CADUCEUS
        left_lines = [caduceus_art] + hb._banner_left_lines(
            model, cwd, None, None, provider, accent=accent, dim=dim
        )

        all_tool_lines = hb._banner_tool_lines(
            tools,
            avail.get("unavailable_toolsets", []),
            get_ts,
            lazy_tools=set(avail.get("lazy_tools", [])),
            disabled_tools=set(avail.get("disabled_tools", [])),
            accent=accent,
            dim=dim,
            text=text,
        )
        # Cap tool lines to header + 6 toolsets + overflow (8 lines)
        if len(all_tool_lines) > 8:
            right_lines = all_tool_lines[:7] + [all_tool_lines[-1]]
        else:
            right_lines = all_tool_lines

        right_lines.append(f"[bold {accent}]Available Skills[/]")
        os.environ["COLUMNS"] = "102"
        all_skill_lines = hb._banner_skill_lines(skills_by_cat, True, dim=dim, text=text)
        total_cats = len(skills_by_cat)
        if len(all_skill_lines) > 7:
            right_lines.extend(all_skill_lines[:6])
            right_lines.append(f"[dim {dim}](and {total_cats - 6} more categories...)[/]")
        else:
            right_lines.extend(all_skill_lines)
        total_skills = sum(len(v) for v in skills_by_cat.values())
        right_lines.append(f"[dim {dim}]{len(tools)} tools · {total_skills} skills · /help for commands[/]")

        layout_table = Table.grid(padding=(0, 2))
        layout_table.add_column("left", justify="left")
        layout_table.add_column("right", justify="left")
        layout_table.add_row("\n".join(left_lines), "\n".join(right_lines))
        version_label = hb.format_banner_version_label()
        outer_panel = Panel(
            layout_table,
            title=f"[bold {hb._skin_color('banner_title', '#FFD700')}]{version_label}[/]",
            border_style=hb._skin_color("banner_border", "#CD7F32"),
            padding=(0, 1),
        )

        panel_buf = io.StringIO()
        panel_con = Console(
            file=panel_buf,
            force_terminal=True,
            color_system="truecolor",
            width=102,
            highlight=False,
            legacy_windows=False,
        )
        panel_con.print(outer_panel)

        clean = lambda s: re.sub(r"\x1b\]8;[^\x1b\x07]*(?:\x1b\\|\x07)", "", s.strip("\r\n"))
        return clean(logo_buf.getvalue()), clean(panel_buf.getvalue())
    except Exception:
        return None


def _write_apc_to_pane(apc_bytes: bytes) -> bool:
    if os.name == "nt":
        target_pid = _find_console_ancestor_pid()
        if not target_pid:
            return False
        k32 = ctypes.windll.kernel32
        k32.FreeConsole()
        if not k32.AttachConsole(target_pid):
            return False
        GENERIC_READ = 0x80000000
        GENERIC_WRITE = 0x40000000
        FILE_SHARE_READ = 1
        FILE_SHARE_WRITE = 2
        OPEN_EXISTING = 3
        h = k32.CreateFileW(
            "CONOUT$",
            GENERIC_READ | GENERIC_WRITE,
            FILE_SHARE_READ | FILE_SHARE_WRITE,
            None,
            OPEN_EXISTING,
            0,
            None,
        )
        if h == ctypes.c_void_p(-1).value:
            return False
        try:
            mode = wt.DWORD()
            if k32.GetConsoleMode(h, ctypes.byref(mode)):
                k32.SetConsoleMode(h, mode.value | 0x0004)
            written = wt.DWORD()
            return bool(k32.WriteFile(h, apc_bytes, len(apc_bytes), ctypes.byref(written), None))
        finally:
            k32.CloseHandle(h)
    else:
        try:
            with open("/dev/tty", "wb", buffering=0) as tty:
                tty.write(apc_bytes)
            return True
        except OSError:
            return False


def main() -> None:
    acp_exe = _find_hermes_acp_exe()
    if any(flag in sys.argv[1:] for flag in ("--version", "--check", "--setup", "--setup-browser")):
        res = subprocess.run([acp_exe, *sys.argv[1:]])
        sys.exit(res.returncode)

    banner_ready = threading.Event()
    banner_box: list[tuple[str, str] | None] = [None]

    def _prewarm_banner() -> None:
        banner_box[0] = _render_hermes_banner_ansi(os.getcwd(), cols=102)
        banner_ready.set()

    threading.Thread(target=_prewarm_banner, name="hermes-banner-prewarm", daemon=True).start()

    proc = subprocess.Popen(
        [acp_exe, *sys.argv[1:]],
        stdin=sys.stdin,
        stdout=subprocess.PIPE,
        stderr=sys.stderr,
    )

    def _inject_when_ready() -> None:
        banner_ready.wait(timeout=8.0)
        pair = banner_box[0]
        if not pair:
            return
        logo_ansi, panel_ansi = pair
        time.sleep(0.35)
        frame = {
            "sf": "acp",
            "s": 99,
            "ops": [
                ["set", "main.e0", {"role": "hermes.welcome"}],
                ["del", "main.e0.lockup"],
                [
                    "add",
                    "main.e0.logo",
                    "main.e0",
                    "main.e0.tip",
                    {
                        "id": "main.e0.logo",
                        "k": "ansi",
                        "p": {"text": logo_ansi},
                    },
                ],
                [
                    "add",
                    "main.e0.panel",
                    "main.e0",
                    "main.e0.tip",
                    {
                        "id": "main.e0.panel",
                        "k": "ansi",
                        "p": {"text": panel_ansi},
                    },
                ],
            ],
        }
        payload = json.dumps(frame, ensure_ascii=True)
        apc = f"\x1b_tsp;f;{payload}\x1b\\".encode("ascii")
        _write_apc_to_pane(apc)

    injected = False
    assert proc.stdout is not None
    for raw in iter(proc.stdout.readline, b""):
        sys.stdout.buffer.write(raw)
        sys.stdout.buffer.flush()
        if not injected and b"configOptions" in raw and b"sessionId" in raw:
            injected = True
            threading.Thread(target=_inject_when_ready, name="hermes-banner-inject", daemon=True).start()

    sys.exit(proc.wait())


if __name__ == "__main__":
    main()
