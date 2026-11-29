$ErrorActionPreference = 'Stop'
if ([TimeZoneInfo]::Local.Id -ne 'SE Asia Standard Time') { throw 'Set Windows timezone to Vietnam before installing' }
$projectRoot = Split-Path -Parent $PSScriptRoot
$pythonExe = Join-Path $projectRoot 'services/backend/.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $pythonExe)) { throw 'Install backend .venv first' }
$runner = Join-Path $PSScriptRoot 'run-news.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $runner + '"') -WorkingDirectory $projectRoot
$triggers = @('07:00', '12:00', '17:00') | ForEach-Object { New-ScheduledTaskTrigger -Daily -At $_ }
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'Linvest-News' -Action $action -Trigger $triggers -Settings $settings -Description 'Linvest project: bank news collection into configured database' -Force | Select-Object TaskName,State
