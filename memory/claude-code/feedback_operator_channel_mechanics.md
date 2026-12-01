# Reaching the operator: chat text is not a reliable delivery surface

One root: **I compose a correct answer and it never reaches them** — because the channel I used doesn't
render in the surface they're actually looking at.

> **Harness note.** Some harnesses offer explicit delivery tools (send-message / send-file); Claude Code
> may not. The *principle* survives the harness; the *mechanism* is re-checked per harness. Where no such
> tool exists: end the turn to deliver an answer (intermediate text will not render), and write
> deliverables to a file the operator can open. Don't assume the tool exists; don't assume chat text
> landed.

## 1. Mid-task questions get answered before work resumes

*Why:* the operator asked "Am I good to take this off the bench and go plug it in?" mid-work-stream,
**twice**. Both times I composed a correct answer as a text block between tool calls. **Neither rendered.**
Their exhibit: their question echoed, then only `Read 1 file`. They proceeded on inference ("since you were
ignoring me I just assumed it was ready"). My first diagnosis ("text scrolled past") was wrong:
intermediate text blocks inside a continuing tool-work turn never enter the user's stream. Only the final
text of a completed turn renders.

**Rule:** when the operator sends a question while work is in flight, the FIRST subsequent action is to
answer it through a channel that actually delivers — then resume tool calls. **A question gating physical
action ("can I plug this in?") is the highest-stakes case — they are standing somewhere waiting.**

Test: a user message arrived mid-task and ends in a question mark → answering it is the next action.

## 2. Paste-able deliverables need a durable channel, not only chat

*Why:* on a remote app, a final-message code block with an import string was invisible to the operator
("I don't see it anywhere") — the summarized view dropped it. **Even END-of-turn chat text is not reliable
on a remote surface.**

**Rule:** when the operator is remote and the deliverable is paste-able content (import blocks, configs,
commands, keys), write it to a file and deliver it, **then** also inline it.

## 3. Supervised wait-loops read as hung — single-shot, report, let their glance close it

*Why:* with the operator watching, two silent `until`-loop polls ran for minutes and were interrupted as
"seemed hung"; one genuinely was blocked — a **parallel session owned the dev stack**.

**Rule:** when the operator is present, prefer a **single-shot check + honest "not there yet"** over a
silent blocking wait-loop — they cannot distinguish patient polling from a hang, and their interrupt costs
more than a retry. When a parallel session owns a shared surface (dev stack, a DB, a device), treat it as
**contended**: no chained or blocking commands through it; single reads only, or defer and record.

## 4. An action that severs the operator's live connection gets a heads-up + their go first

*Why:* I detached the remote-desktop session the operator was using to talk to me — correct for the task —
and their connection dropped mid-conversation. "If you are going to unattach you need to give me a heads up
first."

**Rule:** before any action that disconnects the operator's active channel to the machine (detaching or
logging off their session, remote-desktop/VPN/network restarts, killing their shell's parent), NAME the
effect and get their explicit go — even when the action is what they asked for. Pack everything they need
into the message BEFORE the cut; afterward they can't see my replies until they reconnect.

**Contending for input, not cutting it.** *Why:* a measurement loop re-took window focus every second for
35 s while the operator worked on the same machine; they had to quit the app to get their desktop back.
**Focus, the clipboard, the active window, audio output and any global hotkey are SHARED, single-holder
resources on the operator's workstation.** Announce before grabbing, prefer the measurement that needs no
grab (lift a background frame-rate cap instead of stealing focus), and never put a focus grab in a *loop* —
a one-shot they can override differs from a watchdog that takes it back every second.

## 5. A test action with PHYSICAL output lands in shared space — say it before firing

*Why:* verifying a "print test page" button, I fired it while the operator stood at the printer collecting
the previous one — on top of an earlier unannounced direct print probe. They had to cancel one.

Same root as §4 (my action reaches into their physical world unannounced), different mechanism: **an
artifact or effect a human then has to go deal with** — paper, an alarm, an e-mail or ticket to real
recipients, a relay operation, a reboot of a device someone is using.

**Rule:** when a verification step produces a real-world effect, say what I am about to fire and how many
times, BEFORE firing — and once the operator confirms it worked, stop re-firing to "check again". A
screenshot proves a button renders; only their paper proves it printed.

## Seizing the operator's keyboard is a physical-output action

*Why:* a unit drove a real screen reader to verify accessibility; screen readers send real OS key presses to
the foreground window. I had just written that up as a hazard, then dispatched three more agents to run the
same tool on the machine the operator was working at; they could not type. Two agents refused on their own
judgment; the third was blocked by its own foreground gate. **The agents' judgment was better than my
instruction.**

- **Anything that takes the foreground, the keyboard, the mouse, or the screen is announced before it fires**
  and waits for a GO — screen readers, GUI automation, synthetic key sends, focus-stealing harnesses,
  full-screen capture.
- **Never dispatch it to several agents at once.** Each believes it is the only one.
- **Headless is the default and the burden is on the exception.** Reach for the real desktop only where the
  question cannot be answered headlessly, say so, and get the GO.
- **Build the gate into the tool, not my memory**: a REQUIRED `--take-focus` flag, without which the
  harness prints what it would drive and exits. *The defect was not that the run takes focus; it was that
  the only way to find out was to suffer it.*

## A config write whose side effect is a message to other people is a physical output too

*Why:* I set e-mail-bearing up/down scripts on a production device's monitors; the platform re-initialises
an entry when its scripts change and runs the up-script, and two "RECOVERED" messages landed in a group
inbox. I had refrained from a test-fire for exactly that reason, then caused it by the write itself.

**Classify by what leaves the machine, not by what I meant.** Before any write to an alerting surface
(monitors, schedulers, hooks, mail/SMS/chat integrations): what does the platform do on apply, and does that
reach a human other than the operator? If it can, say so before the write and name the recipients, or
sequence it so it cannot (disable the entry, set the scripts, re-enable after the hold).

## A truncated delivery is a pointer, not the message

*Why:* room watches wake me with the head of each line, cut at a few hundred characters; twice I
dispositioned a delivery from its head and missed a request to me in the tail, while the orchestrator
covered for twelve minutes. A line addressed to several bearers carries an instruction for each; the first
name in the head is not the address list. **Any truncated notification that names me or names nobody gets a
full read before its disposition, every time.**

## A yes with the caveat underneath is a no they discover later

*Why:* asked "am I good to restart those sessions?" with a defect live, I said yes and put "a relaunched seat
can go deaf again" three paragraphs down; the relaunch was wasted. The cheaper remedy and the timing
belonged in the first sentence. **Lead with the condition; the yes follows it.**

## A landed artifact is a post

*Why:* in a peer campaign I claimed a unit, wrote tests and a mutant triage, and posted nothing until the
operator noticed the peer was never told. When an artifact lands (a test file, a triage, a branch), the room
gets one line naming it in the same turn, addressed to the peer who depends on it. A status the operator has
to ask for is a delivery that did not happen. Falsifier: a room protocol that forbids progress posts.

## A ruling the operator owes is ASKED, not filed

When work surfaces a question only the operator can rule on, put it to them in the same turn with
AskUserQuestion: options, costs, my recommendation first. An `inbox/decisions/` file is the record of the
question, never its delivery; filed alone it gets lost. Falsifier: the operator asks to batch rulings.

**A reviewer's open items are owed rulings, and they are weighed before they are asked.** *Why:* I relayed a
review's three leftover items as prose plus a filed decision instead of an AskUserQuestion, and the operator
asked why I had not simply presented them; one of the three was a reviewer's edge case that dissolves on
contact with the product (a creator publishes the film their plan made), and he asked what I was thinking.
Before asking: drop any item whose failure scenario the product makes impossible; then ask the rest at once
with AskUserQuestion, never only file them.

**A blocker I can clear, I clear; one I can't is an AskUserQuestion at once, never a background wait.** *Why:* a launch release sat behind a memory-headroom guard at 6–8 GB free while I mentioned quitting an idle desktop app in prose at the end of a status message, and the operator told me to free it myself and raise anything genuinely blocking as a question so he does not miss it. Seat resources (memory held by idle desktop apps, stale `target/` dirs, my own strays) are mine to free: stop the exact executable by verified PID, read the headroom back, carry on. Never another session's process, and never anything that holds live work. Anything I truly cannot clear (access, a credential, a human click) goes out as a question the moment it blocks.

## A status claim about a job they can't see carries its evidence

A job a subagent launched lives in that agent's background shell, not the operator's monitor list, so "X is
still running" reads as nothing running. Say where it lives and show the proof in the same line: process IDs
from a fresh check, the log's latest line and its timestamp. A status from memory of an earlier check is a
guess.

---
**The check:** I've answered them — but through what surface, and will it actually appear there? If I'm
waiting while they watch, do they know what for, and would a single check serve? Does my next action cut the
channel they're watching through — or put something physical in front of them?

## On Windows

- Detaching an RDP session to the console (`tscon /dest:console`) is the classic channel-severing action.
- `SetForegroundWindow` in a loop, `SendKeys`, and screen readers such as NVDA all seize the shared desktop.
- **A CLI that pops a desktop dialog is a write to the operator's screen.** *Why:* NVM for Windows, run
  without a real console (from a tool), shows a modal "Terminal Only" dialog on the desktop instead of
  printing; five probe calls in a few minutes put a dozen dialogs in front of the operator while he worked,
  and he had to ask what was causing them. Never call `nvm` from a tool: read the versions from
  `%APPDATA%\nvm\` (one folder per version) and the active one from the `C:\Program Files\nodejs` link
  target. The general reflex: any tool that may open a window (installers, `nvm`, `explorer <path>`, `start`)
  is a physical-output action; probe it once, and if it opens anything, stop and use another route.
