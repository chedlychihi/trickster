@echo off
goto run
rem old shim ends here
exit /b %errorlevel%
:run
setlocal enabledelayedexpansion
set "TRICKSTER_RAW=!cmdcmdline!"
setlocal disabledelayedexpansion
node "%~dp0trickster.js" %*
exit /b %errorlevel%
