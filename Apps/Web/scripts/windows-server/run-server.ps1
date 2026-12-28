# Started by Windows (the "Placeholder server" task). Restarts the server if it stops.
Set-Location $PSScriptRoot
$env:GOOGLE_APPLICATION_CREDENTIALS = "$PSScriptRoot\google-login.json"
$node = (Get-Content "$PSScriptRoot\node-path.txt" -Raw).Trim()
$log = "$PSScriptRoot\server.log"
while ($true) {
  if ((Test-Path $log) -and (Get-Item $log).Length -gt 5MB) { Move-Item $log "$log.old" -Force }
  # cmd does the logging: PowerShell 5.1 treats a program's warnings as errors.
  cmd /c "echo %date% %time% starting>> `"$log`" & `"$node`" node_modules\next\dist\bin\next start -H 127.0.0.1 -p 3000 >> `"$log`" 2>&1"
  Start-Sleep -Seconds 5
}
