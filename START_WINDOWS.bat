@echo off
cd /d "%~dp0"
py -3 --version >nul 2>nul
if %errorlevel%==0 (
 py -3 start_server.py
 pause
 exit /b
)
python --version >nul 2>nul
if %errorlevel%==0 (
 python start_server.py
 pause
 exit /b
)
node --version >nul 2>nul
if %errorlevel%==0 (
 start "" http://localhost:8765/
 node server.mjs
 pause
 exit /b
)
echo Python 3 or Node.js is required for the local server.
echo Do not double-click index.html for a real exam.
echo See README_VI.md for setup and backup instructions.
pause