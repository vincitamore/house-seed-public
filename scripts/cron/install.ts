// Registers every job in scripts/cron/jobs.json with this machine's own scheduler, each running
// `bun scripts/cron/run.ts <job>` from the house root on its schedule:
//   macOS    launchd agents in ~/Library/LaunchAgents
//   Windows  Scheduled Tasks (HouseCron-<job>), run headless
//   Linux    systemd user timers; crontab when the user has no systemd session (WSL without systemd)
// Re-running replaces the registrations in place.
//
//   bun scripts/cron/install.ts            register (or refresh) every job
//   bun scripts/cron/install.ts --check    report each job; exit 1 if one is missing
//   bun scripts/cron/install.ts --remove   unregister every job
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";

type Job = { schedule: string; at: string; summary: string };
const ROOT = resolve(import.meta.dir, "..", "..");
const jobs = JSON.parse(readFileSync(join(import.meta.dir, "jobs.json"), "utf8")).jobs as Record<string, Job>;
const mode = process.argv[2] ?? "";
if (mode && !["--check", "--remove"].includes(mode)) {
  console.error("usage: bun scripts/cron/install.ts [--check | --remove]");
  process.exit(64);
}
const bun = process.execPath;
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const run = (cmd: string[], input?: string) => {
  const r = Bun.spawnSync(cmd, { stdin: input === undefined ? "ignore" : new TextEncoder().encode(input) });
  return { ok: r.exitCode === 0, out: r.stdout.toString(), err: r.stderr.toString().trim() };
};
function when(job: Job) {
  const parts = job.at.split(" ");
  const [h, m] = (job.schedule === "weekly" ? parts[1] : parts[0]).split(":").map(Number);
  return { h, m, day: job.schedule === "weekly" ? parts[0] : null };
}
// Schedulers start jobs with a bare PATH; give each job the PATH bun, node, git and qmd live on.
const PATH = [dirname(bun), ...(process.env.PATH ?? "").split(process.platform === "win32" ? ";" : ":")]
  .filter((p, i, a) => p && a.indexOf(p) === i).join(process.platform === "win32" ? ";" : ":");

let missing = 0;
const report = (ok: boolean, what: string, detail = "") => {
  if (!ok) missing++;
  console.log(`${ok ? "ok      " : "MISSING "} ${what}${detail ? ` ${detail}` : ""}`);
};

// ---------- macOS: launchd
function macos() {
  const AGENTS = join(homedir(), "Library", "LaunchAgents");
  const LOGS = join(homedir(), "Library", "Logs", "house-cron");
  const uid = run(["/usr/bin/id", "-u"]).out.trim();
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  mkdirSync(AGENTS, { recursive: true });
  mkdirSync(LOGS, { recursive: true });
  for (const [name, job] of Object.entries(jobs)) {
    const label = `house.cron.${name}`;
    const file = join(AGENTS, `${label}.plist`);
    if (mode === "--check") {
      report(existsSync(file) && run(["/bin/launchctl", "print", `gui/${uid}/${label}`]).ok, label, `(${job.schedule} ${job.at})`);
      continue;
    }
    run(["/bin/launchctl", "bootout", `gui/${uid}/${label}`]); // absent is fine
    if (mode === "--remove") { rmSync(file, { force: true }); console.log(`removed  ${label}`); continue; }
    const { h, m, day } = when(job);
    const weekday = day ? `<key>Weekday</key><integer>${DAYS.indexOf(day)}</integer>` : "";
    writeFileSync(file, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>${label}</string>
  <key>ProgramArguments</key><array><string>${esc(bun)}</string><string>scripts/cron/run.ts</string><string>${name}</string></array>
  <key>WorkingDirectory</key><string>${esc(ROOT)}</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>${esc(PATH)}</string></dict>
  <key>StartCalendarInterval</key><dict>${weekday}<key>Hour</key><integer>${h}</integer><key>Minute</key><integer>${m}</integer></dict>
  <key>StandardOutPath</key><string>${esc(join(LOGS, name + ".log"))}</string>
  <key>StandardErrorPath</key><string>${esc(join(LOGS, name + ".log"))}</string>
</dict></plist>
`);
    const r = run(["/bin/launchctl", "bootstrap", `gui/${uid}`, file]);
    console.log(r.ok ? `registered ${label} (${job.schedule} ${job.at})` : `FAILED   ${label}: ${r.err}`);
    if (!r.ok) missing++;
  }
}

// ---------- Windows: Task Scheduler
function windows() {
  const q = (s: string) => `'${s.replace(/'/g, "''")}'`; // PowerShell single-quoted literal
  const ps = (script: string) => run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", "-"], script);
  for (const [name, job] of Object.entries(jobs)) {
    const task = `HouseCron-${name}`;
    if (mode === "--check") {
      report(ps(`if (Get-ScheduledTask -TaskName ${q(task)} -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }`).ok, task, `(${job.schedule} ${job.at})`);
      continue;
    }
    if (mode === "--remove") {
      ps(`Unregister-ScheduledTask -TaskName ${q(task)} -Confirm:$false -ErrorAction SilentlyContinue`);
      console.log(`removed  ${task}`);
      continue;
    }
    const { h, m, day } = when(job);
    const at = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    const trigger = day ? `New-ScheduledTaskTrigger -Weekly -DaysOfWeek ${day} -At ${q(at)}` : `New-ScheduledTaskTrigger -Daily -At ${q(at)}`;
    // conhost --headless keeps a console window from flashing up at every run.
    const args = `--headless "${bun}" scripts/cron/run.ts ${name}`;
    const r = ps([
      `$ErrorActionPreference = 'Stop'`,
      `$env:PATH = ${q(PATH)}`,
      `$a = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument ${q(args)} -WorkingDirectory ${q(ROOT)}`,
      `$s = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1) -MultipleInstances IgnoreNew`,
      `Register-ScheduledTask -TaskName ${q(task)} -Trigger (${trigger}) -Action $a -Settings $s -Description ${q(job.summary)} -Force | Out-Null`,
    ].join("\n"));
    console.log(r.ok ? `registered ${task} (${job.schedule} ${job.at})` : `FAILED   ${task}: ${r.err}`);
    if (!r.ok) missing++;
  }
}

// ---------- Linux: systemd user timers, else crontab
function linux() {
  if (Bun.which("systemctl") && run(["systemctl", "--user", "is-system-running"]).out.trim() !== "offline" &&
      run(["systemctl", "--user", "show-environment"]).ok) return systemd();
  if (Bun.which("crontab")) return crontab();
  console.error("no scheduler found: neither a systemd user session nor crontab is available");
  process.exit(69);
}
function systemd() {
  const DIR = join(homedir(), ".config", "systemd", "user");
  const sc = (...a: string[]) => run(["systemctl", "--user", ...a]);
  mkdirSync(DIR, { recursive: true });
  for (const [name, job] of Object.entries(jobs)) {
    const unit = `house-cron-${name}`;
    if (mode === "--check") {
      report(sc("is-enabled", `${unit}.timer`).ok && sc("is-active", `${unit}.timer`).ok, `${unit}.timer`, `(${job.schedule} ${job.at})`);
      continue;
    }
    sc("disable", "--now", `${unit}.timer`); // absent is fine
    if (mode === "--remove") {
      rmSync(join(DIR, `${unit}.timer`), { force: true });
      rmSync(join(DIR, `${unit}.service`), { force: true });
      console.log(`removed  ${unit}`);
      continue;
    }
    const { h, m, day } = when(job);
    const hm = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
    // A systemd job does not get the login shell's PATH; set it explicitly.
    writeFileSync(join(DIR, `${unit}.service`), `[Unit]
Description=${job.summary}

[Service]
Type=oneshot
WorkingDirectory=${ROOT}
Environment=PATH=${PATH}
ExecStart=${bun} scripts/cron/run.ts ${name}
`);
    writeFileSync(join(DIR, `${unit}.timer`), `[Unit]
Description=house cron: ${name}

[Timer]
OnCalendar=${day ? `${day} ` : ""}*-*-* ${hm}
Persistent=true

[Install]
WantedBy=timers.target
`);
  }
  if (mode === "--check") return;
  sc("daemon-reload");
  if (mode === "--remove") return;
  for (const [name, job] of Object.entries(jobs)) {
    const r = sc("enable", "--now", `house-cron-${name}.timer`);
    console.log(r.ok ? `registered house-cron-${name}.timer (${job.schedule} ${job.at})` : `FAILED   house-cron-${name}: ${r.err}`);
    if (!r.ok) missing++;
  }
}
function crontab() {
  const MARK = "# house-cron:";
  const current = run(["crontab", "-l"]);
  const lines = (current.ok ? current.out : "").split("\n").filter((l) => l.trim());
  if (mode === "--check") {
    for (const [name, job] of Object.entries(jobs)) report(lines.some((l) => l.endsWith(`${MARK}${name}`)), `crontab ${name}`, `(${job.schedule} ${job.at})`);
    return;
  }
  const kept = lines.filter((l) => !l.includes(MARK));
  if (mode !== "--remove") {
    const sh = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;
    for (const [name, job] of Object.entries(jobs)) {
      const { h, m, day } = when(job);
      kept.push(`${m} ${h} * * ${day ? DAYS.indexOf(day) : "*"} cd ${sh(ROOT)} && PATH=${sh(PATH)} ${sh(bun)} scripts/cron/run.ts ${name} ${MARK}${name}`);
    }
  }
  const r = run(["crontab", "-"], kept.join("\n") + "\n");
  if (!r.ok) { console.error(`FAILED   crontab: ${r.err}`); process.exit(1); }
  for (const name of Object.keys(jobs)) console.log(`${mode === "--remove" ? "removed " : "registered"} crontab ${name}`);
  if (mode !== "--remove") console.log("note: cron runs only while this machine (or WSL instance) is up; a missed run is not caught up");
}

if (process.platform === "darwin") macos();
else if (process.platform === "win32") windows();
else if (process.platform === "linux") linux();
else { console.error(`unsupported platform: ${process.platform}`); process.exit(69); }
if (missing) process.exit(1);
