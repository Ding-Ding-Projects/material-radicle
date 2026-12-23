@echo off
rem =====================================================================
rem  build-installer.bat - build the Squirrel.Windows installer and the portable exe
rem
rem    build-installer.bat             normal run, asks before anything optional
rem    build-installer.bat /s          silent: no prompts, no pause (also --silent, or set SILENT=1)
rem    build-installer.bat --no-publish   build and verify only, do not make a GitHub release
rem
rem  Works on a fresh Windows install: it fetches every tool it needs into
rem  your user folder, without administrator rights. It stops with a
rem  non-zero exit code at the first real failure. Nothing here signs code.
rem  The logic lives in scripts\build-installer.ps1; this file is the entry point.
rem =====================================================================
setlocal EnableDelayedExpansion
set "ARGS="
for %%A in (%*) do (
  if /i "%%~A"=="/s" set "ARGS=!ARGS! -Silent"
  if /i "%%~A"=="--silent" set "ARGS=!ARGS! -Silent"
  if /i "%%~A"=="/run" set "ARGS=!ARGS! -Run"
  if /i "%%~A"=="--run" set "ARGS=!ARGS! -Run"
  if /i "%%~A"=="--no-publish" set "ARGS=!ARGS! -NoPublish"
)
if "%SILENT%"=="1" set "ARGS=!ARGS! -Silent"
if "%RUN_AFTER_BUILD%"=="1" set "ARGS=!ARGS! -Run"
where pwsh >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-installer.ps1" !ARGS!
) else (
  pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-installer.ps1" !ARGS!
)
set "CODE=%ERRORLEVEL%"
endlocal & exit /b %CODE%
