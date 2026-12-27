@echo off
cd /d "%~dp0"
node -e "process.exit(+process.versions.node.split('.')[0] >= 24 ? 0 : 1)" 2>nul
if errorlevel 1 (
 echo Please install Node.js 24 or newer.
 pause
 exit /b 1
)
if not exist node_modules\web-push\package.json (
 call npm ci --omit=dev --ignore-scripts
 if errorlevel 1 (
  pause
  exit /b 1
 )
)
start "" /b powershell.exe -NoProfile -Command "Start-Sleep -Seconds 2; Start-Process 'http://127.0.0.1:3000'"
call npm start
pause
