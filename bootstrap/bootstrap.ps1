# PageNest first-run bootstrap. Windows PowerShell 5.1 compatible.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}

$NodeVersion = '24.22.2'
$Root = Split-Path -Parent $PSScriptRoot
$RuntimeRoot = Join-Path $Root 'runtime'
$DataRoot = Join-Path $Root 'data'
$DeviceFile = Join-Path $DataRoot '.device'
$InstalledFile = Join-Path $RuntimeRoot 'installed.json'
$LogFile = Join-Path $RuntimeRoot 'bootstrap.log'
$Launcher = Join-Path $Root 'launcher.js'
$ChecksumsFile = Join-Path $PSScriptRoot 'checksums.json'
$PayloadRoot = Join-Path $PSScriptRoot 'payload'

New-Item -ItemType Directory -Force -Path $RuntimeRoot | Out-Null
function Write-Log([string]$message) {
  try {
    Add-Content -LiteralPath $LogFile -Value ('[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message) -Encoding UTF8
  } catch {}
}

function Show-Error([string]$message) {
  Write-Log "ERROR: $message"
  try {
    Add-Type -AssemblyName System.Windows.Forms
    [System.Windows.Forms.MessageBox]::Show(
      "$message`n`n日志：$LogFile",
      '页间 PageNest 初始化失败',
      [System.Windows.Forms.MessageBoxButtons]::OK,
      [System.Windows.Forms.MessageBoxIcon]::Error
    ) | Out-Null
  } catch {
    Write-Host $message -ForegroundColor Red
    Read-Host '按回车退出'
  }
}

function Get-NodeArch {
  if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') {
    return 'arm64'
  }
  if ([Environment]::Is64BitOperatingSystem) {
    return 'x64'
  }
  throw '当前系统不是 64 位 Windows，暂不支持。'
}

function Test-NodeExe([string]$exe) {
  if (-not (Test-Path -LiteralPath $exe)) { return $false }
  try {
    $version = & $exe -v 2>$null
    return ($version -match '^v24\.')
  } catch {
    return $false
  }
}

function Download-Node([string]$url, [string]$dest) {
  $part = "$dest.part"
  if (Test-Path -LiteralPath $part) { Remove-Item -LiteralPath $part -Force -ErrorAction SilentlyContinue }
  Write-Host "正在下载 Node.js：$url" -ForegroundColor Cyan
  Invoke-WebRequest -Uri $url -OutFile $part -UseBasicParsing -TimeoutSec 180
  if (-not (Test-Path -LiteralPath $part)) { throw '下载没有生成文件。' }
  Move-Item -LiteralPath $part -Destination $dest -Force
}

function Remove-LegacyShortcuts {
  $desktop = [Environment]::GetFolderPath('Desktop')
  if (-not $desktop) { $desktop = Join-Path $env:USERPROFILE 'Desktop' }
  $startup = [Environment]::GetFolderPath('Startup')
  $paths = @(
    (Join-Path $Root '打开页间.lnk'),
    (Join-Path $Root '打开页间（窗口）.lnk'),
    (Join-Path $Root '打开N Pages.lnk'),
    (Join-Path $Root 'N Pages.lnk'),
    (Join-Path $Root 'N Pages（窗口）.lnk'),
    (Join-Path $desktop '页间 PageNest.lnk'),
    (Join-Path $desktop '页间 PageNest（窗口）.lnk'),
    (Join-Path $desktop '打开N Pages.lnk')
  )
  if ($startup) {
    $paths += (Join-Path $startup '页间后台服务.lnk')
    $paths += (Join-Path $startup 'N Pages 后台服务.lnk')
  }
  foreach ($path in $paths) {
    try {
      if (Test-Path -LiteralPath $path) {
        Remove-Item -LiteralPath $path -Force -ErrorAction Stop
        Write-Log "old shortcut removed: $path"
      }
    } catch {
      Write-Log "old shortcut remove failed: $path :: $($_.Exception.Message)"
    }
  }
}

function Create-Shortcut([string]$nodeExe) {
  Remove-LegacyShortcuts
  $desktop = [Environment]::GetFolderPath('Desktop')
  if (-not $desktop) { $desktop = Join-Path $env:USERPROFILE 'Desktop' }
  $edgeCandidates = @()
  if (${env:ProgramFiles(x86)}) {
    $edgeCandidates += (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe')
  }
  if ($env:ProgramFiles) {
    $edgeCandidates += (Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe')
  }
  $edge = @($edgeCandidates) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -First 1
  $icon = if ($edge) { "$edge,0" } else { "$nodeExe,0" }
  $shell = New-Object -ComObject WScript.Shell
  foreach ($path in @((Join-Path $Root '打开N Pages.lnk'), (Join-Path $desktop 'N Pages.lnk'))) {
    try {
      $shortcut = $shell.CreateShortcut($path)
      $shortcut.TargetPath = $nodeExe
      $shortcut.Arguments = '"' + $Launcher + '"'
      $shortcut.WorkingDirectory = $Root
      $shortcut.IconLocation = $icon
      $shortcut.Description = '启动 N Pages 本地阅读服务并用浏览器打开'
      $shortcut.Save()
      Write-Log "shortcut created: $path"
    } catch {
      Write-Log "shortcut failed: $path :: $($_.Exception.Message)"
    }
  }

  if ($edge) {
    foreach ($path in @((Join-Path $Root 'N Pages（窗口）.lnk'), (Join-Path $desktop 'N Pages（窗口）.lnk'))) {
      try {
        $shortcut = $shell.CreateShortcut($path)
        $shortcut.TargetPath = $edge
        $shortcut.Arguments = '--app=http://127.0.0.1:4173'
        $shortcut.WorkingDirectory = $Root
        $shortcut.IconLocation = "$edge,0"
        $shortcut.Description = '以独立窗口打开 N Pages'
        $shortcut.Save()
        Write-Log "window shortcut created: $path"
      } catch {
        Write-Log "window shortcut failed: $path :: $($_.Exception.Message)"
      }
    }
  }
}

function Start-PageNest([string]$nodeExe) {
  if (-not (Test-Path -LiteralPath $Launcher)) {
    throw "找不到 launcher.js：$Launcher"
  }
  $quotedLauncher = '"' + $Launcher + '"'
  Start-Process -FilePath $nodeExe -ArgumentList $quotedLauncher -WorkingDirectory $Root -WindowStyle Hidden
}

function Create-StartupShortcut {
  $startup = [Environment]::GetFolderPath('Startup')
  if (-not $startup) { return }
  $script = Join-Path $Root 'startup.vbs'
  if (-not (Test-Path -LiteralPath $script)) {
    Write-Log 'startup shortcut skipped: startup.vbs missing'
    return
  }
  $wscript = Join-Path $env:SystemRoot 'System32\wscript.exe'
  $path = Join-Path $startup 'N Pages 后台服务.lnk'
  try {
    $shell = New-Object -ComObject WScript.Shell
    $shortcut = $shell.CreateShortcut($path)
    $shortcut.TargetPath = $wscript
    $shortcut.Arguments = '"' + $script + '"'
    $shortcut.WorkingDirectory = $Root
    $shortcut.IconLocation = "$wscript,0"
    $shortcut.Description = '登录 Windows 时在后台启动 N Pages 本地服务'
    $shortcut.Save()
    Write-Log "startup shortcut created: $path"
  } catch {
    Write-Log "startup shortcut failed: $path :: $($_.Exception.Message)"
  }
}

function Wait-PageNest {
  for ($i = 0; $i -lt 120; $i++) {
    try {
      $health = Invoke-RestMethod -Uri 'http://127.0.0.1:4173/api/health' -TimeoutSec 2
      if ($health.ok) { return $true }
    } catch {}
    Start-Sleep -Seconds 1
  }
  return $false
}

function Clear-ApiKey {
  $settingsPath = Join-Path $Root 'data\settings.json'
  if (-not (Test-Path -LiteralPath $settingsPath)) {
    Write-Log 'api key clear skipped: settings.json not found'
    return
  }
  try {
    $raw = Get-Content -LiteralPath $settingsPath -Raw -Encoding UTF8
    if ([string]::IsNullOrWhiteSpace($raw)) { return }
    $settings = $raw | ConvertFrom-Json
    if (-not ($settings.PSObject.Properties.Name -contains 'ai') -or $null -eq $settings.ai) {
      Write-Log 'api key clear skipped: no ai section'
      return
    }
    $hadValue = $false
    if ($settings.ai.PSObject.Properties.Name -contains 'apiKey') {
      $hadValue = -not [string]::IsNullOrEmpty([string]$settings.ai.apiKey)
      $settings.ai.apiKey = ''
    } else {
      $settings.ai | Add-Member -NotePropertyName apiKey -NotePropertyValue '' -Force
    }
    $json = $settings | ConvertTo-Json -Depth 20
    [System.IO.File]::WriteAllText($settingsPath, $json, (New-Object System.Text.UTF8Encoding($false)))
    Write-Log "api key cleared; hadValue=$hadValue"
    if ($hadValue) {
      Write-Host '  已清除上次保存的 AI API Key。' -ForegroundColor DarkYellow
    } else {
      Write-Host '  未发现已保存的 AI API Key。' -ForegroundColor Gray
    }
  } catch {
    Write-Log "api key clear failed: $($_.Exception.Message)"
    throw '无法清理 data\settings.json 中的 API Key。请检查 data 目录是否可写。'
  }
}

function Get-MachineGuidValue {
  try {
    $value = [string](Get-ItemProperty -LiteralPath 'HKLM:\SOFTWARE\Microsoft\Cryptography' -Name MachineGuid -ErrorAction Stop).MachineGuid
    if (-not [string]::IsNullOrWhiteSpace($value)) { return $value.Trim() }
  } catch {}

  # 32 位 PowerShell 访问 64 位注册表时需要显式使用 Registry64，
  # 否则会落到 WOW6432Node 而读不到 MachineGuid，误判为新设备。
  $base = $null
  $key = $null
  try {
    $base = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
    $key = $base.OpenSubKey('SOFTWARE\Microsoft\Cryptography')
    if ($key) {
      $value = [string]$key.GetValue('MachineGuid')
      if (-not [string]::IsNullOrWhiteSpace($value)) { return $value.Trim() }
    }
  } catch {
  } finally {
    if ($key) { $key.Dispose() }
    if ($base) { $base.Dispose() }
  }
  return $null
}

function Get-MachineId {
  $guid = Get-MachineGuidValue

  $computerName = $env:COMPUTERNAME
  if ([string]::IsNullOrWhiteSpace($computerName)) {
    try {
      $computerName = [System.Net.Dns]::GetHostName()
    } catch {
      $computerName = $null
    }
  }
  if ([string]::IsNullOrWhiteSpace($computerName)) {
    $computerName = 'unknown-host'
  }

  if (-not [string]::IsNullOrWhiteSpace($guid)) {
    return (($guid.Trim() + '-' + $computerName.Trim()).ToLowerInvariant())
  }

  # 注册表不可读时，使用主机名 + 用户名兜底，保证仍然能生成稳定标识。
  $userName = $env:USERNAME
  if ([string]::IsNullOrWhiteSpace($userName)) {
    $userName = 'unknown-user'
  }
  Write-Log 'machine guid unavailable; using hostname + username fallback'
  return (('fallback-' + $computerName.Trim() + '-' + $userName.Trim()).ToLowerInvariant())
}

function Read-DeviceId {
  param([string]$Path)
  if (-not (Test-Path -LiteralPath $Path)) { return $null }
  try {
    $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8 -ErrorAction Stop
  } catch {
    throw "无法读取设备标识文件：$Path"
  }
  if ([string]::IsNullOrWhiteSpace($raw)) { return $null }

  $text = $raw.Trim()
  # 兼容以后改写成 JSON 格式的标记文件。
  if ($text.StartsWith('{')) {
    try {
      $obj = $text | ConvertFrom-Json
      if ($obj -and ($obj.PSObject.Properties.Name -contains 'machineId')) {
        $value = [string]$obj.machineId
        if (-not [string]::IsNullOrWhiteSpace($value)) { return $value.Trim() }
      }
    } catch {
      Write-Log 'device marker is not valid JSON; treating it as uninitialized'
    }
    return $null
  }
  return $text
}

function Save-DeviceId {
  param([string]$Path, [string]$MachineId)
  $parent = Split-Path -Parent $Path
  if (-not (Test-Path -LiteralPath $parent)) {
    New-Item -ItemType Directory -Force -Path $parent | Out-Null
  }
  # 数据文件不带 BOM，方便 Node/launcher 直接读取。
  [System.IO.File]::WriteAllText($Path, $MachineId, (New-Object System.Text.UTF8Encoding($false)))
}

function Clear-PageNestUserData {
  param([string]$DataDir, [string]$KeepName)
  if (-not (Test-Path -LiteralPath $DataDir)) {
    New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
    return 0
  }

  $removed = 0
  $failed = @()
  $items = @(Get-ChildItem -LiteralPath $DataDir -Force)
  foreach ($item in $items) {
    if ($item.Name -eq $KeepName) { continue }
    try {
      Remove-Item -LiteralPath $item.FullName -Recurse -Force -ErrorAction Stop
      $removed++
    } catch {
      $failed += $item.Name
      Write-Log "data wipe failed: $($item.Name) :: $($_.Exception.Message)"
    }
  }

  if ($failed.Count -gt 0) {
    throw ("无法清空旧设备的用户数据：{0}。请关闭页间后重试。" -f ($failed -join '、'))
  }
  return $removed
}

function Update-InstalledMachineId {
  param([string]$Path, [string]$MachineId)
  $data = [ordered]@{}
  if (Test-Path -LiteralPath $Path) {
    try {
      $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8 -ErrorAction Stop
      if (-not [string]::IsNullOrWhiteSpace($raw)) {
        $existing = $raw | ConvertFrom-Json
        if ($existing -and ($existing -is [System.Management.Automation.PSCustomObject])) {
          foreach ($property in $existing.PSObject.Properties) {
            $data[$property.Name] = $property.Value
          }
        }
      }
    } catch {
      Write-Log "installed.json unreadable; recreating: $($_.Exception.Message)"
      $data = [ordered]@{}
    }
  }

  $data['machineId'] = $MachineId
  $runtimeDir = Split-Path -Parent $Path
  if (-not (Test-Path -LiteralPath $runtimeDir)) {
    New-Item -ItemType Directory -Force -Path $runtimeDir | Out-Null
  }
  $json = $data | ConvertTo-Json -Depth 10
  [System.IO.File]::WriteAllText($Path, $json, (New-Object System.Text.UTF8Encoding($false)))
  Write-Log 'installed.json machineId updated'
}

function Update-DeviceData {
  param([string]$MachineId)
  if (-not (Test-Path -LiteralPath $DataRoot)) {
    New-Item -ItemType Directory -Force -Path $DataRoot | Out-Null
  }

  $existing = Read-DeviceId -Path $DeviceFile
  $state = 'same'

  if ([string]::IsNullOrWhiteSpace($existing)) {
    $state = 'first-run'
    if (Test-Path -LiteralPath $DeviceFile) {
      Write-Log 'device detected: marker is empty; initializing without wiping data'
    } else {
      Write-Log 'device detected: first run on this machine; keeping existing data'
    }
    Write-Host '  首次在此设备运行：已记录设备标识，未清理现有数据。' -ForegroundColor Green
  } elseif ([string]::Equals($existing, $MachineId, [System.StringComparison]::OrdinalIgnoreCase)) {
    Write-Log 'device detected: machineId matched; keeping existing data'
    Write-Host '  设备标识一致，保留现有数据。' -ForegroundColor Green
  } else {
    $state = 'changed'
    Write-Log 'device detected: machineId changed; new device, wiping user data'
    Write-Host '  检测到新设备，正在清理上一台设备留下的用户数据…' -ForegroundColor Yellow
    $removed = Clear-PageNestUserData -DataDir $DataRoot -KeepName '.device'
    Write-Log "data wiped: removed $removed top-level entries from data"
    Write-Host '  旧设备数据已清理，稍后会自动生成示例数据。' -ForegroundColor Green
  }

  Save-DeviceId -Path $DeviceFile -MachineId $MachineId
  Write-Log 'device marker saved'
  return $state
}

try {
  Write-Host ''
  Write-Host '  页间 PageNest · 首次初始化' -ForegroundColor Yellow
  Write-Host '  正在检查运行环境，请稍候…' -ForegroundColor Gray
  Write-Log 'bootstrap started'

  # 确保项目目录可写，避免用户把程序放在 Program Files 后初始化失败。
  $probe = Join-Path $Root '.pagenest-write-test'
  try {
    Set-Content -LiteralPath $probe -Value 'ok' -Encoding ASCII
    Remove-Item -LiteralPath $probe -Force
  } catch {
    throw '当前文件夹不可写。请把整个 PageNest 文件夹移动到桌面或 D 盘后再运行。'
  }

  $machineId = Get-MachineId
  if ([string]::IsNullOrWhiteSpace($machineId)) {
    throw '无法生成稳定的设备标识。请确认当前用户可以读取系统信息。'
  }
  $deviceState = Update-DeviceData -MachineId $machineId
  Write-Log "device state: $deviceState"
  Update-InstalledMachineId -Path $InstalledFile -MachineId $machineId

  Clear-ApiKey

  $arch = Get-NodeArch
  $zipName = "node-v$NodeVersion-win-$arch.zip"
  $nodeFolder = "node-v$NodeVersion-win-$arch"
  $nodeDir = Join-Path $RuntimeRoot $nodeFolder
  $nodeExe = Join-Path $nodeDir 'node.exe'

  if (Test-NodeExe $nodeExe) {
    Write-Host '  已检测到本地 Node 运行时，跳过安装。' -ForegroundColor Green
  } else {
    Write-Host "  未检测到本地 Node，将安装 Node v$NodeVersion ($arch)…" -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $RuntimeRoot | Out-Null
    $checks = Get-Content -LiteralPath $ChecksumsFile -Raw | ConvertFrom-Json
    $entry = @($checks.files | Where-Object { $_.arch -eq $arch }) | Select-Object -First 1
    if (-not $entry) { throw "没有找到 $arch 架构的 Node 校验信息。" }

    $payload = Join-Path $PayloadRoot $zipName
    $downloadDir = Join-Path $RuntimeRoot 'downloads'
    New-Item -ItemType Directory -Force -Path $downloadDir | Out-Null
    $zip = $payload

    if (-not (Test-Path -LiteralPath $payload)) {
      $zip = Join-Path $downloadDir $zipName
      if (-not (Test-Path -LiteralPath $zip)) {
        $urls = @(
          "https://nodejs.org/dist/v$NodeVersion/$zipName",
          "https://npmmirror.com/mirrors/node/v$NodeVersion/$zipName"
        )
        $downloaded = $false
        foreach ($url in $urls) {
          try {
            Download-Node $url $zip
            $downloaded = $true
            break
          } catch {
            Write-Log "download failed: $url :: $($_.Exception.Message)"
            Write-Host "  下载源不可用，尝试备用源…" -ForegroundColor DarkYellow
          }
        }
        if (-not $downloaded) {
          throw 'Node 下载失败。请检查网络后重试，或把离线 Node zip 放到 bootstrap\payload。'
        }
      }
    }

    Write-Host '  正在校验安装包…' -ForegroundColor Gray
    $actualHash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
    $expectedHash = [string]$entry.sha256
    if ($actualHash -ne $expectedHash.ToLower()) {
      Remove-Item -LiteralPath $zip -Force -ErrorAction SilentlyContinue
      throw 'Node 安装包校验失败，文件可能损坏。请重新下载或换一个网络环境。'
    }

    $staging = Join-Path $RuntimeRoot ('.staging-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Force -Path $staging | Out-Null
    try {
      Write-Host '  正在解压 Node…' -ForegroundColor Gray
      Expand-Archive -LiteralPath $zip -DestinationPath $staging -Force
      $inner = @(Get-ChildItem -LiteralPath $staging -Directory) | Select-Object -First 1
      if (-not $inner) { throw 'Node 压缩包结构异常。' }
      if (Test-Path -LiteralPath $nodeDir) {
        Remove-Item -LiteralPath $nodeDir -Recurse -Force -ErrorAction SilentlyContinue
      }
      Move-Item -LiteralPath $inner.FullName -Destination $nodeDir -Force
    } finally {
      Remove-Item -LiteralPath $staging -Recurse -Force -ErrorAction SilentlyContinue
    }

    if (-not (Test-NodeExe $nodeExe)) {
      throw 'Node 解压完成但无法运行。请查看日志，或重新解压。'
    }
    $installed = [ordered]@{
      version = $NodeVersion
      arch = $arch
      installedAt = (Get-Date).ToString('o')
      source = $(if ($zip -eq $payload) { 'offline-payload' } else { 'download' })
      machineId = $machineId
    }
    [System.IO.File]::WriteAllText($InstalledFile, ($installed | ConvertTo-Json), (New-Object System.Text.UTF8Encoding($false)))
    Write-Host '  Node 安装完成。' -ForegroundColor Green
  }

  Create-Shortcut $nodeExe
  Create-StartupShortcut
  Write-Host '  正在打开页间…' -ForegroundColor Green
  Start-PageNest $nodeExe
  if (-not (Wait-PageNest)) {
    throw '服务没有在 120 秒内启动。请确认 4173 端口未被其他程序占用，然后重试。'
  }
  Write-Log 'bootstrap completed'
  Write-Host ''
  Write-Host '  初始化完成，浏览器即将打开。' -ForegroundColor Green
  Write-Host '  以后双击桌面上的「页间 PageNest」即可使用。' -ForegroundColor Gray
  Write-Host '  如果浏览器没有自动打开，请访问 http://127.0.0.1:4173' -ForegroundColor Gray
  Start-Sleep -Seconds 3
  exit 0
} catch {
  Show-Error $_.Exception.Message
  exit 1
}
