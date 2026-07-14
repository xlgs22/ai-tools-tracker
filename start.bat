@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -Command ^
  "$dir='%~dp0'; Set-Location $dir; foreach($p in 3456,3457,3458,3459,3460){ Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue } }; Start-Sleep -Milliseconds 800; if(-not (Test-Path 'logs')){ New-Item -ItemType Directory -Path 'logs' | Out-Null }; Start-Process -FilePath 'node' -ArgumentList 'server.js' -WorkingDirectory $dir -WindowStyle Hidden -RedirectStandardOutput 'logs\server.log' -RedirectStandardError 'logs\server.err.log'; Start-Sleep -Seconds 1; Start-Process 'http://localhost:3456'"
