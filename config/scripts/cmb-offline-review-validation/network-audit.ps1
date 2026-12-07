param([Parameter(Mandatory)][string]$SmokeFile, [Parameter(Mandatory)][string]$AppDirectory)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

function Read-AuditEvents([int]$Id, [datetime]$Since) {
  Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = $Id; StartTime = $Since } -ErrorAction SilentlyContinue |
    Sort-Object RecordId | ForEach-Object {
      $fields = @{}
      foreach ($data in ([xml]$_.ToXml()).Event.EventData.Data) { $fields[[string]$data.Name] = [string]$data.'#text' }
      $fields
    }
}

function Convert-AuditPid([string]$Value) {
  if ($Value -match '^0x') { return [Convert]::ToInt64($Value.Substring(2), 16) }
  return [long]$Value
}

$ruleGroup = 'CMB offline review runtime'
$backup = Join-Path $env:RUNNER_TEMP 'cmb-review-audit.csv'
auditpol.exe /backup "/file:$backup"
$profiles = @(Get-NetFirewallProfile)
$existing = @(Get-NetFirewallRule -PolicyStore PersistentStore -Direction Outbound -Enabled True -Action Allow)
$runnerPaths = @(Get-Process -Name 'Runner.Listener','Runner.Worker' -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Path -Unique)
if ($runnerPaths.Count -eq 0) { throw 'Could not locate CI runner processes' }
function Restore-InstallNetwork {
  foreach ($profile in $profiles) {
    Set-NetFirewallProfile -Profile $profile.Name -Enabled $profile.Enabled -DefaultOutboundAction $profile.DefaultOutboundAction
  }
  if ($existing.Count -gt 0) { $existing | Enable-NetFirewallRule }
  Remove-NetFirewallRule -Group $ruleGroup -ErrorAction SilentlyContinue
}
$originalUserPath = [Environment]::GetEnvironmentVariable('Path', 'User')
$installNetworkRestored = $false
try {
  auditpol.exe /set '/subcategory:Filtering Platform Connection' /failure:enable
  auditpol.exe /set '/subcategory:Process Creation' /success:enable
  if ($existing.Count -gt 0) { $existing | Disable-NetFirewallRule }
  foreach ($path in $runnerPaths) {
    New-NetFirewallRule -DisplayName "CI control plane $path" -Group $ruleGroup -Direction Outbound -Action Allow -Program $path | Out-Null
  }
  New-NetFirewallRule -DisplayName 'CI DNS resolution' -Group $ruleGroup -Direction Outbound -Action Allow -Program "$env:SystemRoot\System32\svchost.exe" -Service Dnscache -Protocol UDP -RemotePort 53 | Out-Null
  Set-NetFirewallProfile -Profile Domain,Private,Public -Enabled True -DefaultOutboundAction Block
  $probeTime = Get-Date
  $nodePath = (Get-Command node.exe).Source
  New-NetFirewallRule -DisplayName 'CMB runtime negative control' -Group $ruleGroup -Direction Outbound -Action Block -Program $nodePath -RemoteAddress Internet | Out-Null
  $PSNativeCommandUseErrorActionPreference = $false
  node -e "const s=require('net').connect(443,'registry.npmjs.org');s.setTimeout(5000);s.on('error',()=>process.exit(42));s.on('timeout',()=>process.exit(43));s.on('connect',()=>process.exit(44))"
  $probeCode = $LASTEXITCODE
  $PSNativeCommandUseErrorActionPreference = $true
  Remove-NetFirewallRule -DisplayName 'CMB runtime negative control'
  $deadline = [datetime]::UtcNow.AddSeconds(12)
  do {
    $networkEvents = @(Read-AuditEvents 5157 $probeTime)
    $createdProcesses = @(Read-AuditEvents 4688 $probeTime)
    $probeEvents = @($networkEvents | Where-Object { $_.Application -match '\\node\.exe$' })
    $probeProcesses = @($createdProcesses | Where-Object { $_.NewProcessName -match '\\node\.exe$' })
    if ($probeEvents.Count -gt 0 -and $probeProcesses.Count -gt 0) { break }
    Start-Sleep -Milliseconds 250
  } while ([datetime]::UtcNow -lt $deadline)
  Write-Host "Probe exit $probeCode, 5157 total $($networkEvents.Count) matched $($probeEvents.Count), 4688 total $($createdProcesses.Count) matched $($probeProcesses.Count)"
  if ($probeCode -ne 42 -or !$probeEvents.Count -or !$probeProcesses.Count) { throw 'Network or process-creation negative control failed' }
  $probeIds = @($probeProcesses | ForEach-Object { Convert-AuditPid $_.NewProcessId })
  if (!($probeEvents | Where-Object { (Convert-AuditPid $_.ProcessID) -in $probeIds })) { throw 'Could not correlate process creation and blocked connection' }

  & (Join-Path $PSScriptRoot 'install-agents.ps1')
  Restore-InstallNetwork
  $installNetworkRestored = $true
  # Keep the CI control plane reachable while tracking all allowed and denied app-owned traffic.
  auditpol.exe /set '/subcategory:Filtering Platform Connection' /success:enable /failure:enable
  $executable = Join-Path $AppDirectory 'Orca.exe'
  $companionCommands = @(Get-Command gh.exe,git.exe,wsl.exe -CommandType Application -ErrorAction SilentlyContinue |
    Select-Object -ExpandProperty Source -Unique)
  foreach ($application in @($executable) + $companionCommands) {
    New-NetFirewallRule -DisplayName "CMB audit $application" -Group $ruleGroup -Direction Outbound -Action Block -Program $application -RemoteAddress Internet | Out-Null
  }
  $start = Get-Date
  $smokeErrors = @()
  foreach ($mode in @('upgrade', 'clean')) {
    $stdout = Join-Path $env:RUNNER_TEMP "desktop-$mode-stdout.txt"
    $stderr = Join-Path $env:RUNNER_TEMP "desktop-$mode-stderr.txt"
    $arguments = ('"{0}" "{1}" "{2}" {3}' -f $SmokeFile, $AppDirectory, $env:RUNNER_TEMP, $mode)
    $verification = Start-Process -FilePath $nodePath -ArgumentList $arguments -PassThru -NoNewWindow -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    if (!$verification.WaitForExit(230000)) {
      $PSNativeCommandUseErrorActionPreference = $false
      taskkill.exe /PID $verification.Id /T /F | Out-Null
      $PSNativeCommandUseErrorActionPreference = $true
      $smokeErrors += "$mode profile timed out"
    } elseif ($verification.ExitCode -ne 0) {
      $smokeErrors += "$mode profile failed with exit $($verification.ExitCode)"
    }
    Get-Content $stdout,$stderr
  }

  $owned = [Collections.Generic.HashSet[long]]::new()
  $roots = @(Get-ChildItem "$env:RUNNER_TEMP/desktop-*-verification.json" | ForEach-Object {
    (Get-Content -LiteralPath $_.FullName -Raw | ConvertFrom-Json).appPid
  })
  foreach ($root in $roots) { if ($root) { $owned.Add([long]$root) | Out-Null } }
  $processes = [Collections.Generic.List[object]]::new()
  foreach ($event in @(Read-AuditEvents 4688 $start)) {
    $childId = Convert-AuditPid $event.NewProcessId
    $parentId = Convert-AuditPid $event.ProcessId
    if ($owned.Contains($childId) -or $event.NewProcessName -match '\\Orca\.exe$' -or $owned.Contains($parentId)) {
      $owned.Add($childId) | Out-Null
      $processes.Add([ordered]@{ pid = $childId; parent = $parentId; executable = $event.NewProcessName })
    }
  }
  if (!$owned.Count) { throw 'Audit did not locate any Orca processes' }
  function Read-OwnedConnectionAttempts([int]$EventId) {
    Read-AuditEvents $EventId $start | Where-Object {
      $owned.Contains((Convert-AuditPid $_.ProcessId)) -and
        $_.DestAddress -notin @('127.0.0.1','::1','::ffff:127.0.0.1') -and
        $_.Direction -ne '%%14592'
    } | Select-Object Application,ProcessId,DestAddress,DestPort,Protocol,Direction
  }
  $blocked = @(Read-OwnedConnectionAttempts 5157)
  $allowed = @(Read-OwnedConnectionAttempts 5156)
  [ordered]@{
    firewallProbeCount = $probeEvents.Count
    appPids = $roots
    auditedProcesses = $processes
    blockedOrcaConnectionAttempts = $blocked.Count
    allowedOrcaConnectionAttempts = $allowed.Count
    blockedConnections = $blocked
    allowedConnections = $allowed
    backgroundWindowSeconds = 65
  } | ConvertTo-Json -Depth 6 | Set-Content "$env:RUNNER_TEMP/network-verification.json"
  if ($smokeErrors.Count) { throw ($smokeErrors -join ', ') }
  $agentReport = Get-Content "$env:RUNNER_TEMP/agent-install-verification.json" -Raw | ConvertFrom-Json -AsHashtable
  if ($agentReport.failed.Count) { throw 'At least one offline installer or command failed. See agent-install-verification.json.' }
  if ($blocked.Count -or $allowed.Count) { throw 'Detected non-loopback connection attempts. See network-verification.json.' }
} finally {
  [Environment]::SetEnvironmentVariable('Path', $originalUserPath, 'User')
  if (!$installNetworkRestored) { Restore-InstallNetwork }
  Remove-NetFirewallRule -Group $ruleGroup -ErrorAction SilentlyContinue
  auditpol.exe /restore "/file:$backup"
}
