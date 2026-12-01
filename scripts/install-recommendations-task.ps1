$ErrorActionPreference = 'Stop'
if ([TimeZoneInfo]::Local.Id -ne 'SE Asia Standard Time') { throw 'Set Windows timezone to Vietnam first' }
$projectRoot = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot 'run-recommendations.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $runner + '"') -WorkingDirectory $projectRoot
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 8) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'Linvest-Recommendations' -Action $action -Trigger (New-ScheduledTaskTrigger -Daily -At '17:30') -Settings $settings -Description 'Fundamental snapshots and optional Vietnamese AI narrative; shares collection lock with ML' -Force | Select-Object TaskName,State
