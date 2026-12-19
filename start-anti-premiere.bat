@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies...
  call npm.cmd install
)

if not exist "dist-web\index.html" (
  echo Building Anti-premiere Studio web UI...
  call npm.cmd run build:web
)

echo Starting Anti-premiere Studio on http://localhost:4321 ...
start "" "http://localhost:4321"
call npm.cmd start
