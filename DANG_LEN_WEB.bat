@echo off
setlocal
cd /d "%~dp0"

where git >nul 2>nul || (
  echo Chua cai Git. Tai Git for Windows tai https://git-scm.com/download/win roi chay lai.
  pause
  exit /b 1
)

where node >nul 2>nul || (
  echo Chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai.
  pause
  exit /b 1
)

for /f "delims=" %%b in ('git rev-parse --abbrev-ref HEAD') do set "CUR_BRANCH=%%b"
if /i not "%CUR_BRANCH%"=="main" (
  echo Dang o nhanh %CUR_BRANCH%, khong phai main. Web chi cap nhat tu nhanh main.
  pause
  exit /b 1
)

echo Dang kiem tra du lieu public/data.json...
node scripts/check-data.mjs
if errorlevel 1 (
  echo Du lieu data.json bi loi. Hay sua lai truoc khi dang len web.
  pause
  exit /b 1
)

set "HAS_CHANGES="
for /f "delims=" %%l in ('git status --short -- public') do (
  echo %%l
  set "HAS_CHANGES=1"
)
if not defined HAS_CHANGES (
  echo Khong co gi moi de dang.
  pause
  exit /b 0
)

echo.
choice /c YN /m "Dang len web?"
if errorlevel 2 (
  echo Da huy dang len web.
  pause
  exit /b 0
)

git add public
if errorlevel 1 (
  echo Loi khi chay: git add public
  pause
  exit /b 1
)

git commit -m "Cap nhat du lieu %date% %time%"
if errorlevel 1 (
  echo Loi khi chay: git commit. Kiem tra cau hinh git user.name va user.email.
  pause
  exit /b 1
)

git pull --rebase
if errorlevel 1 (
  echo Loi khi chay: git pull --rebase. Co xung dot, nho nguoi ho tro.
  pause
  exit /b 1
)

git push
if errorlevel 1 (
  echo Loi khi chay: git push. Dang nhap GitHub trong cua so hien ra roi chay lai.
  pause
  exit /b 1
)

echo.
echo Da day len. Doi 1-2 phut roi mo https://tungvu0827.github.io/GhienCauLong/.
pause
