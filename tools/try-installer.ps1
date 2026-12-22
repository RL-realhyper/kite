param(
  [Parameter(Mandatory)][string]$Setup,
  [Parameter(Mandatory)][string]$Msi,
  [Parameter(Mandatory)][string]$Product,
  [Parameter(Mandatory)][string]$Shots
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms, UIAutomationClient, UIAutomationTypes
New-Item -ItemType Directory -Force $Shots | Out-Null
$results = [ordered]@{}

function Save-Screen([string]$Name) {
  $area = [Windows.Forms.SystemInformation]::VirtualScreen
  $picture = New-Object Drawing.Bitmap $area.Width, $area.Height
  $draw = [Drawing.Graphics]::FromImage($picture)
  $draw.CopyFromScreen($area.Location, [Drawing.Point]::Empty, $area.Size)
  $picture.Save((Join-Path $Shots "$Name.png"))
  $draw.Dispose()
  $picture.Dispose()
}

function Find-Button([int]$ProcessId, [string]$Name) {
  $condition = New-Object Windows.Automation.AndCondition `
    (New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::ProcessIdProperty, $ProcessId)), `
    (New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::NameProperty, $Name)), `
    (New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::ControlTypeProperty, [Windows.Automation.ControlType]::Button))
  [Windows.Automation.AutomationElement]::RootElement.FindFirst([Windows.Automation.TreeScope]::Descendants, $condition)
}

function Wait-Button([int]$ProcessId, [string]$Name, [int]$Seconds) {
  $until = (Get-Date).AddSeconds($Seconds)
  while ((Get-Date) -lt $until) {
    $button = Find-Button $ProcessId $Name
    if ($button) { return $button }
    Start-Sleep -Milliseconds 500
  }
  $null
}

function Press-Button($Button) {
  $Button.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke()
}

function Test-Setup {
  $program = Join-Path $env:LOCALAPPDATA "$Product\Application\chrome.exe"
  $window = Start-Process $Setup -PassThru
  $install = Wait-Button $window.Id 'Install' 40
  Start-Sleep 1
  Save-Screen 'windows-setup-1-start'
  $results['The setup window opens'] = [bool]$install
  if (-not $install) { return }
  Press-Button $install
  Start-Sleep -Milliseconds 1200
  Save-Screen 'windows-setup-2-installing'
  $open = Wait-Button $window.Id 'Open Kite' 240
  Start-Sleep 1
  Save-Screen 'windows-setup-3-done'
  $results['Setup installs Kite'] = [bool]$open -and (Test-Path $program)
  if (-not $open) { Stop-Process -Id $window.Id -Force; return }
  Press-Button $open
  Start-Sleep 25
  Save-Screen 'windows-kite-first-start'
  $results['Kite starts on Windows'] = [bool](Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $program -and $_.MainWindowHandle -ne 0 })
  Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $program } | Stop-Process -Force
  Start-Sleep 2
  $quiet = Start-Process $Setup -ArgumentList '--do-not-launch-chrome' -PassThru
  $finished = $quiet.WaitForExit(240000)
  $results['A quiet update works'] = $finished -and $quiet.ExitCode -eq 0
}

function Test-Msi {
  $window = Start-Process msiexec.exe -ArgumentList '/i', "`"$Msi`"" -PassThru
  Start-Sleep 12
  Save-Screen 'windows-msi-1-welcome'
  Stop-Process -Id $window.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep 2
  $log = Join-Path $Shots 'msi.txt'
  $quiet = Start-Process msiexec.exe -ArgumentList '/i', "`"$Msi`"", '/qn', '/norestart', '/l*v', "`"$log`"" -PassThru -Wait
  $results['The MSI installs Kite'] = $quiet.ExitCode -eq 0 -and (Test-Path (Join-Path $env:ProgramFiles "$Product\chrome.exe"))
  if ($quiet.ExitCode -eq 0) { Remove-Item $log }
  $gone = Start-Process msiexec.exe -ArgumentList '/x', "`"$Msi`"", '/qn', '/norestart' -PassThru -Wait
  $results['The MSI uninstalls cleanly'] = $gone.ExitCode -eq 0 -and -not (Test-Path (Join-Path $env:ProgramFiles "$Product\chrome.exe"))
}

foreach ($test in 'Test-Setup', 'Test-Msi') {
  try { & $test } catch { $results["$test ran"] = $false; Write-Output "::warning title=$test::$_" }
}
$results | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $Shots 'windows.json')
$results.GetEnumerator() | ForEach-Object { Write-Output "::notice title=$(if ($_.Value) { 'Passed' } else { 'Failed' })::$($_.Key)" }
if ($results.Values -contains $false) { exit 1 }
