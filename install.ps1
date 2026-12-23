<#
.SYNOPSIS
  Install or update difforder for the current Windows user.
.EXAMPLE
  .\install.ps1 -NoOpen
.EXAMPLE
  .\install.ps1 -Port 4310 -ScanRoot "$HOME\code" -NoStartup
.EXAMPLE
  .\install.ps1 -Status
.EXAMPLE
  .\install.ps1 -Uninstall
#>
[CmdletBinding(DefaultParameterSetName = 'Install')]
param(
    [Parameter(ParameterSetName = 'Install')][switch]$NoOpen,
    [Parameter(ParameterSetName = 'Install')][switch]$NoStartup,
    [Parameter(ParameterSetName = 'Install')][ValidateRange(0, 65535)][int]$Port,
    [Parameter(ParameterSetName = 'Install')][string]$ScanRoot,
    [Parameter(Mandatory, ParameterSetName = 'Status')][switch]$Status,
    [Parameter(Mandatory, ParameterSetName = 'Uninstall')][switch]$Uninstall
)

& {
    param($requestedPort, $hasScanRoot)
    $ErrorActionPreference = 'Stop'
    function Get-DifforderHash([string]$File) {
        $sha = [Security.Cryptography.SHA256]::Create()
        $stream = [IO.File]::OpenRead($File)
        try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
        finally { $stream.Dispose(); $sha.Dispose() }
    }
    function Get-DifforderPackage([string]$Destination) {
        $repo = 'KaioFerreira1/difforder'
        try {
            $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$repo/releases/latest" -TimeoutSec 15
        } catch {
            if ($_.Exception.Response -and [int]$_.Exception.Response.StatusCode -eq 404) { return $false }
            throw
        }
        $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64') { 'arm64' } else { 'x64' }
        $name = "difforder-win32-$arch.tar.gz"
        $asset = $release.assets | Where-Object { $_.name -eq $name } | Select-Object -First 1
        if (-not $asset) { return $false }
        if ($release.tag_name -notmatch '^v\d+\.\d+\.\d+$' -or $asset.digest -notmatch '^sha256:[a-f0-9]{64}$') {
            throw 'No verifiable stable desktop package is available.'
        }
        $archive = Join-Path $Destination $name
        $ProgressPreference = 'SilentlyContinue'
        Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/$repo/releases/download/$($release.tag_name)/$name" -OutFile $archive -TimeoutSec 180
        if ("sha256:$(Get-DifforderHash $archive)" -ne $asset.digest) {
            throw 'Package verification failed.'
        }
        & tar.exe -xzf $archive -C $Destination
        if ($LASTEXITCODE -ne 0) { throw 'Cannot extract the desktop package.' }
        return $true
    }

    $options = @()
    if ($Status) { $options += '--status' }
    if ($Uninstall) { $options += '--uninstall' }
    if ($NoOpen) { $options += '--no-open' }
    if ($NoStartup) { $options += '--no-startup' }
    if ($null -ne $requestedPort) { $options += @('--port', [string]$requestedPort) }
    if ($hasScanRoot) {
        if ([string]::IsNullOrWhiteSpace($ScanRoot)) { throw 'Specify a directory after -ScanRoot.' }
        $folder = Get-Item -LiteralPath $ScanRoot
        if (-not $folder.PSIsContainer) { throw "Expected a directory at $ScanRoot" }
        $options += @('--scan-root', $folder.FullName)
    }

    $checkout = $null
    try {
        if ($PSScriptRoot -and (Test-Path -LiteralPath (Join-Path $PSScriptRoot 'scripts\install.mjs'))) {
            $source = $PSScriptRoot
        } elseif (($Status -or $Uninstall) -and (Test-Path -LiteralPath "$env:USERPROFILE\.difforder\desktop\scripts\install.mjs")) {
            $source = "$env:USERPROFILE\.difforder\desktop"
        } else {
            $tmp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
            $checkout = Join-Path $tmp ('difforder-' + [guid]::NewGuid().ToString('N'))
            Write-Host 'Downloading difforder from GitHub...' -ForegroundColor Cyan
            New-Item -ItemType Directory -Path $checkout | Out-Null
            if (-not (Get-DifforderPackage $checkout)) {
                if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) { throw 'Install Git from https://git-scm.com and try again.' }
                & git.exe clone --quiet --depth 1 --branch main https://github.com/KaioFerreira1/difforder.git $checkout
                if ($LASTEXITCODE -ne 0) { throw 'Could not download difforder. Check your connection and try again.' }
            }
            $source = $checkout
        }

        $node = Join-Path $source 'engine\node.exe'
        if (-not (Test-Path -LiteralPath $node)) {
            $installed = "$env:USERPROFILE\.difforder\desktop\installation.json"
            $engine = if (Test-Path -LiteralPath $installed) { (Get-Content -Raw -LiteralPath $installed | ConvertFrom-Json).engine }
            if ($engine -match '^[a-f0-9]{64}$') { $node = "$env:USERPROFILE\.difforder\runtimes\$engine\node.exe" }
        }
        if (-not (Test-Path -LiteralPath $node)) {
            $node = (Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
            if (-not $node) { throw 'Use the Windows release package or install Node.js with npm to build from source.' }
        }
        & $node -e "const [a,b]=process.versions.node.split('.').map(Number);if(a<18||(a===18&&b<18))process.exit(1)"
        if ($LASTEXITCODE -ne 0) { throw 'difforder requires Node.js 18.18 or newer.' }
        $remove = Join-Path $source 'scripts\windows-uninstall.ps1'
        if ($Uninstall -and (Test-Path -LiteralPath $remove) -and $node -like '*\.difforder\runtimes\*\node.exe') {
            & $remove uninstall --yes
        } else {
            & $node (Join-Path $source 'scripts\install.mjs') @options
        }
        if ($LASTEXITCODE -ne 0) { throw "difforder setup failed (exit $LASTEXITCODE)." }
    } finally {
        if ($checkout -and (Test-Path -LiteralPath $checkout)) {
            $work = Get-Item -LiteralPath $checkout -Force
            if ($work.Parent.FullName -eq (Get-Item -LiteralPath $tmp).FullName -and
                $work.Name -match '^difforder-[a-f0-9]{32}$' -and -not ($work.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
                Remove-Item -LiteralPath $work.FullName -Recurse -Force
            }
        }
    }
} $PSBoundParameters['Port'] ($PSBoundParameters.ContainsKey('ScanRoot'))
