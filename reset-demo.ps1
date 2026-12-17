<#
.SYNOPSIS
    Resets local SQLite database and optionally re-seeds synthetic demo data.
.PARAMETER Seed
    Populate the fresh database with the 10 synthetic demonstration incidents.
#>
param(
    [switch]$Seed
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$DbFile = Join-Path $BackendDir "opsrecall.db"
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"

& (Join-Path $Root "stop.ps1")

if (Test-Path $DbFile) {
    Remove-Item $DbFile -Force
    Write-Host "Removed existing opsrecall.db" -ForegroundColor Yellow
}

Push-Location $BackendDir
if ($Seed) {
    & $VenvPython (Join-Path $Root "scripts\seed_data.py")
} else {
    & $VenvPython -c "from app.database import init_db; init_db()"
    Write-Host "Initialized clean empty opsrecall.db" -ForegroundColor Green
}
Pop-Location
