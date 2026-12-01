# Onboarding

This tree is a house: a working environment an agent lives in, keeps organized, and gets better in
over time. Part 1 is your hour with the machine. Part 2 is what the agent does in its first session,
once you point it here. Part 3 is what to expect after that.

The house runs the same on macOS, Windows and Linux. Where a step differs, it says so; pick the
machine you actually work on day to day, since the house lives on one machine's disk and its
nightly jobs run there.

## Part 1. Your hour

### 1. Get the seed

Clone this repository into a directory you own (example: `~/Documents/{{HOUSE}}`). Create a private
repository of your own for day-to-day work if you want push remotes separate from the seed remote
(see `UPGRADING.md`).

### 2. Install the tools

You need git, Node, Python 3, ripgrep, jq, Bun (most house scripts run on it), pnpm, qmd (local
semantic search; models download on first use, about 2 GB), and at least one agent harness
(Claude Code is the reference seat; Cursor, Codex, OMP, Tern, Hermes, Muse and Antigravity adapters
ship too).

**macOS.** Install Homebrew from <https://brew.sh> if it isn't there yet, then:

```sh
brew install git gh node python ripgrep jq
brew install oven-sh/bun/bun
npm install -g pnpm @tobilu/qmd
curl -fsSL https://claude.ai/install.sh | bash
```

**Windows** (PowerShell, as yourself, not as administrator):

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
winget install --id Git.Git -e; winget install --id GitHub.cli -e
winget install --id OpenJS.NodeJS.LTS -e; winget install --id Python.Python.3.12 -e
winget install --id BurntSushi.ripgrep.MSVC -e; winget install --id jqlang.jq -e
winget install --id Oven-sh.Bun -e
npm install -g pnpm @tobilu/qmd
irm https://claude.ai/install.ps1 | iex
[Environment]::SetEnvironmentVariable('Path', "$env:USERPROFILE\.bun\bin;" + [Environment]::GetEnvironmentVariable('Path','User'), 'User')
```

**Linux.** Use your distro's packages for git, gh, node, python3, ripgrep and jq; install Bun from
<https://bun.sh>; then `npm install -g pnpm @tobilu/qmd` and the Claude Code install script for your
platform.

### 3. Plant the house

From the repository root:

```sh
bun scripts/house-init.ts --house <name> --operator <your-name>
# or, lattice only, no Law template:
# bun scripts/house-init.ts --house <name> --operator <your-name> --no-law
```

The house name names the tree for what happens in it (a phenomenon or a work), not after a person.

### 4. Install the seat you use

```sh
python3 scripts/claude-code/install-seat.py          # Claude Code hooks, theme, subagents
# python on Windows: python scripts/claude-code/install-seat.py

bun scripts/link-agent-memory.ts                     # memory store as Claude Code auto-memory
bun scripts/cron/install.ts                          # nightly lint / sweep / index jobs

# Optional harnesses (install only what you run):
python3 scripts/omp/install-seat.py                  # OMP
python3 scripts/tern/install-seat.py                  # Tern
python3 scripts/antigravity/install-seat.py           # Antigravity CLI
python3 scripts/sync-cursor-orientation-rules.py      # Cursor rules from the lattice + Law
python3 scripts/sync-grok-orientation-rules.py        # Grok Build / Amore Build rules
python3 scripts/sync-agents-md.py                     # AGENTS.md for Muse / Codex / Antigravity
```

Then open the tree in your harness and start a session.

## Part 2. The first session

Point the agent at this tree. Ask it to read `CLAUDE.md` and `context/current-state.md`, confirm the
lattice loaded, and help you write the first lines of `context/voice.md` (how you want to work
together). Triage is empty on purpose: your inbox and tasks begin here.

## Part 3. After that

Continuity lives in what is written into the tree. Seed releases (if you track the public seed as a
`seed` remote) arrive per `UPGRADING.md`. The knowledge base is curated doctrine, not a dump of
someone else's life — grow your own articles under `knowledge/` as you earn them.
