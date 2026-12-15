@echo off
setlocal
cd /d "%~dp0"
where gh.exe >nul 2>nul || (echo Install GitHub CLI and sign in first. & pause & exit /b 1)
powershell.exe -NoProfile -Command "$node=(Get-Command node.exe -ErrorAction SilentlyContinue).Source; if (!$node) { $node=Get-AppxPackage 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | ForEach-Object {Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe'} | Where-Object {Test-Path -LiteralPath $_} | Select-Object -First 1 }; if (!$node) {Write-Host 'Install Node.js 20 or newer.'; exit 1}; & $node '.\tools\editor.cjs' --open; exit $LASTEXITCODE"
if errorlevel 1 pause
