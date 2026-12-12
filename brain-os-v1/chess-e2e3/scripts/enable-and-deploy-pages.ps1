[CmdletBinding()]
param()

$ErrorActionPreference = "Stop"
$Repo = "kjagan75/brain-os-cell-os1"
$Branch = "brain-os-chess-pages"
$Script = Join-Path $PSScriptRoot "enable-and-deploy-pages.py"

if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    throw "GitHub CLI is required. Install: winget install --id GitHub.cli"
}
if (-not (Get-Command python -ErrorAction SilentlyContinue)) {
    throw "Python 3 is required."
}
Write-Host "BRAIN-OS Chess Pages setup"
Write-Host "Repository: $Repo"
Write-Host "Branch: $Branch"
Write-Host "Checking GitHub CLI login..."
gh auth status
if ($LASTEXITCODE -ne 0) {
    throw "Run 'gh auth login' and sign in with an account that can administer this repository."
}
python $Script
if ($LASTEXITCODE -ne 0) {
    throw "Pages setup/deployment did not complete. Read the error above."
}
