@echo off
chcp 65001 >nul
title Sam Q-Chat - WhatsApp 24/7 API & Mobile Bulk Sender Server
cd /d "%~dp0"
echo ===================================================================
echo     Sam Q-Chat: WhatsApp 24/7 API ^& Mobile Bulk Sender Server
echo ===================================================================
echo Starting Server...
node server.js
pause
