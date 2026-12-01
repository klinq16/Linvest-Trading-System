$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$backendRoot = Join-Path $projectRoot 'services/backend'
$logDir = Join-Path $projectRoot 'data/logs'
New-Item -ItemType Directory -Path $logDir -Force | Out-Null
Set-Location -LiteralPath $projectRoot
& (Join-Path $backendRoot '.venv/Scripts/python.exe') -u -m stock_platform.runtime.cli recommendations daily *>> (Join-Path $logDir ('recommendations-' + (Get-Date -Format 'yyyyMMdd') + '.log'))
exit $LASTEXITCODE
