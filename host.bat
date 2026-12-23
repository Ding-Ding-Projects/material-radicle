@echo off
rem =====================================================================
rem  host.bat - run Material Radicle with Docker on this computer
rem
rem    host.bat              a key menu (also what a double click shows)
rem    host.bat --detached   pull the published image, start it, wait, print the link
rem    host.bat --logs       follow the logs; containers keep running when you leave
rem    add --public          allow it when this computer has a public internet address
rem
rem  The logic lives in scripts\host.ps1; this file is the entry point.
rem =====================================================================
setlocal EnableDelayedExpansion
set "ARGS="
for %%A in (%*) do (
  if /i "%%~A"=="--detached" set "ARGS=!ARGS! -Detached"
  if /i "%%~A"=="--logs" set "ARGS=!ARGS! -Logs"
  if /i "%%~A"=="--public" set "ARGS=!ARGS! -Public"
)
where pwsh >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\host.ps1" !ARGS!
) else (
  pwsh -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\host.ps1" !ARGS!
)
set "CODE=%ERRORLEVEL%"
endlocal & exit /b %CODE%
