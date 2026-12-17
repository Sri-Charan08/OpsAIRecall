<#
.SYNOPSIS
    Starts OpsRecall (FastAPI backend + React Vite frontend) in one command.
.PARAMETER Background
    Leave backend and frontend running in the background (stop later with .\stop.ps1).
.PARAMETER NoBrowser
    Do not automatically open the browser after startup.
.PARAMETER Seed
    Seed synthetic demonstration incidents if the database is empty.
#>
param(
    [switch]$Background,
    [switch]$NoBrowser,
    [switch]$Seed
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $Root "backend"
$FrontendDir = Join-Path $Root "frontend"
$LogDir = Join-Path $Root ".opsrecall_logs"
$EnvFile = Join-Path $Root ".env"
$EnvExample = Join-Path $Root ".env.example"

New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  OpsRecall - Incident Memory Copilot   " -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Ensure .env exists
if (-not (Test-Path $EnvFile)) {
    if (Test-Path $EnvExample) {
        Copy-Item $EnvExample $EnvFile
        Write-Host "[Setup] Created .env from .env.example" -ForegroundColor Yellow
    }
}

if (Test-Path $EnvFile) {
    $envContent = Get-Content $EnvFile -Raw
    if ($envContent -match "your_groq_api_key_here" -or $envContent -match "your_hindsight_api_key_here") {
        Write-Host "[Notice] .env still has placeholder API keys (GROQ_API_KEY / HINDSIGHT_API_KEY)." -ForegroundColor Yellow
        Write-Host "         UI & DB will work, but live AI & Hindsight require keys in .env." -ForegroundColor Yellow
    }
}

# 2. Ensure backend venv exists
$VenvPython = Join-Path $BackendDir ".venv\Scripts\python.exe"
if (-not (Test-Path $VenvPython)) {
    Write-Host "[Setup] Creating Python virtual environment and installing backend dependencies..." -ForegroundColor Cyan
    Push-Location $BackendDir
    python -m venv .venv
    & $VenvPython -m pip install --upgrade pip
    & $VenvPython -m pip install -r requirements.txt
    Pop-Location
}

# 3. Ensure frontend node_modules exists
$NodeModules = Join-Path $FrontendDir "node_modules"
if (-not (Test-Path $NodeModules)) {
    Write-Host "[Setup] Installing frontend npm dependencies..." -ForegroundColor Cyan
    Push-Location $FrontendDir
    npm install
    Pop-Location
}

# 4. Optional synthetic seed if DB does not exist yet
$DbFile = Join-Path $BackendDir "opsrecall.db"
if ($Seed -or -not (Test-Path $DbFile)) {
    Write-Host "[Setup] Initializing database..." -ForegroundColor Cyan
    Push-Location $BackendDir
    if ($Seed) {
        & $VenvPython (Join-Path $Root "scripts\seed_data.py")
    } else {
        & $VenvPython -c "from app.database import init_db; init_db()"
    }
    Pop-Location
}

function Test-PortListening([int]$Port) {
    try {
        $conn = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
        return $null -ne $conn
    } catch {
        return $false
    }
}

$BackendProc = $null
$FrontendProc = $null

# 5. Start Backend if port 8000 is free
if (Test-PortListening 8000) {
    Write-Host "[Backend] Already running on http://127.0.0.1:8000" -ForegroundColor Green
} else {
    Write-Host "[Backend] Starting FastAPI on http://127.0.0.1:8000 ..." -ForegroundColor Cyan
    $BackendOut = Join-Path $LogDir "backend.out.log"
    $BackendErr = Join-Path $LogDir "backend.err.log"
    $BackendProc = Start-Process -FilePath $VenvPython `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000" `
        -WorkingDirectory $BackendDir `
        -RedirectStandardOutput $BackendOut `
        -RedirectStandardError $BackendErr `
        -WindowStyle Hidden `
        -PassThru
    $BackendProc.Id | Set-Content (Join-Path $LogDir "backend.pid")
}

# 6. Start Frontend if port 5173 is free
if (Test-PortListening 5173) {
    Write-Host "[Frontend] Already running on http://127.0.0.1:5173" -ForegroundColor Green
} else {
    Write-Host "[Frontend] Starting React Vite on http://127.0.0.1:5173 ..." -ForegroundColor Cyan
    $FrontendOut = Join-Path $LogDir "frontend.out.log"
    $FrontendErr = Join-Path $LogDir "frontend.err.log"
    $NpmCmd = (Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
    if (-not $NpmCmd) { $NpmCmd = "npm.cmd" }
    $FrontendProc = Start-Process -FilePath $NpmCmd `
        -ArgumentList "run", "dev", "--", "--host", "127.0.0.1", "--port", "5173" `
        -WorkingDirectory $FrontendDir `
        -RedirectStandardOutput $FrontendOut `
        -RedirectStandardError $FrontendErr `
        -WindowStyle Hidden `
        -PassThru
    $FrontendProc.Id | Set-Content (Join-Path $LogDir "frontend.pid")
}

# 7. Wait for readiness
$ready = $false
for ($i = 0; $i -lt 30; $i++) {
    Start-Sleep -Milliseconds 500
    try {
        $h = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/health" -TimeoutSec 2 -ErrorAction Stop
        $f = Invoke-WebRequest -Uri "http://127.0.0.1:5173/" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
        if ($f.StatusCode -eq 200) {
            $ready = $true
            break
        }
    } catch {
        # keep waiting
    }
}

Write-Host ""
if ($ready) {
    Write-Host "OpsRecall is LIVE!" -ForegroundColor Green
} else {
    Write-Host "Services launched (still warming up). Check logs in .opsrecall_logs if needed." -ForegroundColor Yellow
}
Write-Host "  Frontend : http://127.0.0.1:5173" -ForegroundColor White
Write-Host "  Backend  : http://127.0.0.1:8000" -ForegroundColor White
Write-Host "  API Docs : http://127.0.0.1:8000/docs" -ForegroundColor White
Write-Host "  Logs     : $LogDir" -ForegroundColor DarkGray
Write-Host ""

if (-not $NoBrowser) {
    Start-Process "http://127.0.0.1:5173"
}

if ($Background) {
    Write-Host "Running in background mode. Run .\stop.ps1 (or stop.bat) to shut down servers." -ForegroundColor Cyan
    exit 0
}

Write-Host "Press Ctrl+C to stop both servers..." -ForegroundColor Yellow
try {
    while ($true) {
        Start-Sleep -Seconds 1
        if ($BackendProc -and $BackendProc.HasExited) {
            Write-Host "[Backend] Process exited unexpectedly. See .opsrecall_logs\backend.err.log" -ForegroundColor Red
            break
        }
        if ($FrontendProc -and $FrontendProc.HasExited) {
            Write-Host "[Frontend] Process exited unexpectedly. See .opsrecall_logs\frontend.err.log" -ForegroundColor Red
            break
        }
    }
} finally {
    Write-Host ""
    Write-Host "Shutting down OpsRecall..." -ForegroundColor Yellow
    & (Join-Path $Root "stop.ps1")
}
