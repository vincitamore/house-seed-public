---
name: feedback_verify_tool_works_before_steering_docs_to_it
description: "Don't edit a skill/doc to steer toward a tool until you've confirmed that tool actually works end-to-end"
metadata:
  node_type: memory
  type: feedback
---

When a decision says "Tool A is now canonical, retire Tool B," do NOT edit the skill/docs to steer future
sessions toward Tool A based on the decision alone. First **confirm Tool A actually works end-to-end**
against the real target (run its real verbs against a live target, with the real keystore/transport). Only
then update the steering docs.

**Why:** editing the steering ahead of confirmed capability sets up thrash — future sessions reach for the
canonical tool, it doesn't work, and you walk it back. A decision-doc is intent; a passing live invocation is
capability. Steer on capability.

**How to apply:** ratified-migration direction → verify the canonical tool live → *then* edit
skill/frontmatter/allowed-tools. (*Why:* during an MCP-to-CLI migration, the old tools stay in a skill's
allowed-tools and the "MCP is canonical" prose stays until the CLI is confirmed working for the surface being
steered to.)

**Sibling failure — verifying against a SYNTHETIC stand-in, not the real path.** *Why:* I built shell
tab-completion for a CLI and "verified end-to-end" against a temporary shim on PATH plus a manual eval — not
the operator's real install; it failed in their fresh window because the completer was never in their shell
profile. **For OS/shell-integration features (completion, hooks, PATH, profile/rc, service install), the
verification that counts is the REAL invocation path** — the real binary, the real shell-init file, a
genuinely fresh window/session. A synthetic harness proves the engine, never the integration. Test what the
user will actually run.

**Operator paste-ables are steering too.** *Why:* I handed the operator a one-liner I had never run; their
shell's argument passing ate the embedded double quotes and it failed in their window — and the same broken
command sat in a knowledge SOP I'd written minutes earlier. **Any command handed to the operator (or written
into a doc) gets run live first in a shell as close to theirs as possible.** Secrets don't block this:
verify by asserting shape — length, count, non-null — never by displaying the value. Prefer quote-free
constructions (e.g. `--output-type json | jq` over `--extract '["k"]'`), since quoting differs between the
operator's shells.

**A paste-able carries absolute paths.** *Why:* a command verified from the tree root failed from the
operator's home directory with MODULE_NOT_FOUND. Their shell's cwd is not mine. Every command handed over
names absolute paths, and the verification runs from a directory other than the tree root.

## A verb scripted for a timer is a paste-able that fires without you

*Why:* a test's rescue path ran a CLI verb I had written from a guess (`--thread <id> "<text>"` where the real
shape is `--thread <id> --message <text>`); the CLI refused on usage, the rescue never fired, and the test
reported a false negative. A command placed in a script that runs later is steering with nobody watching:
exercise it once, or at least read its usage, before arming the timer, and assert the invocation's exit in
the script so a usage error is loud.

**`--help` is itself an invocation: on a CLI that does not parse it, it RUNS the verb.** *Why:* `<daemon-cli>
dream --help` on a CLI that ignores unknown flags ran a live cycle: it spent metered model calls and one
action deleted four tracked reports (restored from git by enumerated paths). Before probing an unfamiliar
verb with side effects, read its usage where it cannot act: the source's argument parser, the README, or the
skill's operating table. `--help` is safe only on a CLI whose parser is known to handle it. **A hook, a daemon
or a filter is read, never tried** (*why:* a pre-receive hook given `--help` blocked on stdin until the
timeout).

## A test that SPAWNS a binary is green because THIS box has it installed

*Why:* three cells ran a real external CLI and passed locally; on both CI legs they failed "could not resolve
the executable". The local suite measured a machine, not the change.

- **A green suite is a statement about the machine it ran on, and the statement is invisible.**
- **Every spawn in a test names its executable explicitly** — an injected stub, or a path the test created.
  Inheriting the ambient environment is the defect, even when it is correct today.
- The tell before pushing: any cell that shells out to something the repository does not ship. If on a clean
  box it "resolves from PATH", it is not a test yet.

## A redaction that assumes the separator prints the secret

*Why:* to learn the variable names in a credential file I ran `sed -E 's/=.*/=<hidden>/'`; the file used
`KEY: …`, the pattern matched nothing, and a secret went into the session transcript and had to be revoked.
**A redaction is a transform that fails OPEN.** Inspect an unseen secret file by a projection that cannot
carry the value whatever the format — field names cut at the first `=` OR `:` plus value LENGTHS (`awk
-F'[:=]' '{print $1, length($2)}'`), or a line count — never by a substitution that hides the value only when
its pattern matches.

## Test a fix by a fresh end-to-end run, never by nursing old artifacts

*Why:* hours went into making two old clips attach through a chain of stale state, each iteration a
multi-minute build, while the operator's point stood: start a new project and run the whole thing with the
new code. A fresh run exercises the whole path and its state is known; old artifacts carry every earlier
bug's residue. **When a verification step starts needing diagnostics about the fixture rather than the fix,
stop and make a new fixture.**

## On Windows

- **A shell-profile edit reaches ONE edition.** Windows has two PowerShells with separate CurrentUser
  profiles — PowerShell 7 (`Documents\PowerShell\Microsoft.PowerShell_profile.ps1`) and Windows PowerShell
  5.1 (`Documents\WindowsPowerShell\…`). The agent's session is often pwsh 7; the operator's default window
  is often 5.1. Install shell integration into BOTH (or detect the one they open), and verify by spawning
  `powershell.exe` AND `pwsh` children that load their own profile — `$PROFILE` names only one.
- PowerShell's native-argument passing eats embedded double quotes version-dependently; prefer
  `--output-type json | ConvertFrom-Json` there.
