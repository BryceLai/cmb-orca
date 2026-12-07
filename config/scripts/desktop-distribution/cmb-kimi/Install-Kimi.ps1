#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

if ([Environment]::OSVersion.Platform -ne 'Win32NT' -or
    [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'This bundle requires Windows x64.'
}

$manifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'manifest.json') -Raw | ConvertFrom-Json
foreach ($asset in @($manifest.kimi, $manifest.gitForWindows)) {
    $path = Join-Path $PSScriptRoot $asset.file
    if ((Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ne $asset.sha256) {
        throw "SHA-256 mismatch: $($asset.file)"
    }
}

$userGit = Join-Path $env:LOCALAPPDATA 'Programs\Git'
$bash = $env:KIMI_SHELL_PATH
if (!$bash -or !(Test-Path -LiteralPath $bash -PathType Leaf)) {
    $gitRoots = @($userGit)
    foreach ($programFiles in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) {
        if ($programFiles) { $gitRoots += Join-Path $programFiles 'Git' }
    }
    foreach ($git in @(Get-Command git.exe -CommandType Application -All -ErrorAction SilentlyContinue)) {
        $gitRoots += Split-Path -Parent (Split-Path -Parent $git.Source)
    }
    $bash = $gitRoots | ForEach-Object {
        Join-Path $_ 'bin\bash.exe'
        Join-Path $_ 'usr\bin\bash.exe'
    } | Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
}
if (!$bash) {
    $installer = Join-Path $PSScriptRoot $manifest.gitForWindows.file
    $gitArgs = '/CURRENTUSER /VERYSILENT /NORESTART /SUPPRESSMSGBOXES /DIR="{0}"' -f $userGit
    $process = Start-Process -FilePath $installer -ArgumentList $gitArgs -Wait -PassThru
    if ($process.ExitCode -ne 0 -or !(Test-Path -LiteralPath (Join-Path $userGit 'bin\bash.exe') -PathType Leaf)) {
        throw "Git for Windows installation failed (exit $($process.ExitCode))."
    }
}

$bin = Join-Path $env:LOCALAPPDATA 'CMB\KimiCode\bin'
if ($bin.Contains(';')) { throw 'The Kimi installation directory contains a PATH separator.' }
New-Item -ItemType Directory -Path $bin -Force | Out-Null
$destination = Join-Path $bin 'kimi.exe'
$staged = Join-Path $bin ([guid]::NewGuid().ToString('N') + '.tmp')
try {
    Copy-Item -LiteralPath (Join-Path $PSScriptRoot $manifest.kimi.file) -Destination $staged
    if ((Get-FileHash -LiteralPath $staged -Algorithm SHA256).Hash -ne $manifest.kimi.sha256) {
        throw 'SHA-256 mismatch after copying Kimi.'
    }
    if ([IO.File]::Exists($destination)) {
        [IO.File]::Replace($staged, $destination, [NullString]::Value)
    } else {
        [IO.File]::Move($staged, $destination)
    }
} finally {
    if ([IO.File]::Exists($staged)) { [IO.File]::Delete($staged) }
}

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$entries = @($userPath -split ';' | Where-Object { $_ })
$alreadyOnPath = $entries | Where-Object {
    [Environment]::ExpandEnvironmentVariables($_.Trim().Trim('"')).TrimEnd('\') -eq $bin
}
if (!$alreadyOnPath) {
    [Environment]::SetEnvironmentVariable('Path', (($entries + $bin) -join ';'), 'User')
}

Write-Host "Installed Kimi Code $($manifest.kimi.version) to $destination"
Write-Host 'Open a new PowerShell window and run: Get-Command kimi; kimi --version'
