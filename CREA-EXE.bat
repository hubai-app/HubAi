@echo off
cd /d "%~dp0"
where npm >nul 2>nul || (echo Installa prima Node.js LTS da https://nodejs.org & pause & exit /b 1)
call npm install --no-audit --no-fund || goto errore
if exist dist rmdir /s /q dist
call npm run dist || goto errore
for %%f in (dist\HubAI-Setup-*.exe) do start /wait "" "%%f"
echo Fatto!
pause
exit /b 0
:errore
echo Qualcosa e andato storto. Chiudi HubAI, riprova e mandami il testo qui sopra.
pause
