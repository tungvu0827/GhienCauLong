@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai. & pause & exit /b 1)
title Quan tri Ghien Cau Long - dong cua so nay de tat
node admin-server.mjs
pause
