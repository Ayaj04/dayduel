@echo off
setlocal
set "DAYDUEL_ROOT=%~dp0.."
for /d %%D in ("%DAYDUEL_ROOT%\.tools\node-*-win-x64") do set "PATH=%%~fD;%PATH%"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS, then run this file again.
  pause
  exit /b 1
)
cd /d "%DAYDUEL_ROOT%"
call "%DAYDUEL_ROOT%\node_modules\.bin\expo.cmd" start --go --lan --clear
if errorlevel 1 pause
