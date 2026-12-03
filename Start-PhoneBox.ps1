$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Write-Host "Starting PhoneBox Glass Desktop Agent & Studio..." -ForegroundColor Magenta
node src/server/index.mjs --open-studio
