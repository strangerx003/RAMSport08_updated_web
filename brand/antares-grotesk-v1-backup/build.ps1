# Build all Antares Grotesk styles (TTF, OTF, WOFF2).
# Usage:  ./build.ps1
$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Installing build dependencies..." -ForegroundColor Cyan
python -m pip install --quiet --upgrade pip
python -m pip install --quiet -r (Join-Path $root "requirements.txt")

Write-Host "Building Antares Grotesk..." -ForegroundColor Cyan
Push-Location (Join-Path $root "src")
try {
    python build.py
}
finally {
    Pop-Location
}

Write-Host "Done. Fonts written to $root\fonts" -ForegroundColor Green
