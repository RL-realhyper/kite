param([string]$From, [string]$To, [string]$New = '', [string]$Chip = 'x64', [switch]$MustWork, [switch]$AsKiteDoes)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$application = Join-Path $env:LOCALAPPDATA 'Kite\Application'
$lines = @()
function Get-Setup($version) {
  $target = Join-Path $env:RUNNER_TEMP "kite-$version-windows-$Chip-setup.exe"
  Invoke-WebRequest "https://github.com/RL-realhyper/kite/releases/download/v$version/kite-$version-windows-$Chip-setup.exe" -OutFile $target
  $target
}
function Read-Files {
  $folder = Get-ChildItem $application -Directory | Where-Object Name -match '^\d+(\.\d+){3}$' | Select-Object -First 1
  $found = @{}
  Get-ChildItem $folder.FullName -Recurse -File | ForEach-Object { $found[$_.FullName.Substring($folder.FullName.Length)] = "$($_.Length) $((Get-FileHash $_.FullName).Hash.Substring(0, 12))" }
  $found
}
function Compare-Files($title, $one, $two) {
  $different = @($two.Keys | Where-Object { $one[$_] -ne $two[$_] })
  $sizes = @($different | Where-Object { ("$($one[$_])" -split ' ')[0] -ne ($two[$_] -split ' ')[0] })
  "${title}: $($different.Count) of $($two.Count) files differ, $($sizes.Count) also in size: $(($sizes | Select-Object -First 12) -join ' ')"
}
$old = Get-Setup $From
$new = if ($New) { (Resolve-Path $New).Path } else { Get-Setup $To }
$lines += "install $From : exit $((Start-Process $old '--do-not-launch-chrome' -Wait -PassThru).ExitCode)"
$first = Read-Files
Remove-Item "$env:TEMP\*installer*.log" -ErrorAction SilentlyContinue
function Update-AsKiteDoes {
  $folder = Get-ChildItem $application -Directory | Where-Object Name -match '^\d+(\.\d+){3}$' | Select-Object -First 1 -ExpandProperty FullName
  $plan = Join-Path $env:LOCALAPPDATA "kite-update\$([Guid]::NewGuid().ToString('N').Substring(0, 16))"
  New-Item -ItemType Directory $plan -Force | Out-Null
  $setup = Join-Path $plan "kite-$To-windows-$Chip-setup.exe"
  Copy-Item $new $setup
  Copy-Item (Join-Path $folder 'kite-update.exe') $plan
  $program = Join-Path $application 'chrome.exe'
  [IO.File]::WriteAllText((Join-Path $plan 'plan.json'), (@{ kind = 'setup'; target = $program; program = $program; file = $setup; browser = 0 } | ConvertTo-Json))
  New-Item -ItemType File (Join-Path $plan 'relaunch') | Out-Null
  $watch = [Diagnostics.Stopwatch]::StartNew()
  Start-Process (Join-Path $plan 'kite-update.exe') -ArgumentList 'apply', "`"$plan`"" -WorkingDirectory $folder
  do {
    Start-Sleep 2
    $busy = @(Get-Process | Where-Object { $_.ProcessName -match '^(kite-update|kite-installer|setup|kite-[0-9].*setup)$' })
  } while ($busy.Count -and $watch.Elapsed.TotalSeconds -lt 300)
  Start-Sleep 6
  $open = @(Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $program }).Count -gt 0
  Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $program } | Stop-Process -Force
  Start-Sleep 3
  "update to $To the way Kite does it : $([int]$watch.Elapsed.TotalSeconds) s, Kite opened again: $open"
}
if ($AsKiteDoes) { $lines += Update-AsKiteDoes }
else { $lines += "install $To over it : exit $((Start-Process $new '--do-not-launch-chrome','--verbose-logging' -Wait -PassThru).ExitCode)" }
$second = Read-Files
$lines += Compare-Files 'after the update, against before' $first $second
$logs = @(Get-ChildItem $env:TEMP -Filter '*nstaller*.log' -ErrorAction SilentlyContinue)
$lines += "logs: $(($logs | ForEach-Object Name) -join ' ')"
foreach ($log in $logs) { $lines += (Get-Content $log.FullName | Select-String 'ERROR|differ|identical|same version|install_status|Exit|return' | Select-Object -Last 14 | ForEach-Object { $_.Line.Substring(0, [Math]::Min(230, $_.Line.Length)) }) }
Rename-Item $application "$application-old"
$lines += "install $To fresh : exit $((Start-Process $new '--do-not-launch-chrome' -Wait -PassThru).ExitCode)"
$third = Read-Files
$lines += Compare-Files "a fresh $To, against $From" $first $third
$lines += "chrome.dll $From $($first['\chrome.dll']), updated $($second['\chrome.dll']), fresh $To $($third['\chrome.dll'])"
$replaced = $second['\chrome.dll'] -eq $third['\chrome.dll']
$lines += "the update replaced the browser: $replaced"
$lines | Write-Output
Write-Output "::notice title=What the update did::$(($lines -join '%0A'))"
if ($MustWork -and -not $replaced) { Write-Output '::error title=Not updated::The old browser is still there after the update.'; exit 1 }
