$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

$assets = $env:CMB_REVIEW_RESOURCES
$install = [ordered]@{
  pi = { & (Join-Path $assets 'pi\Install-Pi.ps1') }
  kimi = { & (Join-Path $assets 'kimi\Install-Kimi.ps1') }
  qwen = {
    Copy-Item 'config/scripts/desktop-distribution/windows/qwen-code/Install-QwenCode.ps1' $env:CMB_WIN_QWEN_SMOKE -Force
    & (Join-Path $env:CMB_WIN_QWEN_SMOKE 'Install-QwenCode.ps1')
  }
  dsh = {
    $setup = Start-Process -FilePath (Join-Path $assets 'dsh-tui-setup-win-x64.exe') -ArgumentList '/S' -PassThru
    if (!$setup.WaitForExit(180000)) {
      $setup.Kill()
      throw 'DSH silent installer timed out.'
    }
    if ($setup.ExitCode -ne 0) { throw "DSH setup failed with exit code $($setup.ExitCode)" }
  }
}
$failed = [ordered]@{}
foreach ($name in $install.Keys) {
  Write-Host "Installing $name with outbound traffic blocked"
  try { & $install[$name] }
  catch { $failed[$name] = [string]$_; Write-Warning "$($name): $_" }
}

$userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$env:Path = "$userPath;$env:Path"
$expected = [ordered]@{ pi = '1.8.0'; qwen = '0.29.5'; kimi = '2.9.0'; dsh = '0.2.2-rc.5'; 'dsh-tui' = '0.20.2' }
$versions = [ordered]@{}
foreach ($name in $expected.Keys) {
  try {
    $command = Get-Command $name -CommandType Application | Select-Object -First 1
    if ((Split-Path $command.Source -Parent) -notin ($userPath -split ';')) {
      throw "$name did not resolve from the installed user PATH"
    }
    Write-Host "Checking $name on the user PATH"
    $result = (& $command.Source --version | Out-String).Trim()
    if ($result -notmatch [regex]::Escape($expected[$name])) { throw "Unexpected $name version: $result" }
    $versions[$name] = [ordered]@{ version = $result; executable = $command.Source }
  } catch {
    if (!$failed.Contains($name)) { $failed[$name] = [string]$_ }
    Write-Warning "$($name): $_"
  }
}
[ordered]@{ installed = $versions; failed = $failed } |
  ConvertTo-Json -Depth 4 | Set-Content "$env:RUNNER_TEMP/agent-install-verification.json"
