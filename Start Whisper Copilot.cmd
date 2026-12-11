@echo off
setlocal
cd /d "%~dp0"
if not defined WHISPER_PYTHON if exist ".voice-env\Scripts\python.exe" set "WHISPER_PYTHON=%CD%\.voice-env\Scripts\python.exe"
if not defined WHISPER_PYTHON if exist "..\work\whisper-run\Scripts\python.exe" set "WHISPER_PYTHON=%CD%\..\work\whisper-run\Scripts\python.exe"
if not defined WHISPER_PYTHON if exist "..\..\work\whisper-run\Scripts\python.exe" set "WHISPER_PYTHON=%CD%\..\..\work\whisper-run\Scripts\python.exe"
if not defined WHISPER_PYTHON if exist "..\..\work\whisper-env\Scripts\python.exe" set "WHISPER_PYTHON=%CD%\..\..\work\whisper-env\Scripts\python.exe"
if not defined WHISPER_PYTHON set "WHISPER_PYTHON=python"
if not defined WHISPER_DIR if exist "models\small.pt" set "WHISPER_DIR=%CD%\models"
if not defined WHISPER_DIR if exist "..\work\whisper-models\small.pt" set "WHISPER_DIR=%CD%\..\work\whisper-models"
if not defined WHISPER_DIR if exist "..\..\work\whisper-models\small.pt" set "WHISPER_DIR=%CD%\..\..\work\whisper-models"
if not defined COPILOT_PORT set "COPILOT_PORT=8788"
echo Starting CredBridge with local Whisper on port %COPILOT_PORT%.
"%WHISPER_PYTHON%" -B server.py
pause
