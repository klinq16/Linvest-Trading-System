$ErrorActionPreference = 'Stop'
if ([TimeZoneInfo]::Local.Id -ne 'SE Asia Standard Time') { throw 'Set Windows timezone to Vietnam first' }
$root = Split-Path -Parent $PSScriptRoot
$runner = Join-Path $PSScriptRoot 'run-market.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $runner + '"') -WorkingDirectory $root
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'Linvest-Market' -Action $action -Trigger (New-ScheduledTaskTrigger -Daily -At '16:30') -Settings $settings -Description 'Refresh SSI market heatmap after the trading session' -Force | Select-Object TaskName,State
