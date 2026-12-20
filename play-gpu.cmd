@echo off
setlocal
set "browser="
for %%F in ("%ProgramFiles%\Google\Chrome\Application\chrome.exe" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" "%LocalAppData%\Google\Chrome\Application\chrome.exe") do if exist "%%~F" set "browser=%%~F"
if not defined browser (
  echo Chrome was not found. Open the offline HTML directly.
  pause
  exit /b 1
)
set "demo=%~dp0public\demos\opening-chapter1.html"
if /i "%~1"=="boss" goto boss
if /i "%~1"=="opening" goto play
choice /c 123 /n /t 8 /d 1 /m "Isekai GPU   [1] Chapters 1 + 2   [2] Chapter 2   [3] Boss   "
if errorlevel 3 goto boss
if errorlevel 2 set "demo=%~dp0out\level2.html"
goto play
:boss
set "demo=%~dp0experiments\boss2d-demo\boss2d-offline.html"
:play
if not exist "%demo%" (
  echo Missing "%demo%". For standalone Chapter 2 run npm run demo:level2.
  pause
  exit /b 1
)
rem A separate browser process can request a different adapter without changing the user's Chrome profile.
start "" "%browser%" --user-data-dir="%LOCALAPPDATA%\Isekai\ChromeGPU" --no-first-run --no-default-browser-check --force_high_performance_gpu --app="file:///%demo:\=/%"
endlocal
