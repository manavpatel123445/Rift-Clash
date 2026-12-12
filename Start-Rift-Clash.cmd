@echo off
cd /d "%~dp0"
where py >nul 2>nul || (
 echo Python 3 with the Windows py launcher is required. See START-STAGE-11.txt.
 pause
 exit /b 1
)
start "" "http://localhost:8000/ultimate-demo/stage11/"
py -m http.server 8000 --bind 127.0.0.1
pause
