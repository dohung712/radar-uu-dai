@echo off
cd /d "%~dp0"
set "RADAR_NODE=node"
if exist "%~dp0runtime\node.exe" set "RADAR_NODE=%~dp0runtime\node.exe"
"%RADAR_NODE%" -e "if(Number(process.versions.node.split('.')[0])<24)process.exit(1)" >nul 2>&1
if errorlevel 1 (
 echo Can cai Node.js 24 tro len tu https://nodejs.org/ roi mo lai.
 pause
 exit /b 1
)
"%RADAR_NODE%" "%~dp0scripts\start.mjs" %*
if errorlevel 1 pause
