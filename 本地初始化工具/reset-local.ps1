param(
  [switch]$DryRun,
  [switch]$Force
)

$ErrorActionPreference = 'Stop'
$ToolRoot = $PSScriptRoot
$Root = Split-Path -Parent $ToolRoot
$DataDir = Join-Path $Root 'data'
$RuntimeDir = Join-Path $Root 'runtime'

function Write-Section([string]$Text) {
  Write-Host ''
  Write-Host "  $Text" -ForegroundColor Cyan
  Write-Host '  ----------------------------------------' -ForegroundColor DarkGray
}

function Assert-InRoot([string]$Path) {
  $full = [IO.Path]::GetFullPath($Path)
  $rootFull = [IO.Path]::GetFullPath($Root).TrimEnd('\') + '\'
  if (-not $full.StartsWith($rootFull, [StringComparison]::OrdinalIgnoreCase)) {
    throw "拒绝操作母文件夹以外的路径：$full"
  }
  return $full
}

function Remove-InRoot([string]$Path, [string]$Label) {
  $full = Assert-InRoot $Path
  if (-not (Test-Path -LiteralPath $full)) { return $false }
  if ($DryRun) {
    Write-Host "  [预览] 将删除：$Label" -ForegroundColor DarkYellow
    return $true
  }
  Remove-Item -LiteralPath $full -Recurse -Force -ErrorAction Stop
  Write-Host "  已删除：$Label" -ForegroundColor Green
  return $true
}

try {
  Write-Host ''
  Write-Host '  N Pages 本地初始化 / 重置' -ForegroundColor Yellow
  Write-Host '  仅清理母文件夹内的用户数据，不修改系统、桌面或启动项。' -ForegroundColor Gray

  # 安全校验：避免错误地在其他目录运行。
  foreach ($marker in @('package.json', 'server\index.js', 'dist')) {
    $markerPath = Join-Path $Root $marker
    if (-not (Test-Path -LiteralPath $markerPath)) {
      throw "这里不像 N Pages 的母文件夹（缺少 $marker）：$Root"
    }
  }
  if (-not (Test-Path -LiteralPath $DataDir)) {
    New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
  }

  Write-Section '将要清理的范围'
  Write-Host '  · data/ 全部用户数据：书籍、笔记、问答、导图、概念树、设置、API Key' -ForegroundColor Gray
  Write-Host '  · runtime/ 下的启动与服务日志' -ForegroundColor Gray
  Write-Host '  · 母文件夹内的两个 N Pages 打开快捷方式' -ForegroundColor Gray
  Write-Host ''
  Write-Host '  不会删除：server、dist、src、runtime\node-*、node_modules、bootstrap' -ForegroundColor Green
  Write-Host '  不会修改：桌面、Windows 启动文件夹、注册表、其他软件' -ForegroundColor Green

  $desktop = [Environment]::GetFolderPath('Desktop')
  $startup = [Environment]::GetFolderPath('Startup')
  $externalCandidates = @()
  if ($desktop) {
    $externalCandidates += (Join-Path $desktop 'N Pages.lnk')
    $externalCandidates += (Join-Path $desktop 'N Pages（窗口）.lnk')
    $externalCandidates += (Join-Path $desktop '打开N Pages.lnk')
  }
  if ($startup) {
    $externalCandidates += (Join-Path $startup 'N Pages 后台服务.lnk')
  }
  $existingExternal = @($externalCandidates | Where-Object { Test-Path -LiteralPath $_ })
  if ($existingExternal.Count -gt 0) {
    Write-Host ''
    Write-Host '  注意：母文件夹外还有旧快捷方式，本工具按“只修母文件夹”原则不会删除：' -ForegroundColor DarkYellow
    foreach ($item in $existingExternal) {
      Write-Host "    $item" -ForegroundColor DarkYellow
    }
    Write-Host '    如不再使用，请手动删除这些快捷方式。' -ForegroundColor DarkYellow
  }

  if (-not $DryRun -and -not $Force) {
    Write-Host ''
    $answer = Read-Host '  确认清理请输入 RESET（其他输入取消）'
    if ($answer -cne 'RESET') {
      Write-Host '  已取消。' -ForegroundColor Gray
      exit 0
    }
  }

  # 只停止明确属于当前母文件夹的 N Pages Node 进程，避免锁住 data。
  Write-Section '停止当前母文件夹的 N Pages 服务'
  $rootPattern = [regex]::Escape($Root)
  $procs = @()
  try {
    $procs = @(Get-CimInstance Win32_Process -Filter "Name='node.exe'" -ErrorAction Stop |
      Where-Object {
        $_.CommandLine -and
        ($_.CommandLine -match $rootPattern) -and
        ($_.CommandLine -match 'server[\\/]index\.js|launcher\.js')
      })
  } catch {
    Write-Host "  无法枚举进程（可忽略，稍后删除失败再重试）：$($_.Exception.Message)" -ForegroundColor DarkYellow
  }
  if ($procs.Count -eq 0) {
    Write-Host '  没有发现属于本文件夹的 Node 进程。' -ForegroundColor Gray
  } else {
    foreach ($proc in $procs) {
      if ($DryRun) {
        Write-Host "  [预览] 将结束进程：$($proc.ProcessId)" -ForegroundColor DarkYellow
      } else {
        Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
        Write-Host "  已结束进程：$($proc.ProcessId)" -ForegroundColor Green
      }
    }
    if (-not $DryRun) { Start-Sleep -Milliseconds 500 }
  }

  Write-Section '清理 data/'
  if (Test-Path -LiteralPath $DataDir) {
    $fullData = Assert-InRoot $DataDir
    if ($DryRun) {
      Write-Host '  [预览] 将删除并重建 data/' -ForegroundColor DarkYellow
    } else {
      Remove-Item -LiteralPath $fullData -Recurse -Force -ErrorAction Stop
      New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
      Write-Host '  data/ 已清空并重建。' -ForegroundColor Green
    }
  } else {
    Write-Host '  data/ 不存在，无需清理。' -ForegroundColor Gray
  }

  Write-Section '清理运行日志'
  foreach ($logName in @('launcher.log', 'server-out.log', 'server-err.log', 'bootstrap.log')) {
    $logPath = Join-Path $RuntimeDir $logName
    if (Test-Path -LiteralPath $logPath) {
      Remove-InRoot $logPath "runtime\$logName" | Out-Null
    }
  }

  Write-Section '清理母文件夹内的 N Pages 快捷方式'
  $shortcutNames = @(
    '打开N Pages.lnk',
    'N Pages（窗口）.lnk',
    '打开N Pages（窗口）.lnk',
    'N Pages.lnk',
    '打开页间.lnk',
    '打开页间（窗口）.lnk'
  )
  $removedShortcuts = 0
  foreach ($name in $shortcutNames) {
    $shortcutPath = Join-Path $Root $name
    if (Test-Path -LiteralPath $shortcutPath) {
      if (Remove-InRoot $shortcutPath "母文件夹\$name") { $removedShortcuts++ }
    }
  }
  if ($removedShortcuts -eq 0) {
    Write-Host '  母文件夹内没有发现这些快捷方式。' -ForegroundColor Gray
  }

  Write-Section '完成'
  if ($DryRun) {
    Write-Host '  这是预览模式，没有实际删除任何内容。' -ForegroundColor Yellow
    Write-Host '  去掉 -DryRun 或双击“本地初始化.cmd”执行。' -ForegroundColor Gray
  } else {
    Write-Host '  母文件夹内的用户数据已清空。' -ForegroundColor Green
    Write-Host '  母文件夹外的快捷方式没有被修改。' -ForegroundColor Green
    Write-Host '  浏览器中的主题、语言、字号等偏好仍保存在浏览器本地；' -ForegroundColor Gray
    Write-Host '  如需彻底恢复默认界面，请在浏览器站点设置中清除 127.0.0.1 的网站数据。' -ForegroundColor Gray
    Write-Host ''
    Write-Host '  可使用母文件夹中的 start.cmd 重新启动 N Pages。' -ForegroundColor Gray
  }
  exit 0
} catch {
  Write-Host ''
  Write-Host "  初始化失败：$($_.Exception.Message)" -ForegroundColor Red
  Write-Host '  请先关闭 N Pages 窗口和占用 data 的程序后重试。' -ForegroundColor Yellow
  exit 1
}
