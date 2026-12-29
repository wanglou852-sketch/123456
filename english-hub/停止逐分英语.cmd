@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0" || exit /b 1
title English Hub 2027
set "PYTHON=%LOCALAPPDATA%\Programs\Python\Python314\python.exe"
if not exist "%PYTHON%" set "PYTHON=python.exe"
"%PYTHON%" -X utf8 launcher.py --stop
if errorlevel 1 (
  echo Please check data\server.log.
  pause
  exit /b 1
)
