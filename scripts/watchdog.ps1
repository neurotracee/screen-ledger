# 屏幕时间账本 · 看门狗
# 由「任务计划程序」每 5 分钟调用一次：发现主程序不在跑就静默拉起来（--hidden 直接进托盘）。
# 用途：主程序被误关、崩溃、被任务管理器结束后，最迟 5 分钟内自动恢复采集。

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path -LiteralPath $root)) { exit 0 }

$electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
$main = Join-Path $root 'main.js'
if (-not (Test-Path -LiteralPath $electron) -or -not (Test-Path -LiteralPath $main)) { exit 0 }

# 已有实例（命令行里带本项目路径）就不再启动，避免重复采集
$running = Get-CimInstance Win32_Process -Filter "Name = 'electron.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*$root*" }
if ($running) { exit 0 }

Start-Process -FilePath $electron -ArgumentList @("`"$main`"", '--hidden') `
  -WorkingDirectory $root -WindowStyle Hidden
