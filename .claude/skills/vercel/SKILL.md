---
name: vercel
description: Deploy/build work on the house's Vercel-hosted sites — git-push auto-deploys and explicit CLI deploys under an isolated per-identity profile. Load BEFORE deploying, rolling back, reading logs/env, or changing build config on any Vercel project. The full Vercel plugin (a large always-loaded skill set for Next.js/AI-SDK/shadcn/turbopack scaffolding; `/plugin` shows the live inventory) is DISABLED to keep the always-loaded surface lean — so this skill's FIRST move for greenfield or deep Next.js build work is to RE-ENABLE the plugin (see §Re-enable). SKIP for VM/SSH deploys and for routine app-code edits that don't touch deploy. NOT the Vercel plugin itself (disabled) and NOT generic Next.js authoring (re-enable the plugin for that).
allowed-tools: Read, Glob, Grep, Bash, Write, Edit
---

# vercel — our deploy reality + the re-enable trigger

The Vercel plugin bundles dozens of skills (Next.js, AI SDK, chat SDK, shadcn, turbopack, microfrontends, benchmarks… — `/plugin` lists the live inventory), every description always-loaded, aimed mostly at scaffolding new apps from scratch — which we rarely do. It is **disabled by design** to reclaim that surface (live state: `enabledPlugins` in `~/.claude/settings.json`). This lean skill replaces it at the always-loaded level and carries our actual deploy paths; when you genuinely need the plugin's depth, the trigger above fired and told you to turn it back on.

## §0 — SELF-UPDATING

- **A Vercel project is added/removed, or a deploy path changes** → update the deploy-paths section in the same change. The registered Vercel projects, the scope each lives in, and the git-push-vs-explicit-CLI split are the load-bearing facts.
- **The plugin is disabled by design** — if a session finds it re-enabled and idle, that is drift: re-disable once the greenfield work that needed it is done, so the always-loaded surface stays lean.
- Live deploy state (build status, env values, current alias) lives in `vercel` CLI output, never here.

## Identity

- **Record the operator's own Vercel identity and scope here** (the account `vercel whoami` should print, and the team or personal scope each project lives in). The skill cannot know them; a session that guesses deploys into the wrong account.
- **One isolated CLI profile per identity.** When a machine holds more than one Vercel login (a personal account beside a work one), give the deploying identity its own profile directory in a Git/Vercel-ignored `private/` folder and pass `--global-config <that dir> --scope <scope>` on EVERY command. The default profile belongs to whichever account logged in last; never let it decide.
- **Never infer Vercel identity from GitHub identity.** They are separate accounts. Verify `whoami` under the isolated profile before creating resources.
- Profile, credentials and backups stay under Git/Vercel-ignored `private/`. A project README carries its account recovery and database backup operations.

## Deploy paths

Record each project as one entry: name, scope, project id, root directory, Node version, verified domains, and which of the two paths it takes.

- **Git-push auto-deploy** — the GitHub integration builds on push; there is no CLI step. Commit + push to the GitHub remote and Vercel builds. Vercel projects stay on GitHub even when the house's own code lives on a different forge, because the integration needs it.
- **Explicit CLI deploy** (git-triggered deployment disabled) — every command carries the isolated `--global-config … --scope …` pair. Verify a preview before production promotion. Build errors and compiler diagnostics fail the release.

Slopcannon HQ is deployed from its owner's Vercel scope. A merge to `main` deploys production from git, and only `main` does: its `vercel.json` sets `git.deploymentEnabled` to `{"**": false, "main": true}` because the database variables also apply to preview builds, so a branch preview would run against the production database. Never widen that without first giving previews their own database. A manual deploy remains possible, for a member only after being granted a seat in that scope, and then following its README.

### Disciplines the deploys taught

- **Promotion can create a new production deployment/build** rather than immediately aliasing the preview. Inspect the returned deployment ID, wait for READY and the actual domain aliases, then recheck public routes and interactions. CLI promotion success alone is not proof that production has changed. Record the previous production ID before promoting; deployment identities belong in the task, not this skill.
- **A PR authored by a GitHub account outside the deploying Vercel scope can park the deployment in `UNKNOWN`** (`Builds: . [0ms]`). `gh pr merge --squash` keeps the PR author as the commit author of `HEAD` on `main`, and both the GitHub auto-deploy and `vercel --prod` (which sends the local `.git` `HEAD` author metadata) refuse it. Merge such PRs with `gh pr merge --merge` so the scope owner authors the merge commit, or push a release commit authored by the scope owner (`git commit-tree HEAD^{tree} -p HEAD` under the owner's author name and e-mail) to `origin/main`.
- **Pick one canonical host and redirect the other to it with a 308.** A site whose apex 307-redirected to `www` made every sitemap and card URL a redirect; making the apex canonical with `www` 308ing to it fixed that. Any hardcoded host in the site (og meta routes, sitemap/RSS generators, an API base) uses the canonical one.
- **Stale duplicate projects built from the same repo are paused, never deleted.** Two duplicates once served a site with a broken API; pausing them stopped the damage and kept them recoverable. Unpause one if it is ever wanted.
- **Environment upload gotcha (Windows):** PowerShell's string pipeline appends a newline that Vercel preserves (the CLI warns). For exact secrets/URLs, drive the CLI from Node with `execFileSync(process.execPath, [vc.js, ...], { input: value })` and no added newline. Never put the value in command-line arguments or logs.
- **`vercel curl ... -- <curl flags>` on Windows:** invoke `node` with the globally installed CLI's `vercel/dist/vc.js` directly. The PowerShell `vercel.ps1` shim can lose the separator and report curl flags as unknown options. The CLI authenticates protected previews; anonymous fetches may follow to a login page with HTTP 200, which is not a successful site response. Do not log protection-token values.

## Re-enable (for greenfield / deep Next.js build work)

When the task is authoring a new Next.js/Vercel app, or needs the plugin's depth (AI SDK, chat SDK, turbopack, shadcn, cache-components, microfrontends), turn the plugin back on:

```bash
# Set the plugin enabled in user settings, then restart the session for it to load:
#   ~/.claude/settings.json → "enabledPlugins": { "vercel@claude-plugins-official": true }
# or use the interactive plugin manager:
#   /plugin
```

Plugin-enable changes take effect on the next session start. Re-disable when the greenfield work is done (§0) so the plugin's descriptions don't drift back into the always-loaded surface.

*Companions:* (the team workspace hosted on Vercel) · (the pattern this skill instantiates).
