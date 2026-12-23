# difforder Windows PowerShell installer
# Usage: irm https://raw.githubusercontent.com/KaioFerreira1/difforder/main/install.ps1 | iex

$ErrorActionPreference = 'Stop'

$RepoUrl = 'https://github.com/KaioFerreira1/difforder.git'
$InstallRoot = Join-Path $env:USERPROFILE '.difforder'
$AppDir = Join-Path $InstallRoot 'app'

Write-Host ''
Write-Host 'Installing difforder...' -ForegroundColor Cyan

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error 'Node.js (>= 18.18) is required. Install it from https://nodejs.org and re-run.'
  exit 1
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Error 'Git is required. Install it from https://git-scm.com and re-run.'
  exit 1
}

if (-not (Test-Path $InstallRoot)) {
  New-Item -ItemType Directory -Path $InstallRoot | Out-Null
}

if (Test-Path (Join-Path $AppDir '.git')) {
  Write-Host "Updating existing install in $AppDir..." -ForegroundColor DarkGray
  git -C $AppDir pull --ff-only origin main
} else {
  if (Test-Path $AppDir) { Remove-Item -Recurse -Force $AppDir }
  Write-Host "Cloning $RepoUrl -> $AppDir..." -ForegroundColor DarkGray
  git clone --depth 1 $RepoUrl $AppDir
}

Push-Location $AppDir
try {
  Write-Host 'Installing build tooling and compiling...' -ForegroundColor DarkGray
  npm ci --silent
  npm run build --silent
  npm link --force --silent
} finally {
  Pop-Location
}

Write-Host ''
Write-Host 'difforder installed!' -ForegroundColor Green
Write-Host 'Starting local background daemon (http://127.0.0.1:4173)...' -ForegroundColor Cyan

difforder daemon start

Write-Host ''
Write-Host 'Commands:' -ForegroundColor White
Write-Host '  difforder daemon status   # check background process'
Write-Host '  difforder daemon open     # open UI in browser'
Write-Host '  difforder daemon stop     # stop background process'
Write-Host '  difforder main...HEAD     # CLI review order in any git repo'
Write-Host ''
