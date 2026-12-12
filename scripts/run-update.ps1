# Runs `pnpm update-db` unattended (used by the scheduled task) and keeps a log per run in data\logs.
# Exit code = the update's exit code, so Task Scheduler's "Last Run Result" shows failures.
param(
  [string]$Node = 'node',      # absolute path to node.exe; the task passes it in
  [int]$KeepLogDays = 30,
  [string[]]$UpdateArgs = @()  # extra flags for ingest/update.ts, e.g. --skip-scrape
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$logs = Join-Path $root 'data\logs'
New-Item -ItemType Directory -Force $logs | Out-Null
$stamp = Get-Date -Format 'yyyy-MM-dd_HHmm'
$log = Join-Path $logs "update-$stamp.log"
$err = Join-Path $logs "update-$stamp.err"

"Started $(Get-Date -Format s) on $env:COMPUTERNAME" | Out-File -Encoding utf8 $log
$nodeArgs = @('--no-warnings', '--env-file-if-exists=.env', 'ingest/update.ts') + $UpdateArgs
$p = Start-Process -FilePath $Node -ArgumentList $nodeArgs -WorkingDirectory $root -NoNewWindow -Wait -PassThru `
  -RedirectStandardOutput "$log.out" -RedirectStandardError $err
Get-Content -Encoding utf8 "$log.out" | Out-File -Encoding utf8 -Append $log
if ((Get-Item $err).Length -gt 0) {
  "`n--- stderr ---" | Out-File -Encoding utf8 -Append $log
  Get-Content -Encoding utf8 $err | Out-File -Encoding utf8 -Append $log
}
Remove-Item "$log.out", $err -Force
"Finished $(Get-Date -Format s), exit code $($p.ExitCode)" | Out-File -Encoding utf8 -Append $log

# Old logs go; the newest one is also copied to last-update.log for a quick look.
Copy-Item $log (Join-Path $logs 'last-update.log') -Force
Get-ChildItem $logs -Filter 'update-*.log' | Where-Object LastWriteTime -lt (Get-Date).AddDays(-$KeepLogDays) | Remove-Item -Force
exit $p.ExitCode
