@echo off
setlocal
pushd "%~dp0" || exit /b 1
title Generar instalador de Seven7Him
node "Crear-Instalador.cjs"
set "resultado=%ERRORLEVEL%"
popd
if not "%resultado%"=="0" echo No se genero el instalador. Revisa el error anterior.
if /i not "%~1"=="--sin-pausa" pause
exit /b %resultado%
