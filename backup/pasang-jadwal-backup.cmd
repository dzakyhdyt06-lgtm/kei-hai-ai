@echo off
title Pasang jadwal backup harian KEI HAI AI
echo Memasang jadwal: backup otomatis setiap hari jam 12:00
echo (berjalan kalau PC menyala dan Anda sedang login)
echo.
schtasks /Create /F /SC DAILY /ST 12:00 /TN "KEI HAI AI Backup" /TR "\"%~dp0backup.cmd\" auto"
echo.
echo Untuk menghapus jadwal: schtasks /Delete /TN "KEI HAI AI Backup" /F
pause
