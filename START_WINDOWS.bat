@echo off
cd /d "%~dp0"
node --version >nul 2>nul
if %errorlevel%==0 (
 start "" http://localhost:3000/
 node server.mjs
 pause
 exit /b
)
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
echo Node.js 18+ or Python 3 is required for the local server.
echo Do not double-click index.html for a real exam.
echo See README.md for setup and backup instructions.
pause