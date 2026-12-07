$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$assets = $env:CMB_REVIEW_RESOURCES
& (Join-Path $assets 'pi\Install-Pi.ps1')
& (Join-Path $assets 'kimi\Install-Kimi.ps1')
Copy-Item 'config/scripts/desktop-distribution/windows/qwen-code/Install-QwenCode.ps1' $env:CMB_WIN_QWEN_SMOKE -Force
& (Join-Path $env:CMB_WIN_QWEN_SMOKE 'Install-QwenCode.ps1')
$setup = Start-Process -FilePath (Join-Path $assets 'dsh-tui-setup-win-x64.exe') -ArgumentList '/S' -PassThru
if (!$setup.WaitForExit(180000)) {
  $setup.Kill()
  throw 'DSH silent installer timed out.'
}
if ($setup.ExitCode -ne 0) { throw "DSH setup failed with exit code $($setup.ExitCode)" }

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$env:Path = "$userPath;$env:Path"
$expected = [ordered]@{ pi = '1.8.0'; qwen = '0.29.5'; kimi = '2.9.0'; dsh = '0.2.2-rc.5'; 'dsh-tui' = '0.20.2' }
$versions = [ordered]@{}
foreach ($name in $expected.Keys) {
  $command = Get-Command $name -CommandType Application | Select-Object -First 1
  if ((Split-Path $command.Source -Parent) -notin ($userPath -split ';')) {
    throw "$name did not resolve from the installed user PATH"
  }
  $result = (& $command.Source --version | Out-String).Trim()
  if ($result -notmatch [regex]::Escape($expected[$name])) { throw "Unexpected $name version: $result" }
  $versions[$name] = [ordered]@{ version = $result; executable = $command.Source }
}
$versions | ConvertTo-Json -Depth 3 | Set-Content "$env:RUNNER_TEMP/agent-install-verification.json"
