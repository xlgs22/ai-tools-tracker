@echo off
cd /d "%~dp0"
echo Stopping AI Tools Tracker...
for %%p in (3456 3457 3458 3459 3460) do (
    for /f "tokens=5" %%a in ('netstat -ano ^| findstr :%%p ^| findstr LISTENING 2^>nul') do (
        echo Killing port %%p - PID:%%a
        taskkill /F /PID %%a 2>nul
    )
)
echo Done.
timeout /t 1 /nobreak >nul
