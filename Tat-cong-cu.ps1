param()
$ErrorActionPreference = 'Stop'
$radarNode = Join-Path $PSScriptRoot 'runtime/node.exe'
if (-not (Test-Path -LiteralPath $radarNode)) { $radarNode = (Get-Command node -ErrorAction Stop).Source }
& $radarNode (Join-Path $PSScriptRoot 'scripts/stop.mjs')
