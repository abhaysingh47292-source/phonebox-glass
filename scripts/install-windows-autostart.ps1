$ErrorActionPreference = "Stop"

$AppDir = Split-Path -Parent $PSScriptRoot
$NodeExe = (Get-Command node.exe -ErrorAction Stop).Source
$StartupDir = [Environment]::GetFolderPath("Startup")
$DesktopDir = [Environment]::GetFolderPath("Desktop")

# 1. Silent Startup VBS (starts PhoneBox Glass automatically at Windows login)
$VbsPath = Join-Path $StartupDir "PhoneBoxGlass.vbs"
$VbsContent = @"
Set sh = CreateObject("WScript.Shell")
sh.CurrentDirectory = "$AppDir"
sh.Run """$NodeExe"" src/server/index.mjs", 0, False
"@
Set-Content -Path $VbsPath -Value $VbsContent -Encoding ASCII

# 2. Desktop Shortcut (.lnk) to turn on PhoneBox Glass & open Studio in 1 click
$WshShell = New-Object -ComObject WScript.Shell
$LnkPath = Join-Path $DesktopDir "PhoneBox Glass.lnk"
$Shortcut = $WshShell.CreateShortcut($LnkPath)
$Shortcut.TargetPath = Join-Path $AppDir "Start-PhoneBox.bat"
$Shortcut.WorkingDirectory = $AppDir
$Shortcut.WindowStyle = 7
$Shortcut.Description = "Turn on PhoneBox Glass and open Studio"
$Shortcut.Save()

# 3. Start silently now if not already listening
$listening = Get-NetTCPConnection -LocalPort 8765 -State Listen -ErrorAction SilentlyContinue
if (-not $listening) {
  Start-Process -FilePath "wscript.exe" -ArgumentList "`"$VbsPath`""
  Start-Sleep -Seconds 2
}

Write-Host "Installed Windows Startup: $VbsPath" -ForegroundColor Green
Write-Host "Installed Desktop App Shortcut: $LnkPath" -ForegroundColor Green
Invoke-RestMethod -Uri "http://127.0.0.1:8765/api/health" | ConvertTo-Json -Compress
