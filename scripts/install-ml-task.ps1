$ErrorActionPreference = 'Stop'
if ([TimeZoneInfo]::Local.Id -ne 'SE Asia Standard Time') { throw 'Set Windows timezone to Vietnam first' }
$projectRoot = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot 'run-ml.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $runner + '"') -WorkingDirectory $projectRoot
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 4) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'Linvest-ML' -Action $action -Trigger (New-ScheduledTaskTrigger -Daily -At '17:00') -Settings $settings -Description 'Research bank model: collect closed daily bars and persist daily forecasts; never auto-promote models' -Force | Select-Object TaskName,State
