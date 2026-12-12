[CmdletBinding()]
param(
    [int]$Port = 3000,
    [string]$Database = "brain-os-krk-memory.sqlite"
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
$ApiFile = Join-Path $ProjectRoot "src/api.mjs"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw "Node.js is required. Install Node.js 22.13 or newer."
}

$NodeVersion = (node --version).Trim().TrimStart("v").Split(".")
if ([int]$NodeVersion[0] -lt 22 -or ([int]$NodeVersion[0] -eq 22 -and [int]$NodeVersion[1] -lt 13)) {
    throw "Node.js 22.13 or newer is required. Found $(node --version)."
}

if (-not $env:BRAIN_OS_API_KEY -or $env:BRAIN_OS_API_KEY.Length -lt 24) {
    $Bytes = New-Object byte[] 32
    $Rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try { $Rng.GetBytes($Bytes) } finally { $Rng.Dispose() }
    $env:BRAIN_OS_API_KEY = [Convert]::ToHexString($Bytes).ToLowerInvariant()
    Write-Host ""
    Write-Host "Generated a new BRAIN-OS API key. Copy it into the mobile HTML page:" -ForegroundColor Yellow
    Write-Host $env:BRAIN_OS_API_KEY -ForegroundColor Cyan
    Write-Host "Keep this key private. It remains active for this server process." -ForegroundColor Yellow
}

$env:PORT = "$Port"
$env:BRAIN_OS_DB = $Database
Write-Host "Starting BRAIN-OS Chess API from $ProjectRoot"
Write-Host "API: http://localhost:$Port"
Write-Host "Health: http://localhost:$Port/health"
Write-Host "Stop with Ctrl+C."
Push-Location $ProjectRoot
try {
    node $ApiFile
}
finally {
    Pop-Location
}
