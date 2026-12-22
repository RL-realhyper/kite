param(
  [Parameter(Mandatory)][string]$Product,
  [Parameter(Mandatory)][string]$Version,
  [Parameter(Mandatory)][string]$Icon,
  [Parameter(Mandatory)][string]$Installer,
  [Parameter(Mandatory)][string]$Output
)
$ErrorActionPreference = 'Stop'

$here = $PSScriptRoot
$kite = (Resolve-Path (Join-Path $here '..\..\..')).Path
$framework = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319'
$work = Join-Path ([IO.Path]::GetTempPath()) ('kite-setup-build-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory $work | Out-Null

try {
  $resources = Join-Path $work 'KiteSetup.g.resources'
  $writer = New-Object System.Resources.ResourceWriter $resources
  $writer.AddResource('setupwindow.xaml', [IO.File]::OpenRead((Join-Path $here 'SetupWindow.xaml')), $true)
  $writer.AddResource('fonts/instrumentserif.ttf', [IO.File]::OpenRead((Join-Path $kite 'engine\kite\android\res\font\kite_display.ttf')), $true)
  $writer.Close()

  $number = ($Version -split '-')[0]
  $about = Join-Path $work 'About.cs'
  @"
using System.Reflection;
[assembly: System.Runtime.Versioning.TargetFramework(".NETFramework,Version=v4.7.2")]
[assembly: AssemblyTitle("$Product Setup")]
[assembly: AssemblyProduct("$Product")]
[assembly: AssemblyCompany("Vane Labs")]
[assembly: AssemblyVersion("$number.0")]
[assembly: AssemblyFileVersion("$number.0")]
[assembly: AssemblyInformationalVersion("$Version")]
"@ | Set-Content -Encoding utf8 $about

  $window = Join-Path $work 'KiteSetup.exe'
  & (Join-Path $framework 'csc.exe') /nologo /target:winexe /optimize+ /warnaserror+ /platform:anycpu /codepage:65001 `
    "/out:$window" "/win32icon:$Icon" "/win32manifest:$(Join-Path $here 'app.manifest')" "/resource:$resources,KiteSetup.g.resources" `
    "/lib:$(Join-Path $framework 'WPF')" /reference:PresentationFramework.dll /reference:PresentationCore.dll /reference:WindowsBase.dll /reference:System.Xaml.dll /reference:UIAutomationTypes.dll /reference:UIAutomationProvider.dll `
    $about (Join-Path $here 'Program.cs') (Join-Path $here 'Payload.cs') (Join-Path $here 'Installed.cs') (Join-Path $here 'FolderPicker.cs') (Join-Path $here 'SetupWindow.cs')
  if ($LASTEXITCODE -ne 0) { throw 'The setup window did not compile.' }

  $hash = (Get-FileHash -Algorithm SHA256 $Installer).Hash
  $trailer = New-Object System.Collections.Generic.List[byte]
  for ($i = 0; $i -lt $hash.Length; $i += 2) { $trailer.Add([Convert]::ToByte($hash.Substring($i, 2), 16)) }
  $trailer.AddRange([BitConverter]::GetBytes([long](Get-Item $Installer).Length))
  $trailer.AddRange([Text.Encoding]::ASCII.GetBytes('KITESET1'))

  Copy-Item $window $Output -Force
  $target = [IO.File]::Open((Resolve-Path $Output).Path, 'Append')
  try {
    $source = [IO.File]::OpenRead((Resolve-Path $Installer).Path)
    try { $source.CopyTo($target) } finally { $source.Close() }
    $target.Write($trailer.ToArray(), 0, $trailer.Count)
  } finally { $target.Close() }
  Write-Output "Made $Output"
} finally {
  Remove-Item -Recurse -Force $work
}
