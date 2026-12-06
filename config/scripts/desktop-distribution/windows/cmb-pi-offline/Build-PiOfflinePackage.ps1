param(
    [Parameter(Mandatory)][string]$InputDirectory,
    [Parameter(Mandatory)][string]$OutputDirectory
)

$ErrorActionPreference = 'Stop'
$manifestFile = Join-Path $PSScriptRoot 'manifest.json'
$manifest = Get-Content -LiteralPath $manifestFile -Raw | ConvertFrom-Json
$files = @(
    $manifestFile
    (Join-Path $PSScriptRoot 'Install-Pi.ps1')
    (Join-Path $PSScriptRoot 'README.md')
)

foreach ($component in @($manifest.pi, $manifest.gitBash, $manifest.piLicense)) {
    $file = Join-Path $InputDirectory $component.file
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $component.sha256) {
        throw "SHA-256 mismatch: $($component.file)"
    }
    $files += $file
}

$package = Join-Path $OutputDirectory $manifest.package
Compress-Archive -LiteralPath $files -DestinationPath $package
$hash = (Get-FileHash -LiteralPath $package -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath "$package.sha256" -Value "$hash  $($manifest.package)" -Encoding Ascii
Get-Item -LiteralPath $package, "$package.sha256"
