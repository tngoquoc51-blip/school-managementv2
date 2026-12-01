@echo off
title School Management
start "Laravel API" cmd /k "cd /d D:\school-management\school-management-system\backend && php artisan serve --host=127.0.0.1 --port=8000"
timeout /t 4 /nobreak >nul
start "Next Frontend" cmd /k "cd /d D:\school-management\school-management-system\frontend && npm run dev"
echo Backend :8000  |  Frontend :3000
echo Khong tat 2 cua so nay khi dang dung he thong.
pause