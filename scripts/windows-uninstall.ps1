# Wait for the CLI to exit before removing its locked runtime on Windows.
$ErrorActionPreference = 'Stop'
$root = Join-Path $env:USERPROFILE '.difforder'
$app = Join-Path $root 'desktop'
$manifest = Join-Path $app 'installation.json'
$config = Get-Content -Raw -LiteralPath $manifest | ConvertFrom-Json
if ($config.owner -ne 'difforder-desktop' -or $config.engine -notmatch '^[0-9a-f]{64}$' -or $args[0] -ne 'uninstall') {
    throw 'Invalid desktop installation.'
}
$cache = Join-Path $root 'runtimes'
$engine = Join-Path $cache $config.engine
$node = Join-Path $engine 'node.exe'
foreach ($path in @($root, $cache, $engine, $node)) {
    if ((Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint) {
        throw 'Unexpected symlink in the desktop runtime path.'
    }
}
function Get-DifforderHash([string]$File) {
    $sha = [Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::OpenRead($File)
    try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '') }
    finally { $stream.Dispose(); $sha.Dispose() }
}
if ((Get-DifforderHash $node) -ne $config.engine) {
    throw 'Runtime integrity check failed.'
}
& $node (Join-Path $app 'dist\bin.js') @args
$code = $LASTEXITCODE
if ($code -eq 0 -and -not (Test-Path -LiteralPath $app) -and (Test-Path -LiteralPath $node)) {
    Remove-Item -LiteralPath $node -Force
    if (-not (Get-ChildItem -LiteralPath $engine -Force)) { Remove-Item -LiteralPath $engine }
}
exit $code
