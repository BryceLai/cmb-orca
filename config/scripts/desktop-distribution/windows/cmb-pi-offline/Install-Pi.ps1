$ErrorActionPreference = 'Stop'
if ($env:OS -ne 'Windows_NT' -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') {
    throw 'Run this installer from 64-bit PowerShell on Windows x64.'
}

$manifest = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'manifest.json') -Raw | ConvertFrom-Json
foreach ($component in @($manifest.pi, $manifest.gitBash, $manifest.piLicense)) {
    $file = Join-Path $PSScriptRoot $component.file
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $component.sha256) {
        throw "SHA-256 mismatch: $($component.file)"
    }
}

$root = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'CMB\Pi'
$install = Join-Path $root "$($manifest.piVersion)-git-$($manifest.gitForWindowsVersion)"
$piDirectory = Join-Path $install 'pi'
$bashDirectory = Join-Path $install 'git\bin'
if (-not (Test-Path -LiteralPath $install)) {
    New-Item -ItemType Directory -Path $root -Force | Out-Null
    $staging = Join-Path $root ([guid]::NewGuid().ToString())
    try {
        $stagedPi = Join-Path $staging 'pi'
        $stagedGit = Join-Path $staging 'git'
        Expand-Archive -LiteralPath (Join-Path $PSScriptRoot $manifest.pi.file) -DestinationPath $stagedPi
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $manifest.piLicense.file) -Destination $stagedPi
        # The portable Git self-extractor runs its own post-install script.
        $extractor = Start-Process -FilePath (Join-Path $PSScriptRoot $manifest.gitBash.file) `
            -ArgumentList @('-y', "-o`"$stagedGit`"") -WindowStyle Hidden -Wait -PassThru
        if ($extractor.ExitCode -ne 0) {
            throw "Portable Git extractor failed with exit code $($extractor.ExitCode)."
        }
        foreach ($program in @((Join-Path $stagedGit 'bin\bash.exe'), (Join-Path $stagedPi 'pi.exe'))) {
            if (-not (Test-Path -LiteralPath $program -PathType Leaf)) {
                throw "Required executable was not extracted: $program"
            }
        }
        [IO.Directory]::Move($staging, $install)
    } finally {
        if (Test-Path -LiteralPath $staging) {
            Remove-Item -LiteralPath $staging -Recurse -Force
        }
    }
}

if (-not (Test-Path -LiteralPath (Join-Path $piDirectory 'pi.exe') -PathType Leaf) -or
    -not (Test-Path -LiteralPath (Join-Path $bashDirectory 'bash.exe') -PathType Leaf)) {
    throw "The install is incomplete. Move '$install' aside, then rerun the installer."
}

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$entries = @()
if ($userPath) { $entries = $userPath -split ';' }
$managedVersion = [regex]::Escape($root) + '\\[0-9][0-9A-Za-z.+-]*-git-[0-9][0-9A-Za-z.+-]*\\'
foreach ($directory in @($piDirectory, $bashDirectory)) {
    $relativeDirectory = $directory.Substring($install.Length + 1)
    $managedPath = '^' + $managedVersion + [regex]::Escape($relativeDirectory) + '$'
    $normalized = @($entries | ForEach-Object {
        [Environment]::ExpandEnvironmentVariables($_.Trim().Trim('"')).Replace('/', '\').TrimEnd('\')
    })
    $hasCurrent = $normalized -contains $directory
    $entries = @(for ($index = 0; $index -lt $entries.Count; $index++) {
        $entry = $normalized[$index]
        if ($entry -eq $directory -or $entry -notmatch $managedPath) {
            $entries[$index]
        } elseif (-not $hasCurrent) {
            $directory
            $hasCurrent = $true
        }
    })
    if (-not $hasCurrent) { $entries += $directory }
}
$newPath = $entries -join ';'
if ($newPath -cne $userPath) {
    [Environment]::SetEnvironmentVariable('Path', $newPath, 'User')
}
Write-Output "Pi $($manifest.piVersion) installed. Fully quit and reopen Orca."
