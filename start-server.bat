@echo off
title Margilon 6-maktab (V.K. Rentgen) - Web Server
echo Sayt ishga tushirilmoqda: http://localhost:8080
start "" http://localhost:8080
powershell -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Port 8080
pause
