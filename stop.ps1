<#
.SYNOPSIS
    Cleanly stops running OpsRecall backend (port 8000) and frontend (port 5173) processes.
#>
$ErrorActionPreference = "SilentlyContinue"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogDir = Join-Path $Root ".opsrecall_logs"

function Stop-ProcessTree([int]$PidToKill) {
    if ($PidToKill -gt 0) {
        & taskkill /PID $PidToKill /T /F | Out-Null
    }
}

foreach ($pidFile in @("backend.pid", "frontend.pid")) {
    $path = Join-Path $LogDir $pidFile
    if (Test-Path $path) {
        $procId = [int](Get-Content $path -First 1)
        Stop-ProcessTree $procId
        Remove-Item $path -Force
    }
}

foreach ($port in @(8000, 5173)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        Stop-ProcessTree $c.OwningProcess
    }
}

Write-Host "OpsRecall servers stopped." -ForegroundColor Green
