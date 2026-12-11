@echo off
setlocal
set "DAYDUEL_ROOT=%~dp0.."
for /d %%D in ("%DAYDUEL_ROOT%\.tools\node-*-win-x64") do set "PATH=%%~fD;%PATH%"
where node >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS, then run this command again.
  exit /b 1
)
cd /d "%DAYDUEL_ROOT%"
set "DAYDUEL_TASK=%~1"
if not defined DAYDUEL_TASK set "DAYDUEL_TASK=start"
call npm.cmd run "%DAYDUEL_TASK%"
exit /b %ERRORLEVEL%
