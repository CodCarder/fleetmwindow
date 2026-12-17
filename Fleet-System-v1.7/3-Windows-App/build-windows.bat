@echo off
rem One-click build of the Windows installer. Needs Node.js 20+ (https://nodejs.org). Run this on a Windows PC.
cd /d "%~dp0"
echo Installing build tools (first time only, about 2 minutes)...
call npm install --no-audit --no-fund || goto :err
echo Building the installer...
call npm run dist || goto :err
echo.
echo DONE. Your installer is in the "dist" folder: Fleet-Permit-Tracker-Setup-1.7.0.exe
explorer dist
pause
exit /b 0
:err
echo Build failed. Send me the red text above.
pause
exit /b 1
