# Used by scripts/install.mjs. Both links belong to the current user.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][ValidateSet('Check', 'Enable', 'Disable', 'Remove', 'VerifyOn', 'VerifyOff')][string]$Mode,
    [Parameter(Mandatory)][string]$NodePath,
    [Parameter(Mandatory)][string]$AppDirectory
)

$ErrorActionPreference = 'Stop'
$programs = [Environment]::GetFolderPath('Programs')
$startup = [Environment]::GetFolderPath('Startup')
# Respect a redirected roaming profile, including an isolated test profile.
if (-not $programs -or -not $startup -or $env:APPDATA -ne [Environment]::GetFolderPath('ApplicationData')) {
    $programs = Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'
    $startup = Join-Path $programs 'Startup'
}
$entry = Join-Path $AppDirectory 'dist\bin.js'
$shell = New-Object -ComObject WScript.Shell
$links = @(
    @{ Folder = $programs; File = 'difforder.lnk'; Action = 'open'; Description = 'Open difforder'; Enabled = $Mode -ne 'Remove' }
    @{ Folder = $startup; File = 'difforder background.lnk'; Action = 'start --no-open'; Description = 'Start difforder at sign-in'; Enabled = $Mode -eq 'Enable' }
)
foreach ($spec in $links) {
    $path = Join-Path $spec.Folder $spec.File
    $arguments = '"' + $entry + '" daemon ' + $spec.Action
    if (Test-Path -LiteralPath $path) {
        $file = Get-Item -LiteralPath $path -Force
        $existing = $shell.CreateShortcut($path)
        if (($file.Attributes -band [IO.FileAttributes]::ReparsePoint) -or $existing.Arguments -ne $arguments) {
            throw "Unrelated shortcut at $path. Leaving it untouched."
        }
    }
    if ($Mode -eq 'Check') { continue }
    if ($Mode -like 'Verify*') {
        $expected = $spec.Folder -eq $programs -or $Mode -eq 'VerifyOn'
        if ((Test-Path -LiteralPath $path) -ne $expected -or ($expected -and $existing.TargetPath -ne $NodePath)) {
            throw "Unexpected shortcut configuration at $path. Run the installer to repair it."
        }
        continue
    }
    if (-not $spec.Enabled) {
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path -Force }
        continue
    }
    [IO.Directory]::CreateDirectory($spec.Folder) | Out-Null
    $link = $shell.CreateShortcut($path)
    $link.TargetPath = $NodePath
    $link.Arguments = $arguments
    $link.WorkingDirectory = $AppDirectory
    $link.Description = $spec.Description
    $appIcon = Join-Path $AppDirectory 'native\difforder.exe'
    if (Test-Path -LiteralPath $appIcon) { $link.IconLocation = "$appIcon,0" }
    $link.WindowStyle = 7
    $link.Save()
    if ($shell.CreateShortcut($path).Arguments -ne $arguments) { throw "Could not verify $path" }
}
