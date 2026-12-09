param([switch]$NoOpen)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
    $radarNode = Join-Path $PSScriptRoot 'runtime/node.exe'
    if (-not (Test-Path -LiteralPath $radarNode)) {
        $radarCommand = Get-Command node -ErrorAction SilentlyContinue
        if (-not $radarCommand) { throw 'Can cai Node.js 24 tro len tu https://nodejs.org/' }
        $radarNode = $radarCommand.Source
    }
    if ($NoOpen) { & $radarNode scripts/start.mjs '--no-open' }
    else { & $radarNode scripts/start.mjs }
    $radarExitCode = $LASTEXITCODE
} finally { Pop-Location }
exit $radarExitCode
