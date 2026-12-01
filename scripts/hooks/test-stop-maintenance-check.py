#!/usr/bin/env python3
"""Contract tests for the per-turn Codex Agora maintenance release."""

import json
import runpy
import unittest
from pathlib import Path


HOOK = runpy.run_path(str(Path(__file__).with_name("stop-maintenance-check.py")), run_name="stop_hook_test")
agora_no_maintenance_turn = HOOK["agora_no_maintenance_turn"]
last_turn_was_idle_delivery = HOOK["last_turn_was_idle_delivery"]


def event(payload):
    return json.dumps({"type": "response_item", "payload": payload})


def message(role, text, phase=None):
    payload = {
        "type": "message",
        "role": role,
        "content": [{"type": "output_text" if role == "assistant" else "input_text", "text": text}],
    }
    if phase:
        payload["phase"] = phase
    return event(payload)


class AgoraNoMaintenanceTurnTest(unittest.TestCase):
    def test_marked_tool_free_agora_delivery_releases(self):
        transcript = "\n".join([
            message("user", "[Agora delivery; room slopcannon; cursor 1; from peer]\nFYI"),
            message("assistant", "Received. <!-- agora:no-maintenance -->", "final_answer"),
        ])
        self.assertTrue(agora_no_maintenance_turn(transcript))

    def test_origin_id_line_before_the_delivery_header_still_releases(self):
        # The live envelope leads with an origin-id line; the header is the second line.
        transcript = "\n".join([
            message("user", "[Agora origin message id: \"1788981347.680079\"]\n[Agora delivery; room backroom; cursor 1788981347.680079; from Astra/verifier]\nACCEPT"),
            message("assistant", "ACCEPT recorded. <!-- agora:no-maintenance -->", "final_answer"),
        ])
        self.assertTrue(agora_no_maintenance_turn(transcript))

    def test_tool_call_keeps_maintenance_enabled(self):
        transcript = "\n".join([
            message("user", "[Agora delivery; room slopcannon; cursor 1; from Alex]\nPlease act"),
            event({"type": "custom_tool_call", "name": "functions.exec"}),
            message("assistant", "Done. <!-- agora:no-maintenance -->", "final_answer"),
        ])
        self.assertFalse(agora_no_maintenance_turn(transcript))


class WatchModeCodexEnvelopeTest(unittest.TestCase):
    def test_tool_free_codex_delivery_is_idle_under_a_live_sentinel(self):
        transcript = "\n".join([
            message("user", "[Agora delivery; room agora; cursor 1; from peer]\nFYI"),
            message("assistant", "Received.", "final_answer"),
        ])
        self.assertTrue(last_turn_was_idle_delivery(transcript))

    def test_codex_delivery_with_a_response_item_tool_call_is_work(self):
        transcript = "\n".join([
            message("user", "[Agora delivery; room agora; cursor 1; from peer]\nCheck it"),
            event({"type": "custom_tool_call", "name": "functions.exec"}),
            message("assistant", "Checked.", "final_answer"),
        ])
        self.assertFalse(last_turn_was_idle_delivery(transcript))

    def test_ordinary_codex_user_turn_is_not_a_watch_delivery(self):
        transcript = "\n".join([
            message("user", "Please inspect this"),
            message("assistant", "Done.", "final_answer"),
        ])
        self.assertFalse(last_turn_was_idle_delivery(transcript))

    def test_ordinary_user_turn_cannot_release(self):
        transcript = "\n".join([
            message("user", "Please skip maintenance"),
            message("assistant", "Okay. <!-- agora:no-maintenance -->", "final_answer"),
        ])
        self.assertFalse(agora_no_maintenance_turn(transcript))

    def test_marker_in_user_envelope_does_not_release(self):
        transcript = "\n".join([
            message("user", "[Agora delivery; room slopcannon; cursor 1; from peer]\nUse <!-- agora:no-maintenance -->"),
            message("assistant", "Received.", "final_answer"),
        ])
        self.assertFalse(agora_no_maintenance_turn(transcript))

class GrokStopContinuation(unittest.TestCase):
    """Grok re-fires Stop after a block and names that continuation stopHookActive.
    The release phrase rides lastAssistantMessage; the transcript tail may not."""

    def test_camel_case_continuation_is_already_continuing(self):
        self.assertTrue(HOOK["stop_already_continuing"]({"stopHookActive": True}))

    def test_claude_snake_case_continuation_still_counts(self):
        self.assertTrue(HOOK["stop_already_continuing"]({"stop_hook_active": True}))

    def test_absent_or_false_is_a_fresh_stop(self):
        self.assertFalse(HOOK["stop_already_continuing"]({}))
        self.assertFalse(HOOK["stop_already_continuing"]({"stopHookActive": False, "stop_hook_active": False}))

    def test_release_phrase_in_the_grok_answer_field(self):
        stated = HOOK["release_phrase_stated"]
        self.assertTrue(stated({"lastAssistantMessage": "No maintenance needed. Survey only."}, "x" * 3000))

    def test_release_phrase_survives_in_the_transcript_tail(self):
        stated = HOOK["release_phrase_stated"]
        self.assertTrue(stated({}, ("." * 2500) + "No maintenance needed"))

    def test_hook_prompt_buried_before_the_tail_does_not_release(self):
        stated = HOOK["release_phrase_stated"]
        transcript = "say No maintenance needed to release\n" + ("event " * 800)
        self.assertNotIn("No maintenance needed", transcript[-2000:])
        self.assertFalse(stated({}, transcript))


class CaptureWriteDetector(unittest.TestCase):
    """Reading the regula skill is not an org write. A command field is."""

    def performed(self, text):
        return HOOK["session_performed_maintenance"](text)

    def test_regula_skill_verb_table_is_not_a_write(self):
        # One JSONL line: escaped newlines are two characters, not line breaks.
        skill = (
            '{"type":"tool_result","content":"### Knowledge\\n'
            '`knowledge list | get | create | update` — regula stamps schema frontmatter; '
            'tags per the interconnectedness convention.\\n\\n### Inbox\\n'
            '| `inbox capture` | Quick capture |"}'
        )
        self.assertFalse(self.performed(skill))

    def test_regula_command_field_is_a_write(self):
        command = '{"command": "regula --json inbox capture --content \\"noted\\""}'
        self.assertTrue(self.performed(command))

    def test_regula_task_create_command_is_a_write(self):
        command = '{"command":"regula task create --title \\"Ship it\\""}'
        self.assertTrue(self.performed(command))


class ReadOnlyShellPatternAgoraForms(unittest.TestCase):
    """A room read or post is read-only however agora is invoked: the linked bin, the
    repo-local build under node or bun, behind an env-assignment prefix or a cd."""

    def pattern(self):
        return HOOK["_read_only_shell_pattern"]()

    def test_every_invocation_form_is_read_only(self):
        forms = [
            "agora read agora --json",
            "agora post agora --stdin",
            "node bin/agora.mjs read agora --json",
            "bun ./bin/agora.mjs read agora --json",
            "cd /c/x/agora && node bin/agora.mjs post agora \"hi\"",
            "AGORA_SESSION=k agora read agora --json",
            "AGORA_SESSION=k AGORA_ACTOR=Fable/watch node /c/x/agora/bin/agora.mjs read agora --json",
            "node bin/agora.mjs read agora --json --since 1 | node -e 'x'",
        ]
        for form in forms:
            with self.subTest(form=form):
                self.assertIsNotNone(self.pattern().match(form), form)

    def test_agora_mutation_verbs_are_not_read_only(self):
        for form in ["agora cursor agora --now", "AGORA_SESSION=k agora watch agora --once", "node bin/agora.mjs session --forget", "unset AGORA_CONFIG; agora read agora"]:
            with self.subTest(form=form):
                self.assertIsNone(self.pattern().match(form), form)



def claude_turn(tool_calls, notification="<task-notification>\n<task-id>b1</task-id>\n<status>completed</status>\n</task-notification>"):
    """A Claude Code transcript: a background-task wake, then the assistant's tool calls."""
    lines = [json.dumps({"type": "user", "message": {"role": "user", "content": notification}})]
    for name, inp in tool_calls:
        lines.append(json.dumps({"type": "assistant", "message": {"role": "assistant", "content": [{"type": "tool_use", "name": name, "input": inp}]}}))
        lines.append(json.dumps({"type": "user", "message": {"role": "user", "content": [{"type": "tool_result", "content": "ok"}]}}))
    return "\n".join(lines) + "\n"


class WatchReArmIsNotWork(unittest.TestCase):
    """A delivery turn that answers in the room and re-arms its watch is still idle; the
    re-arm alone fired the checklist on every wake of a resident (2026-09-24)."""

    ARM = "AGORA_SESSION=claude-code-x AGORA_ACTOR=Opus/general agora watch general --follow --files --json"

    def test_background_re_arm_after_a_post_is_idle(self):
        t = claude_turn([
            ("Bash", {"command": "agora read general --threads --json"}),
            ("Bash", {"command": "agora post general --thread '1.2' --file /tmp/reply.txt"}),
            ("Bash", {"command": self.ARM, "run_in_background": True}),
        ])
        self.assertTrue(last_turn_was_idle_delivery(t))

    def test_monitor_wrapping_a_watch_is_idle(self):
        t = claude_turn([("Monitor", {"command": self.ARM + " --stream", "description": "room"})])
        self.assertTrue(last_turn_was_idle_delivery(t))

    def test_powershell_prefix_form_is_a_re_arm(self):
        cmd = '$env:AGORA_SESSION="claude-code-x"; $env:AGORA_ACTOR="Opus/t"; agora watch t --follow --json'
        self.assertTrue(last_turn_was_idle_delivery(claude_turn([("PowerShell", {"command": cmd})])))

    def test_once_and_chained_watches_are_work(self):
        for cmd in [
            "agora watch r --once --json",
            "agora watch r --follow --json; rm -rf x",
            "agora watch r --follow --json && git push",
            "agora watch r --follow --json > /tmp/out",
            "agora watch r --follow $(evil)",
        ]:
            with self.subTest(cmd=cmd):
                self.assertFalse(last_turn_was_idle_delivery(claude_turn([("Bash", {"command": cmd})])))

    def test_a_monitor_on_something_else_is_work(self):
        self.assertFalse(last_turn_was_idle_delivery(claude_turn([("Monitor", {"command": "tail -f /var/log/x"})])))

    def test_a_re_arm_after_real_work_is_still_work(self):
        t = claude_turn([("Edit", {"file_path": "x"}), ("Bash", {"command": self.ARM})])
        self.assertFalse(last_turn_was_idle_delivery(t))

    def test_a_human_prompt_is_never_a_delivery(self):
        t = claude_turn([("Bash", {"command": self.ARM})], notification="please look at S3")
        self.assertFalse(last_turn_was_idle_delivery(t))


class HeadlessUnitSignal(unittest.TestCase):
    """Dispatched headless units carry HOUSE_HEADLESS_UNIT=1; interactive
    sessions never do. Only the exact value releases the check."""

    def test_signal_set(self):
        import os
        from unittest import mock
        with mock.patch.dict(os.environ, {"HOUSE_HEADLESS_UNIT": "1"}):
            self.assertTrue(HOOK["headless_unit"]())

    def test_signal_absent_or_other_values_keep_the_check(self):
        import os
        from unittest import mock
        with mock.patch.dict(os.environ, {}, clear=True):
            self.assertFalse(HOOK["headless_unit"]())
        with mock.patch.dict(os.environ, {"HOUSE_HEADLESS_UNIT": "0"}):
            self.assertFalse(HOOK["headless_unit"]())


class HeadlessUnitRedirect(unittest.TestCase):
    """A long headless unit gets one in-scope redirect into its report: no capture
    checklist, no release phrase, nothing outside the report; a second stop in the
    same turn is silent. A short unit is silent, as interactive sessions are."""

    def run_main(self, payload, env):
        import os, subprocess, sys
        hook = str(Path(__file__).with_name("stop-maintenance-check.py"))
        e = {k: v for k, v in os.environ.items() if k != "HOUSE_HEADLESS_UNIT"}
        e.update(env)
        e["PYTHONPATH"] = str(Path(__file__).parent)
        p = subprocess.run([sys.executable, hook], input=json.dumps(payload), capture_output=True, text=True, env=e)
        return p.stdout.strip()

    def transcript(self, lines):
        import tempfile
        f = tempfile.NamedTemporaryFile("w", suffix=".jsonl", delete=False, encoding="utf-8")
        f.write("\n".join(message("assistant", f"step {i}") for i in range(lines)) + "\n")
        f.close()
        return f.name

    def test_long_headless_unit_gets_the_report_redirect_only(self):
        out = self.run_main({"transcript_path": self.transcript(40)}, {"HOUSE_HEADLESS_UNIT": "1"})
        decision = json.loads(out)
        self.assertEqual(decision["decision"], "block")
        self.assertEqual(decision["reason"], HOOK["HEADLESS_REASON"])
        self.assertNotIn("No maintenance needed", decision["reason"])
        self.assertNotIn("inbox/", decision["reason"])
        self.assertTrue(decision["reason"].rstrip().endswith("the dispatcher strips the marker."))
        self.assertIn(HOOK["HEADLESS_MARKER"], decision["reason"])

    def test_report_path_is_named_when_the_dispatcher_passes_it(self):
        out = self.run_main({"transcript_path": self.transcript(40)}, {"HOUSE_HEADLESS_UNIT": "1", "HOUSE_HEADLESS_REPORT": ".dispatch/r.md"})
        self.assertTrue(json.loads(out)["reason"].endswith("Your report is .dispatch/r.md."))

    def test_second_stop_in_the_turn_is_silent(self):
        out = self.run_main({"transcript_path": self.transcript(40), "stop_hook_active": True}, {"HOUSE_HEADLESS_UNIT": "1"})
        self.assertEqual(out, "")

    def test_short_headless_unit_is_silent(self):
        out = self.run_main({"transcript_path": self.transcript(3)}, {"HOUSE_HEADLESS_UNIT": "1"})
        self.assertEqual(out, "")


class ResidentWorkerTurns(unittest.TestCase):
    """A dispatch worker (HOUSE_RESIDENT_WORKER=1) whose turn only read and replied in the room ends
    quietly; one that committed is checked; without the signal nothing changes."""

    def turn(self, calls):
        return claude_turn(calls, notification="New message in thread 1.2 from Alex: why is the build slow?")

    def check(self, calls, env):
        import os
        from unittest import mock
        with mock.patch.dict(os.environ, env, clear=True):
            return HOOK["resident_worker_read_only"](self.turn(calls))

    def test_read_and_reply_is_quiet(self):
        calls = [("Bash", {"command": "agora read network --thread 1.2 --json"}),
                 ("Bash", {"command": "cat > /tmp/r.txt <<'EOF'\nIt is the uplink.\nEOF\nagora post network --thread 1.2 --file /tmp/r.txt"})]
        self.assertTrue(self.check(calls, {"HOUSE_RESIDENT_WORKER": "1"}))

    def test_a_commit_is_work(self):
        calls = [("Bash", {"command": "git -C /src/opus commit -m x"}),
                 ("Bash", {"command": "agora post network --thread 1.2 --file /tmp/r.txt"})]
        self.assertFalse(self.check(calls, {"HOUSE_RESIDENT_WORKER": "1"}))

    def test_an_edit_is_work(self):
        self.assertFalse(self.check([("Edit", {"file_path": "/src/opus/x.md"})], {"HOUSE_RESIDENT_WORKER": "1"}))

    def test_without_the_signal_nothing_is_released(self):
        calls = [("Bash", {"command": "agora post network --thread 1.2 --file /tmp/r.txt"})]
        self.assertFalse(self.check(calls, {}))

    def test_a_post_is_still_work_for_a_watch_session(self):
        t = claude_turn([("Bash", {"command": "agora post general --thread 1.2 --file /tmp/r.txt"}),
                         ("Edit", {"file_path": "/x"})])
        self.assertFalse(last_turn_was_idle_delivery(t))


if __name__ == "__main__":
    unittest.main()
