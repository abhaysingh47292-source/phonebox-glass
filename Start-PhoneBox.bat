@echo off
setlocal
set "APP_DIR=%~dp0"
if "%APP_DIR:~-1%"=="\" set "APP_DIR=%APP_DIR:~0,-1%"

powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue; if (-not $c) { Start-Process -FilePath 'node.exe' -ArgumentList 'src/server/index.mjs' -WorkingDirectory '%APP_DIR%' -WindowStyle Hidden; Start-Sleep -Milliseconds 1200 }"
start "" "http://127.0.0.1:8765/studio"
