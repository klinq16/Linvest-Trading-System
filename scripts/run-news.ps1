$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$backendRoot = Join-Path $projectRoot 'services/backend'
$pythonExe = Join-Path $backendRoot '.venv/Scripts/python.exe'
$logDir = Join-Path $projectRoot 'data/logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
$logFile = Join-Path $logDir ('news-' + (Get-Date -Format 'yyyyMMdd') + '.log')
Set-Location -LiteralPath $backendRoot
& $pythonExe -u -m stock_platform.runtime.cli sync-news --all-banks *>> $logFile
exit $LASTEXITCODE
