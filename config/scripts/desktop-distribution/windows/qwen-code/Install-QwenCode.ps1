#Requires -Version 5.1
$ErrorActionPreference = 'Stop'

$architecture = $env:PROCESSOR_ARCHITEW6432
if (-not $architecture) { $architecture = $env:PROCESSOR_ARCHITECTURE }
if ([Environment]::OSVersion.Platform -ne 'Win32NT' -or $architecture -ne 'AMD64') {
    throw 'This package requires Windows x64.'
}

$version = '0.29.5'
$expectedHash = 'c6e8482471bd380ed22541a9ec07c846c47dd253385be94288aaeef1fca73fe7'
$archive = Join-Path $PSScriptRoot 'qwen-code-win-x64.zip'
$root = Join-Path $env:LOCALAPPDATA 'CMB\QwenCode'
$target = Join-Path $root $version
$bin = Join-Path $target 'qwen-code\bin'

New-Item -ItemType Directory -Path $root -Force | Out-Null
$stage = Join-Path $root ([Guid]::NewGuid().ToString())
New-Item -ItemType Directory -Path $stage | Out-Null
try {
    $stagedArchive = Join-Path $stage 'qwen-code-win-x64.zip'
    Copy-Item -LiteralPath $archive -Destination $stagedArchive
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $stagedArchive).Hash -ne $expectedHash) {
        throw 'Qwen Code archive SHA-256 mismatch. Get a fresh copy from the CMB internal distribution channel.'
    }

    if (-not (Test-Path -LiteralPath $target)) {
        $unpacked = Join-Path $stage 'unpacked'
        Expand-Archive -LiteralPath $stagedArchive -DestinationPath $unpacked
        # Git Bash selects the extensionless launcher, whose upstream Node path is for Unix.
        $bashLauncher = Join-Path $unpacked 'qwen-code\bin\qwen'
        $launcherText = [IO.File]::ReadAllText($bashLauncher).Replace('/node/bin/node', '/node/node.exe')
        [IO.File]::WriteAllText($bashLauncher, $launcherText)
        [IO.Directory]::Move($unpacked, $target)
    }

    foreach ($file in @('qwen-code\bin\qwen.cmd', 'qwen-code\node\node.exe', 'qwen-code\lib\cli-entry.js')) {
        if (-not (Test-Path -LiteralPath (Join-Path $target $file) -PathType Leaf)) {
            throw "The install at $target is incomplete. Rename that version directory, then run the installer again."
        }
    }

    $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
    $remaining = @($userPath -split ';' | Where-Object { $_ -and $_.Trim().Trim('"').TrimEnd('\') -ne $bin })
    $newPath = (@($bin) + $remaining) -join ';'
    if ($newPath -cne $userPath) {
        [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
    }

    Write-Host "Installed Qwen Code $version. Close and reopen Orca and your terminal."
}
finally {
    Remove-Item -LiteralPath $stage -Recurse -Force
}
