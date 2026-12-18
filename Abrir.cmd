@echo off
cd /d "%~dp0src-tauri"
start "Seven7Him - servicio local" /min motor\node.exe motor\server.cjs
timeout /t 2 /nobreak >nul
start "" http://127.0.0.1:41734/
