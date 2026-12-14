@echo off
setlocal DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo [이즈뷰 물류다] Node.js 설치 상태와 PATH를 확인하세요.
  popd
  pause
  exit /b 1
)
node.exe "kit\preview.mjs" start
set "IZ_RC=%ERRORLEVEL%"
popd
if not "%IZ_RC%"=="0" pause
exit /b %IZ_RC%
