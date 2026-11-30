@echo off
chcp 65001 >nul
cd /d "%~dp0"
title FinLens - localhost
set PORT=6689

where node >nul 2>nul
if errorlevel 1 (
  echo Chua cai Node.js. Tai tai https://nodejs.org roi chay lai.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Dang cai thu vien lan dau...
  call npm install
)

echo Mo trinh duyet tai http://localhost:%PORT% ...
start "" cmd /c "timeout /t 3 >nul & start http://localhost:%PORT%"

echo Dong cua so nay de tat may chu.
node server.js
pause
