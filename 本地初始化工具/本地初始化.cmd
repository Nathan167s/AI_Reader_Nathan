@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo   N Pages local reset
echo   ===================
echo.

powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0reset-local.ps1" %*

if errorlevel 1 (
  echo.
  echo Reset did not complete. Read the message above.
  pause
  goto :done
)

echo.
echo Reset finished. Press any key to close this window.
pause

:done
endlocal
