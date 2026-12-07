$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

function Save-Asset($asset, $directory) {
  $destination = Join-Path $directory $asset.file
  Write-Host "Downloading $($asset.file)"
  curl.exe --fail --location --silent --show-error --retry 2 --max-time 180 --output $destination $asset.source
  if ($LASTEXITCODE -ne 0) { throw "Download failed for $($asset.file)" }
  if ((Get-FileHash -LiteralPath $destination -Algorithm SHA256).Hash -ne $asset.sha256) {
    throw "Unexpected SHA-256 for $($asset.file)"
  }
}

$ProgressPreference = 'SilentlyContinue'
$validation = Join-Path $env:RUNNER_TEMP 'cmb-review-resources'
New-Item -ItemType Directory -Path $validation | Out-Null
$distribution = 'config/scripts/desktop-distribution'
$pi = Join-Path $validation 'pi'
$kimi = Join-Path $validation 'kimi'
$models = Join-Path $validation 'models'
New-Item -ItemType Directory -Path $pi,$kimi,$models | Out-Null
Copy-Item "$distribution/windows/cmb-pi-offline/Install-Pi.ps1","$distribution/windows/cmb-pi-offline/manifest.json" $pi
Copy-Item "$distribution/cmb-kimi/Install-Kimi.ps1","$distribution/cmb-kimi/manifest.json" $kimi
$piManifest = Get-Content (Join-Path $pi 'manifest.json') -Raw | ConvertFrom-Json
$kimiManifest = Get-Content (Join-Path $kimi 'manifest.json') -Raw | ConvertFrom-Json
foreach ($asset in @($piManifest.pi,$piManifest.gitBash,$piManifest.piLicense)) { Save-Asset $asset $pi }
foreach ($asset in @($kimiManifest.kimi,$kimiManifest.gitForWindows,$kimiManifest.kimiLicense)) { Save-Asset $asset $kimi }
Save-Asset @{
  file = 'dsh-tui-setup-win-x64.exe'
  source = 'https://github.com/ccch1mneyyy/dsh-TUI/releases/download/v0.20.2/dsh-tui-setup-win-x64.exe'
  sha256 = '9b7d48bc2bcdbd457768ab9f841528501e13a70f37f58654c25d0d48c6cecc76'
} $validation
Save-Asset @{
  file = 'SenseVoiceSmall-Q8_0.gguf'
  source = 'https://huggingface.co/handy-computer/SenseVoiceSmall-gguf/resolve/4a08b8e900b38a977e32eb08d5d0697d6e72ba04/SenseVoiceSmall-Q8_0.gguf'
  sha256 = '6c759ee4c9748c9b3f7a5a60ca74f0f7e685fb9d45d1378fce7cfd62f59adf29'
} $models
Save-Asset @{
  file = 'silero-vad-v6.2-F32.gguf'
  source = 'https://huggingface.co/handy-computer/silero-vad-v6.2-gguf/resolve/97bbd75179f535e4708bccdf61e9278b8b60dfc7/silero-vad-v6.2-F32.gguf'
  sha256 = '0d871a800c420fdd5d1b17a3aea4296d1c39608f0ff4a9295eb76457eb1c88e6'
} $models
tar.exe -a -cf (Join-Path $validation 'dictation.zip') -C $models 'SenseVoiceSmall-Q8_0.gguf' 'silero-vad-v6.2-F32.gguf'
if ($LASTEXITCODE -ne 0) { throw 'Creating the dictation ZIP failed' }
tar.exe -a -cf (Join-Path $validation 'incomplete.zip') -C $models 'silero-vad-v6.2-F32.gguf'
if ($LASTEXITCODE -ne 0) { throw 'Creating the incomplete ZIP failed' }
Add-Content $env:GITHUB_ENV "CMB_REVIEW_RESOURCES=$validation"

Add-Type -AssemblyName System.Speech
$speech = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
  $speech.SetOutputToWaveFile((Join-Path $validation 'dictation.wav'))
  $speech.Speak('This is a local dictation test.')
} finally {
  $speech.Dispose()
}
