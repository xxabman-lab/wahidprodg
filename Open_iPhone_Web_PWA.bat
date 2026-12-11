@echo off
chcp 65001 >nul
title WahidProDG 2026+ - Full-Stack Web & iPhone PWA Server (http://localhost:8080)
cd /d "%~dp0"
echo ====================================================================
echo   Starting WahidProDG Web Server on http://localhost:8080 ...
echo   Browser will open automatically on http://localhost:8080
echo ====================================================================
node server.js --open
pause
