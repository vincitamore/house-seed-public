# Ensure `tern web serve` (127.0.0.1:4389) and `diag-server.py` (127.0.0.1:4390) are running
# behind `tailscale serve --https=8443` for mobile PWA access.
# Also restarts `tern web serve` if `tern.exe` self-updated since `tern web serve` started.

$ErrorActionPreference = "SilentlyContinue"
$ternLocal = Join-Path $env:LOCALAPPDATA "Tern"
$ternExe = Join-Path $env:LOCALAPPDATA "Programs\Tern\tern.exe"
$tokenFile = Join-Path $ternLocal "web.token"
if (-not (Test-Path $tokenFile)) {
  exit 0
}
$assetsDir = Join-Path $ternLocal "web-assets-diag"
if (-not (Test-Path $assetsDir)) {
  $assetsDir = Join-Path $ternLocal "web-assets"
}
$logDir = Join-Path $ternLocal "Logs"
New-Item -ItemType Directory -Force $logDir | Out-Null

# 1. Check existing `tern web serve` process
$webProcs = @(Get-CimInstance Win32_Process -Filter "Name='tern.exe' OR Name='tern.com'" | Where-Object { $_.CommandLine -match 'web\s+serve' })
$ternMtime = (Get-Item $ternExe).LastWriteTimeUtc

$needStartWeb = $true
foreach ($p in $webProcs) {
  $proc = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
  if ($proc -and $proc.StartTime.ToUniversalTime() -ge $ternMtime) {
    $needStartWeb = $false
  } else {
    Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
  }
}

if ($needStartWeb -and (Test-Path $ternExe)) {
  $tsStatus = & tailscale status --json 2>$null | ConvertFrom-Json
  $dnsName = if ($tsStatus -and $tsStatus.Self -and $tsStatus.Self.DNSName) { $tsStatus.Self.DNSName.TrimEnd('.') } else { $null }
  $args = @(
    "web", "serve",
    "--listen", "127.0.0.1:4389",
    "--token", $tokenFile,
    "--assets", $assetsDir
  )
  if ($dnsName) {
    $args += @("--allow-origin", "https://${dnsName}:8443", "--allow-origin", "https://${dnsName}")
  }
  Start-Process -FilePath $ternExe -ArgumentList $args -WindowStyle Hidden
}

# 2. Check existing `diag-server.py` (127.0.0.1:4390)
$diagScript = Join-Path $ternLocal "diag-server.py"
if (Test-Path $diagScript) {
  $diagProcs = @(Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'diag-server\.py' })
  if ($diagProcs.Count -eq 0) {
    $pyw = (Get-Command pythonw.exe -ErrorAction SilentlyContinue).Source
    if (-not $pyw) { $pyw = "python.exe" }
    Start-Process -FilePath $pyw -ArgumentList @($diagScript) -WindowStyle Hidden
  }
}
