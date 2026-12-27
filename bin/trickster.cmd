@echo off
setlocal enabledelayedexpansion
set "TRICKSTER_RAW=!cmdcmdline!"
setlocal disabledelayedexpansion
node "%~dp0trickster.js" %*
exit /b %errorlevel%
