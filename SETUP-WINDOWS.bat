@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js LTS first. & pause & exit /b 1)
call npm ci || goto fail
call npx wrangler login || goto fail
node scripts/configure-db.mjs || goto fail
call npm run build || goto fail
node scripts/deploy-ready.mjs || goto fail
echo Worker deployed and database migrations applied. Upload source changes to GitHub for Pages.
pause
exit /b 0
:fail
echo Setup stopped. Read the error above. No database reset was attempted.
pause
exit /b 1
