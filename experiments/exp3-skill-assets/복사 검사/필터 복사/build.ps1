$ErrorActionPreference = 'Stop'
node (Join-Path $PSScriptRoot '../../scripts/assets.js') build @args
exit $LASTEXITCODE
