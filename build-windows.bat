@echo off
chcp 65001 >nul
setlocal EnableExtensions
title GarageOS - ساخت نصاب ویندوزی
cd /d "%~dp0"

echo ============================================================
echo   GarageOS — ساخت نصاب ویندوزی روی همین کامپیوتر
echo   پیشنیازها: Node.js نسخهٔ 20 یا بالاتر + Rust از rustup.rs
echo ============================================================
echo.

where node >nul 2>nul || (echo [خطا] Node.js نصب نیست — nodejs.org & goto :fail)
where cargo >nul 2>nul || (echo [خطا] Rust نصب نیست — rustup.rs را نصب کنید و این پنجره را ببندید و دوباره باز کنید & goto :fail)

rem ---------- ۱) بیلد اپ Next.js ----------
if not exist build-tmp mkdir build-tmp
set "DATABASE_URL=file:%CD:\=/%/build-tmp/custom.db"
echo [1/6] prisma generate ...
call npx prisma generate || goto :fail
echo [2/6] prisma db push + seed ...
call npx prisma db push --skip-generate || goto :fail
call npx tsx scripts/seed.ts || goto :fail
echo [3/6] next build (چند دقیقه طول میکشد) ...
set NEXT_TELEMETRY_DISABLED=1
call npx next build || goto :fail
if not exist ".next\standalone\server.js" (
  echo [خطا] خروجی استندالون ساخته نشد.
  goto :fail
)

rem ---------- ۲) مونتاژ استندالون ----------
echo [4/6] مونتاژ استندالون ...
robocopy ".next\static" ".next\standalone\.next\static" /E /NFL /NDL /NJH /NJS >nul
robocopy "public" ".next\standalone\public" /E /NFL /NDL /NJH /NJS >nul

rem ---------- ۳) منابع پوسته ----------
echo [5/6] آمادهسازی منابع پوستهٔ Tauri ...
for %%D in (app node tools seed prisma) do if exist "src-tauri\%%D" rmdir /s /q "src-tauri\%%D"
mkdir "src-tauri\app"
robocopy ".next\standalone" "src-tauri\app" /E /NFL /NDL /NJH /NJS >nul
mkdir "src-tauri\seed"
copy /y "build-tmp\custom.db" "src-tauri\seed\custom.db" >nul
mkdir "src-tauri\prisma"
copy /y "prisma\schema.prisma" "src-tauri\prisma\schema.prisma" >nul
mkdir "src-tauri\node"
for /f "delims=" %%i in ('where node') do copy /y "%%i" "src-tauri\node\node.exe" >nul
call npm install prisma@6.11.1 --prefix "src-tauri\tools" --no-audit --no-fund || goto :fail

rem ---------- ۴) بیلد نصاب ----------
echo [6/6] tauri build (بار اول چند دقیقه طول میکشد) ...
call npx tauri build || goto :fail

echo.
echo ============================================================
echo   نصاب ساخته شد:
echo   src-tauri\target\release\bundle\nsis\GarageOS_1.5.0_x64-setup.exe
echo ============================================================
pause
exit /b 0

:fail
echo.
echo [خطا] بیلد ناتمام ماند — متن خطای بالا را بررسی کنید.
pause
exit /b 1
