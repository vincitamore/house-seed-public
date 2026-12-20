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

You need git, Node, Python 3, ripgrep, jq, Bun (most house scripts run on it), pnpm and qmd (local
semantic search; models download on first use, about 2 GB). The agent harness comes in step 4: the
house is not tied to one.

**macOS.** Install Homebrew from <https://brew.sh> if it isn't there yet, then:

```sh
brew install git gh node python ripgrep jq
brew install oven-sh/bun/bun
npm install -g pnpm @tobilu/qmd
```

Homebrew `python` puts the unversioned `python3` shim in its `libexec/bin` directory rather than
`/opt/homebrew/bin`. Add it first on `PATH` in **both** `~/.zprofile` (login shells) and `~/.zshrc`
(non-login hook and agent subprocesses) so every hook runs Homebrew Python instead of Apple's
`/usr/bin/python3`:

```sh
PY_BIN="$(brew --prefix python)/libexec/bin"
grep -qxF "export PATH=\"$PY_BIN:\$PATH\"" ~/.zprofile 2>/dev/null || echo "export PATH=\"$PY_BIN:\$PATH\"" >> ~/.zprofile
grep -qxF "export PATH=\"$PY_BIN:\$PATH\"" ~/.zshrc 2>/dev/null || echo "export PATH=\"$PY_BIN:\$PATH\"" >> ~/.zshrc
export PATH="$PY_BIN:$PATH"
```

**Windows** (PowerShell, as yourself, not as administrator):

```powershell
Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned
winget install --id Git.Git -e; winget install --id GitHub.cli -e
winget install --id OpenJS.NodeJS.LTS -e; winget install --id Python.Python.3.12 -e
winget install --id BurntSushi.ripgrep.MSVC -e; winget install --id jqlang.jq -e
winget install --id Oven-sh.Bun -e
npm install -g pnpm @tobilu/qmd
[Environment]::SetEnvironmentVariable('Path', "$env:USERPROFILE\.bun\bin;" + [Environment]::GetEnvironmentVariable('Path','User'), 'User')
```

**Linux.** Use your distro's packages for git, gh, node, python3, ripgrep and jq; install Bun from
<https://bun.sh>; then `npm install -g pnpm @tobilu/qmd`.

### 3. Plant the house

From the repository root:

```sh
bun scripts/house-init.ts --house <name> --operator <your-name>
# or, lattice only, no Law template:
# bun scripts/house-init.ts --house <name> --operator <your-name> --no-law
```

The house name names the tree for what happens in it (a phenomenon or a work), not after a person.
Planting fills the placeholders, wires the push gates, and re-derives `AGENTS.md` (the orientation
for the harnesses that read that name) from the `CLAUDE.md` it just filled.

### 4. Wire your seats

A seat is one agent harness on this machine, wired to the house. The house is the same from every
seat, so choose by what you already run. One is enough, and another can be added any day. Install
the harness itself first, then do its step here from the house root (`python` for `python3` on
Windows).

- **Antigravity CLI** (`agy`): `python3 scripts/antigravity/install-seat.py`. Start `agy` in the
  house root.
- **Claude Code**: install it with `curl -fsSL https://claude.ai/install.sh | bash` (macOS, Linux)
  or `irm https://claude.ai/install.ps1 | iex` (Windows PowerShell). Then
  `python3 scripts/claude-code/install-seat.py` (hooks, theme, subagents) and
  `bun scripts/link-agent-memory.ts` (the memory store as its per-project memory).
- **Codex**: nothing extra to run. `house-init.ts` already filled `.codex/config.toml` and
  `.codex/hooks.json` with this tree's absolute path and platform Python (and removed the Law hook
  when planted `--no-law`). Codex asks to approve the hooks at the first interactive run.
- **Cursor**: nothing to run. Turn on third-party extensibility so that it reads `CLAUDE.md`; the
  rules and hooks under `.cursor/` are already in the tree.
- **Grok Build, Amore Build**: nothing to run. They read `.grok/rules/` and `.amore/rules/` from
  the tree.
- **Hermes**: run `scripts/hermes/sync-scan-exempt-skills.py` with the Python of your Hermes
  environment. It makes the house skills visible to Hermes.
- **Muse**: install the plugin at `scripts/muse/plugin/` and approve its hooks
  (`muse plugins approve`).
- **OMP**: `bun install -g @oh-my-pi/pi-coding-agent`, then `python3 scripts/omp/install-seat.py`.
- **Tern** (a terminal cockpit for these seats): `python3 scripts/tern/install-seat.py`.

### 5. Install the org instrument (`regula` and `vitrum`)

From the house root:

```sh
(cd instruments/vitrum && pnpm install && cd packages/cli && bun link)
regula help
regula task list
```

`regula help` should list the org verbs and `regula task list` should return an empty list on a
fresh house. Make sure `~/.bun/bin` is on your `PATH`. Bare `vitrum` opens the terminal dashboard
(quit with `q`).

### 6. Index the knowledge base (`qmd`) and install nightly jobs

Register this house's collections with `qmd` (replace `<house>` with your house name):

```sh
qmd collection add knowledge --name <house>-knowledge --mask "**/*.md"
qmd collection add tasks --name <house>-tasks --mask "**/*.md"
qmd collection add inbox --name <house>-inbox --mask "**/*.md"
qmd collection add context --name <house>-context --mask "**/*.md"
qmd collection add forge --name <house>-forge --mask "**/*.md"
```

The first `qmd embed` downloads ~2 GB of local embedding and rerank models and takes several
minutes. On macOS and Linux, start it detached so exiting a harness session does not kill the embed
mid-flight:

```sh
mkdir -p .tmp
nohup qmd embed > .tmp/qmd-embed.log 2>&1 & disown
```

On Windows PowerShell, run `qmd embed` in a separate terminal window. Check progress with
`qmd status`.

Then install the nightly lint, sweep and index jobs for your OS scheduler (`launchd` on macOS, Task
Scheduler on Windows, `systemd` user timers or `crontab` on Linux):

```sh
bun scripts/cron/install.ts
bun scripts/cron/install.ts --check
```

Open the tree in your harness and start a session.

## Part 2. The first session

Point the agent at this tree. Ask it to read the house orientation (`CLAUDE.md`, or `AGENTS.md` on a
harness that reads that name) and `context/current-state.md`, confirm the lattice loaded, and help
you write the first lines of `context/voice.md` (how you want to work together). Triage is empty on
purpose: your inbox and tasks begin here.

## Part 3. After that

Continuity lives in what is written into the tree. Seed releases (if you track the public seed as a
`seed` remote) arrive per `UPGRADING.md`. The knowledge base is curated doctrine, not a dump of
someone else's life. Grow your own articles under `knowledge/` as you earn them.
