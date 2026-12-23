# Only manage the private CLI directory in the signed-in user's PATH.
param([ValidateSet('Add','Remove')][string]$Mode)
$ErrorActionPreference = 'Stop'
$bin = Join-Path $env:USERPROFILE '.difforder\bin'
if ($env:USERPROFILE -ne [Environment]::GetFolderPath('UserProfile')) {
    throw 'Cannot edit PATH for a redirected test profile.'
}
$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment')
try {
    $before = $key.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
} finally { $key.Dispose() }
$parts = @($before -split ';' | Where-Object { $_ -and $_ -ne $bin })
if ($Mode -eq 'Add') { $parts += $bin }
$after = $parts -join ';'
if ($after -ne $before) {
    [Environment]::SetEnvironmentVariable('Path', $after, 'User')
}
