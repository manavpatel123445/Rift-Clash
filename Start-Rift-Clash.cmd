@echo off
cd /d "%~dp0"
where py >nul 2>nul || (
 echo Python 3 with the Windows py launcher is required. See START-STAGE-11.txt.
 pause
 exit /b 1
)
py "%~dp0Start-Rift-Clash.py"
pause
