@echo off
title Backup KEI HAI AI
cd /d "%~dp0"
echo ==========================================
echo   Backup KEI HAI AI ke PC
echo ==========================================
node backup.mjs
if /i "%~1"=="auto" exit /b
echo.
echo Selesai. Tekan tombol apa saja untuk menutup.
pause
