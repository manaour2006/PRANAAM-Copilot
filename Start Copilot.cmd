@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (
  set "PYTHON_RUN=python"
) else (
  set "PYTHON_RUN=py -3"
)
%PYTHON_RUN% -c "import sys; sys.exit(0 if sys.version_info >= (3,10) else 1)"
if errorlevel 1 (
  echo Install Python 3.10 or newer, then run this file again.
  pause
  exit /b 1
)
echo Open http://127.0.0.1:8787 after the server starts.
%PYTHON_RUN% -B server.py
pause
