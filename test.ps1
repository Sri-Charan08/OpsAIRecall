<#
.SYNOPSIS
    Runs all OpsRecall verification checks (backend pytest + frontend lint & build).
.PARAMETER Integration
    Also run live Hindsight integration tests (requires configured .env credentials).
#>
param(
    [switch]$Integration
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

Write-Host "=== Running Backend Tests ===" -ForegroundColor Cyan
Push-Location $BackendDir
if ($Integration) {
    & $VenvPython -m pytest -v
} else {
    & $VenvPython -m pytest -m "not integration" -v
}
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host ""
Write-Host "=== Running Frontend Lint & Production Build ===" -ForegroundColor Cyan
Push-Location $FrontendDir
npm run lint
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
npm run build
if ($LASTEXITCODE -ne 0) { Pop-Location; exit $LASTEXITCODE }
Pop-Location

Write-Host ""
Write-Host "All OpsRecall checks passed!" -ForegroundColor Green
