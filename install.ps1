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
    $node = Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $node) { throw 'Install Node.js with npm from https://nodejs.org and try again.' }
    & $node.Source -e "const [a,b]=process.versions.node.split('.').map(Number);if(a<18||(a===18&&b<18))process.exit(1)"
    if ($LASTEXITCODE -ne 0) { throw 'difforder requires Node.js 18.18 or newer.' }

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
            if (-not (Get-Command git.exe -ErrorAction SilentlyContinue)) { throw 'Install Git from https://git-scm.com and try again.' }
            $tmp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
            $checkout = Join-Path $tmp ('difforder-' + [guid]::NewGuid().ToString('N'))
            Write-Host 'Downloading difforder from GitHub...' -ForegroundColor Cyan
            & git.exe clone --quiet --depth 1 --branch main https://github.com/KaioFerreira1/difforder.git $checkout
            if ($LASTEXITCODE -ne 0) { throw 'Could not download difforder. Check your connection and try again.' }
            $source = $checkout
        }

        & $node.Source (Join-Path $source 'scripts\install.mjs') @options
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
