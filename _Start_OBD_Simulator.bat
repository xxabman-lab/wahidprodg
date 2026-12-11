@echo off
chcp 65001 >nul
title WahidProDG 2026+ - ELM327 / STN1110 Local TCP OBD-II Simulator (127.0.0.1:35000)
cd /d "%~dp0"
echo ================================================================
echo   Starting WahidProDG Local TCP OBD-II ECU Simulator...
echo   Connect in WahidProDG via WiFi/TCP to: 127.0.0.1 : 35000
echo ================================================================
node obd_simulator.js
pause
