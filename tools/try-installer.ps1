param(
  [Parameter(Mandatory)][string]$Setup,
  [Parameter(Mandatory)][string]$Msi,
  [Parameter(Mandatory)][string]$Product,
  [Parameter(Mandatory)][string]$Shots,
  [string]$Prefix = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing, System.Windows.Forms, UIAutomationClient, UIAutomationTypes
New-Item -ItemType Directory -Force $Shots | Out-Null
$results = [ordered]@{}
$details = [ordered]@{}

function Save-Screen([string]$Name) {
  $area = [Windows.Forms.SystemInformation]::VirtualScreen
  $picture = New-Object Drawing.Bitmap $area.Width, $area.Height
  $draw = [Drawing.Graphics]::FromImage($picture)
  $draw.CopyFromScreen($area.Location, [Drawing.Point]::Empty, $area.Size)
  $picture.Save((Join-Path $Shots "$Prefix$Name.png"))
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

function Read-Window([int]$ProcessId) {
  $condition = New-Object Windows.Automation.PropertyCondition ([Windows.Automation.AutomationElement]::ProcessIdProperty, $ProcessId)
  $parts = [Windows.Automation.AutomationElement]::RootElement.FindAll([Windows.Automation.TreeScope]::Descendants, $condition)
  (@($parts | ForEach-Object { $_.Current.Name } | Where-Object { $_ } | Select-Object -Unique) -join ', ')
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

function Get-Shortcuts([string]$Program) {
  $shell = New-Object -ComObject WScript.Shell
  @(Get-ChildItem ([Environment]::GetFolderPath('Programs')), ([Environment]::GetFolderPath('DesktopDirectory')) -Recurse -Filter *.lnk -ErrorAction SilentlyContinue |
    Where-Object { $shell.CreateShortcut($_.FullName).TargetPath -eq $Program }).Count
}

function Test-Changes {
  $folder = Join-Path $env:LOCALAPPDATA "$Product\Application"
  $program = Join-Path $folder 'chrome.exe'
  $data = Join-Path $env:LOCALAPPDATA "$Product\User Data"

  $lost = Get-ChildItem $folder -Recurse -Filter sv.pak | Select-Object -First 1
  Remove-Item $lost.FullName
  Start-Process $program | Out-Null
  Start-Sleep 12
  $window = Start-Process $Setup -PassThru
  $repair = Wait-Button $window.Id 'Repair' 40
  Start-Sleep 1
  Save-Screen 'windows-setup-4-installed'
  $results['Setup offers Repair, Change location and Uninstall'] = [bool]$repair -and [bool](Find-Button $window.Id 'Change location') -and [bool](Find-Button $window.Id 'Uninstall') -and [bool](Find-Button $window.Id 'Update')
  if (-not $repair) { return }
  Press-Button $repair
  Start-Sleep -Milliseconds 1500
  Save-Screen 'windows-setup-5-repairing'
  $open = Wait-Button $window.Id 'Open Kite' 240
  $results['Repair closes Kite and puts its files back'] = [bool]$open -and (Test-Path $lost.FullName)
  $details['Repair closes Kite and puts its files back'] = "file back $(Test-Path $lost.FullName), the window says: $(Read-Window $window.Id)"
  Stop-Process -Id $window.Id -Force
  Start-Sleep 2

  $place = Join-Path $env:SystemDrive 'Moved apps'
  New-Item -ItemType Directory -Force $place | Out-Null
  $move = Start-Process $Setup -ArgumentList "`"--move-to=$place`"" -PassThru
  $finished = $move.WaitForExit(240000)
  $moved = Join-Path $place "$Product\Application\chrome.exe"
  $details['Kite moves to another folder'] = "finished $finished, code $(if ($finished) { $move.ExitCode } else { 'none' }), new program $(Test-Path $moved), old folder $(Test-Path $folder)$(if (Test-Path $folder) { ' with ' + ((Get-ChildItem $folder -Recurse -File -ErrorAction SilentlyContinue | Select-Object -First 6 | ForEach-Object { $_.Name }) -join ', ') }), new folder $((Get-ChildItem $place -Recurse -Depth 2 -ErrorAction SilentlyContinue | Select-Object -First 8 | ForEach-Object { $_.Name }) -join ', ')"
  $results['Kite moves to another folder'] = $finished -and $move.ExitCode -eq 0 -and (Test-Path $moved) -and -not (Test-Path $folder)
  $results['Bookmarks and settings stay after moving'] = Test-Path (Join-Path $data 'Local State')
  $details['Shortcuts follow Kite to its new folder'] = "$(Get-Shortcuts $moved) to the new folder, $(Get-Shortcuts $program) to the old one"
  $results['Shortcuts follow Kite to its new folder'] = (Get-Shortcuts $moved) -gt 0 -and (Get-Shortcuts $program) -eq 0
  if (-not (Test-Path $moved)) { return }
  Start-Process $moved | Out-Null
  Start-Sleep 15
  Save-Screen 'windows-kite-moved'
  $results['Kite starts from its new folder'] = [bool](Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $moved -and $_.MainWindowHandle -ne 0 })
  $again = Start-Process $Setup -ArgumentList '--do-not-launch-chrome' -PassThru
  $finished = $again.WaitForExit(240000)
  Get-Process chrome -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $moved } | Stop-Process -Force
  Start-Sleep 2
  $results['Updates stay in the new folder'] = $finished -and -not (Test-Path $program)

  $window = Start-Process $Setup -PassThru
  $uninstall = Wait-Button $window.Id 'Uninstall' 40
  if (-not $uninstall) { $results['Setup uninstalls Kite'] = $false; return }
  Press-Button $uninstall
  $keep = Wait-Button $window.Id 'Keep Kite' 10
  Start-Sleep 1
  Save-Screen 'windows-setup-6-uninstall'
  Press-Button (Find-Button $window.Id 'Uninstall')
  $until = (Get-Date).AddSeconds(120)
  while ((Test-Path $moved) -and (Get-Date) -lt $until) { Start-Sleep 1 }
  Start-Sleep 3
  Save-Screen 'windows-setup-7-goodbye'
  $results['Setup uninstalls Kite'] = [bool]$keep -and -not (Test-Path $moved) -and (Get-Shortcuts $moved) -eq 0
  $results['Uninstalling keeps your data unless you ask'] = Test-Path (Join-Path $data 'Local State')
  Stop-Process -Id $window.Id -Force -ErrorAction SilentlyContinue
}

function Test-Msi {
  $window = Start-Process msiexec.exe -ArgumentList '/i', "`"$Msi`"" -PassThru
  Start-Sleep 12
  Save-Screen 'windows-msi-1-welcome'
  Stop-Process -Id $window.Id -Force -ErrorAction SilentlyContinue
  Start-Sleep 2
  $log = Join-Path $Shots "${Prefix}msi.txt"
  $quiet = Start-Process msiexec.exe -ArgumentList '/i', "`"$Msi`"", '/qn', '/norestart', '/l*v', "`"$log`"" -PassThru -Wait
  $results['The MSI installs Kite'] = $quiet.ExitCode -eq 0 -and (Test-Path (Join-Path $env:ProgramFiles "$Product\chrome.exe"))
  if ($quiet.ExitCode -eq 0) { Remove-Item $log }
  $gone = Start-Process msiexec.exe -ArgumentList '/x', "`"$Msi`"", '/qn', '/norestart' -PassThru -Wait
  $results['The MSI uninstalls cleanly'] = $gone.ExitCode -eq 0 -and -not (Test-Path (Join-Path $env:ProgramFiles "$Product\chrome.exe"))
}

foreach ($test in 'Test-Setup', 'Test-Changes', 'Test-Msi') {
  try { & $test } catch { $results["$test ran"] = $false; Write-Output "::warning title=$test::$_" }
}
$results | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $Shots "${Prefix}windows.json")
$results.GetEnumerator() | ForEach-Object { Write-Output "::notice title=$(if ($_.Value) { 'Passed' } else { 'Failed' })::$($_.Key)$(if (-not $_.Value -and $details.Contains($_.Key)) { ' (' + $details[$_.Key] + ')' })" }
if ($results.Values -contains $false) { exit 1 }
