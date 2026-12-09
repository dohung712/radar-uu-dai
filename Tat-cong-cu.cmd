@echo off
cd /d "%~dp0"
set "RADAR_NODE=node"
if exist "%~dp0runtime\node.exe" set "RADAR_NODE=%~dp0runtime\node.exe"
"%RADAR_NODE%" "%~dp0scripts\stop.mjs"
