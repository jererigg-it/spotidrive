# Sets up the server on a Windows 11 PC. Safe to run again: it never replaces a
# database that's already there.
param([switch]$CopyAndBuildOnly, [string]$Target = 'C:\PlaceholderServer')
$ErrorActionPreference = 'Stop'
$Task = 'Placeholder server'
$Account = 'navigationconnect@sptidrive.iam.gserviceaccount.com'

function Write-Step($text) { Write-Host "`n== $text" -ForegroundColor Green }
function Assert-Ok($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (code $LASTEXITCODE)." } }

try {
  Write-Step 'Checking what is installed'
  $node = (Get-Command node.exe -ErrorAction SilentlyContinue).Source
  if (-not $node) { throw 'Node.js is missing. Install version 24 from https://nodejs.org, then run this again.' }
  $version = & $node -v
  if ([int]($version -replace '^v(\d+).*', '$1') -lt 24) { throw "Node.js $version is too old. Install version 24." }
  if (-not $CopyAndBuildOnly) {
    $tailscale = 'C:\Program Files\Tailscale\tailscale.exe'
    if (-not (Test-Path $tailscale)) { throw 'Tailscale is missing. Install it and sign in, then run this again.' }
    & $tailscale status | Out-Null
    Assert-Ok 'Tailscale is installed but not signed in. Signing in'
    $gcloud = (Get-Command gcloud.cmd -ErrorAction SilentlyContinue).Source
    if (-not $gcloud) { throw 'Google Cloud CLI is missing. Install it, restart the PC, then run this again.' }
    Stop-ScheduledTask -TaskName $Task -ErrorAction SilentlyContinue
  }

  Write-Step "Copying the server to $Target"
  New-Item -ItemType Directory -Force $Target | Out-Null
  $hadData = Test-Path "$Target\data\spotidrive.db"
  $skip = @(); if ($hadData) { $skip = @('/XD', "$PSScriptRoot\server\data"); Write-Host 'Keeping the database that is already here.' }
  robocopy "$PSScriptRoot\server" $Target /E /NFL /NDL /NJH /NJS /NP @skip | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Copying failed (code $LASTEXITCODE)." }
  Copy-Item "$PSScriptRoot\run-server.ps1" $Target -Force
  Set-Content "$Target\node-path.txt" $node -Encoding ascii
  if (-not $CopyAndBuildOnly) {
    # Private files: only this Windows user, administrators and the system.
    icacls $Target /inheritance:r /grant:r "${env:USERNAME}:(OI)(CI)F" '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-18:(OI)(CI)F' | Out-Null
    Assert-Ok 'Protecting the folder'
  }

  Write-Step 'Installing and building (a few minutes)'
  Set-Location $Target
  $ErrorActionPreference = 'Continue' # npm writes ordinary notices as errors
  npm.cmd ci --no-audit --no-fund; Assert-Ok 'Installing packages'
  npm.cmd run build; Assert-Ok 'Building the server'
  $ErrorActionPreference = 'Stop'
  if ($CopyAndBuildOnly) { Write-Step 'Copied and built'; return }

  if (-not (Test-Path "$Target\google-login.json")) {
    Write-Step 'Sign in to Google in the browser window that opens'
    $ErrorActionPreference = 'Continue'
    & $gcloud auth application-default login --impersonate-service-account=$Account; Assert-Ok 'Google sign-in'
    $ErrorActionPreference = 'Stop'
    Copy-Item "$env:APPDATA\gcloud\application_default_credentials.json" "$Target\google-login.json" -Force
  }

  Write-Step 'Turning off sleep while plugged in'
  powercfg /change standby-timeout-ac 0
  powercfg /change hibernate-timeout-ac 0

  Write-Step 'Starting the server with Windows'
  $action = New-ScheduledTaskAction -Execute 'powershell.exe' -WorkingDirectory $Target -Argument "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$Target\run-server.ps1`""
  $who = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType S4U -RunLevel Limited
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 10 -RestartInterval (New-TimeSpan -Minutes 1)
  Register-ScheduledTask -TaskName $Task -Action $action -Trigger (New-ScheduledTaskTrigger -AtStartup) -Principal $who -Settings $settings -Force | Out-Null
  Start-ScheduledTask -TaskName $Task
  $up = $false
  foreach ($i in 1..30) {
    try { Invoke-WebRequest http://127.0.0.1:3000/ -UseBasicParsing -TimeoutSec 3 | Out-Null; $up = $true; break } catch { Start-Sleep 1 }
  }
  if (-not $up) { throw "The server didn't start. The reason should be at the end of $Target\server.log" }

  Write-Step 'Making it public (Tailscale may ask you to approve this in the browser)'
  $ErrorActionPreference = 'Continue'
  & $tailscale set --unattended --hostname=placeholder; Assert-Ok 'Setting up Tailscale'
  Start-Sleep 3
  & $tailscale funnel --bg 3000; Assert-Ok 'Turning on Funnel'

  Write-Host "`nDone. The server starts by itself from now on. Send Claude the https address above." -ForegroundColor Green
  Write-Host 'Then delete the PlaceholderServer folder from the USB stick, because it holds private logins.' -ForegroundColor Yellow
} catch {
  Write-Host "`nStopped: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host 'Nothing is lost. Fix that, then run this again.'
  if ($CopyAndBuildOnly) { exit 1 }
}
