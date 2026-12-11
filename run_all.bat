@echo off
setlocal enabledelayedexpansion

title RIT Climate Digital Twin - All-in-One Launcher

echo ======================================================================
echo           RIT Climate Digital Twin - All-in-One Launcher
echo ======================================================================
echo.

cd /d "%~dp0"

:: 1. Check Python
where python >nul 2>nul
if %errorlevel% neq 0 (
    where py >nul 2>nul
    if %errorlevel% neq 0 (
        echo [!] Python was not found in PATH.
        echo     Please install Python 3.10+ or add it to PATH.
        pause
        exit /b 1
    ) else (
        set "PY_CMD=py"
    )
) else (
    set "PY_CMD=python"
)

echo [*] Using Python: %PY_CMD%

:: 2. Sync backend data artifacts to frontend
echo [*] Syncing data artifacts to frontend...
%PY_CMD% sync_frontend_data.py
if %errorlevel% neq 0 (
    echo [!] Warning: sync_frontend_data.py completed with warnings or non-zero status.
)

:: 3. Launch the browser dashboard
echo.
echo [*] Launching Web Dashboard at http://localhost:8765 ...
start "" "http://localhost:8765"

:: 4. Start local web server in frontend directory
cd /d "%~dp0frontend"
echo [*] Starting local HTTP server on port 8765...
echo [*] Press Ctrl+C in this window anytime to stop the server.
echo ======================================================================
echo.

%PY_CMD% -m http.server 8765

pause
