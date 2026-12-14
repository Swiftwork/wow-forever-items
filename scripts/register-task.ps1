# Sets up (or removes) the daily Windows scheduled task that runs the update and syncs to the server.
#   .\scripts\register-task.ps1 -SyncDir \\tower\appdata\wow-forever-items [-Time 06:00] [-BackupDays 7] [-Full] [-RunNow]
#   .\scripts\register-task.ps1 -Remove
# The task runs as you, only while you are logged on: that is what gives it access to the network share
# without storing your password. If the PC was off or you were logged out at -Time, it runs at the next chance.
param(
  [string]$SyncDir,
  [string]$Time = '06:00',
  [int]$BackupDays = 7,           # days of backups to keep on the share; 0 = keep all
  [string]$TaskName = 'WoW Forever Raid Items - daily update',
  [switch]$Full,                  # daily run also fetches wago.tools + web sources (default: local client only)
  [switch]$RunNow,
  [switch]$Remove
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

if ($Remove) {
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
  "Removed task '$TaskName'."
  return
}
if (-not $SyncDir) { throw 'Give the server share with -SyncDir, e.g. -SyncDir \\tower\appdata\wow-forever-items' }
# pnpm escapes backslashes when forwarding arguments (Y:\\dir): collapse them, keeping a leading \\ of a UNC path.
$SyncDir = $SyncDir -replace '(?<!^)\\{2,}', '\'

# A mapped drive letter (Z:\) is resolved to its \\server\share path: the UNC path keeps working
# even when the drive is not reconnected yet at the time the task starts.
if ($SyncDir -match '^([A-Za-z]):') {
  $drive = Get-PSDrive -Name $Matches[1] -ErrorAction SilentlyContinue
  if ($drive -and $drive.DisplayRoot -like '\\*') {
    $SyncDir = $drive.DisplayRoot.TrimEnd('\') + $SyncDir.Substring(2)
    "Using the network path $SyncDir"
  }
}
if (-not (Test-Path -LiteralPath $SyncDir)) { throw "$SyncDir is not reachable from this PC." }

# Store the settings in .env, where pnpm update-db and pnpm sync read them.
$envFile = Join-Path $root '.env'
$lines = @()
if (Test-Path $envFile) { $lines = @(Get-Content $envFile | Where-Object { $_ -notmatch '^\s*(SYNC_DIR|SYNC_BACKUP_DAYS)\s*=' }) }
$lines += "SYNC_DIR=$SyncDir"
$lines += "SYNC_BACKUP_DAYS=$BackupDays"
Set-Content -Path $envFile -Value $lines -Encoding ascii
"Saved SYNC_DIR and SYNC_BACKUP_DAYS=$BackupDays to $envFile"

$node = (Get-Command node -ErrorAction Stop).Source
$runner = Join-Path $root 'scripts\run-update.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory $root `
  -Argument "-NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$runner`" -Node `"$node`"$(if (-not $Full) { ' -UpdateArgs --local' })"
$trigger = New-ScheduledTaskTrigger -Daily -At $Time
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -RunOnlyIfNetworkAvailable -AllowStartIfOnBatteries `
  -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 3)
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal `
  -Description "Datamines WoW Forever raid items, rebuilds items.db and syncs it to $SyncDir. Logs: $root\data\logs" -Force | Out-Null
$mode = if ($Full) { 'full update' } else { 'local client only' }
"Registered '$TaskName': daily at $Time ($mode). Logs go to $root\data\logs (last-update.log is the newest)."

if ($RunNow) {
  Start-ScheduledTask -TaskName $TaskName
  'Started a run now.'
}
