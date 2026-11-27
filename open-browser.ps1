$ErrorActionPreference = 'SilentlyContinue'

$url = 'http://127.0.0.1:4173'
$edgeCandidates = @()
if (${env:ProgramFiles(x86)}) {
  $edgeCandidates += Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'
}
if ($env:ProgramFiles) {
  $edgeCandidates += Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe'
}
$edge = $edgeCandidates | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1

if ($edge) {
  Start-Process -FilePath $edge -ArgumentList "--app=$url"
} else {
  Start-Process -FilePath $url
}

# Give the browser a moment to create/activate the window, then use
# WScript.Shell.AppActivate, which is more reliable than SetForegroundWindow
# when the launcher itself is not the foreground process.
Start-Sleep -Seconds 2
$shell = New-Object -ComObject WScript.Shell
for ($i = 0; $i -lt 20; $i++) {
  if ($shell.AppActivate('PageNest')) { exit 0 }
  Start-Sleep -Milliseconds 500
}

$focus = Join-Path $PSScriptRoot 'focus-browser.ps1'
if (Test-Path -LiteralPath $focus) {
  & powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File $focus
}
exit 1
