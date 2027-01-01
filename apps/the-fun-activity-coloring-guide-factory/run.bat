@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
)

node first-run.mjs
call npx prisma generate
call npx prisma db push

echo Starting Book Factory Studio on http://127.0.0.1:3150 ...
call npm run dev

