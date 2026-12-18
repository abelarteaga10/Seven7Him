@echo off
setlocal
pushd "%~dp0" || exit /b 1
if not exist "src-tauri\tauri.conf.json" if exist "..\src-tauri\tauri.conf.json" cd ..
if not exist "src-tauri\tauri.conf.json" (
  echo Extrae los dos archivos del ZIP junto a package.json en Seven7Him.
  pause
  popd
  exit /b 1
)
node "%~dp0Crear-Instalador.cjs"
set "resultado=%ERRORLEVEL%"
popd
pause
exit /b %resultado%
