@echo off
cd /d "%~dp0"
where git >nul 2>nul || (echo Installa prima Git da https://git-scm.com & pause & exit /b 1)
where node >nul 2>nul || (echo Installa prima Node.js LTS da https://nodejs.org & pause & exit /b 1)
for /f "delims=" %%v in ('node -p "require('./package.json').version"') do set "V=%%v"
set "P=%TEMP%\hubai-pubblica"
if exist "%P%" rmdir /s /q "%P%"
git clone https://github.com/nagyadam262-oss/HubAi.git "%P%" || goto errore
robocopy . "%P%" /e /xd node_modules dist .git /xf *.log token.bin .env >nul
if errorlevel 8 goto errore
cd /d "%P%"
git config user.name >nul || git config user.name "nagyadam262-oss"
git config user.email >nul || git config user.email "nagyadam262-oss@users.noreply.github.com"
git add -A
git diff --cached --quiet || git commit -m "HubAI %V%" || goto errore
git push origin HEAD || goto errore
git tag v%V% || goto errore
git push origin v%V% || goto errore
echo.
echo Pubblicato. GitHub sta creando l'installer della versione %V% (scheda Actions).
pause
exit /b 0
:errore
echo Qualcosa e andato storto. Copia il testo qui sopra e mandamelo.
pause
