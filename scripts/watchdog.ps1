# 屏幕时间账本 · 看门狗/常驻宿主
# 由「任务计划程序」在登录时和每 5 分钟调用一次：发现主程序不在跑就静默拉起来（--hidden 直接进托盘）。
# 用途：主程序被误关、崩溃、被任务管理器结束后，最迟 5 分钟内自动恢复采集。
# 踩坑记录（勿删）：
#   1) 本文件含中文注释，必须保存为 UTF-8 with BOM，否则 Windows PowerShell 5.1 解析会出问题。
#   2) 任务计划在任务结束时回收子进程树，所以拉起 electron 后要 WaitForExit 驻留等待，脚本不能立刻退出。
#   3) 若用户环境变量 NODE_OPTIONS 带了 Electron 不认的参数（如 --use-system-ca），Electron 会以退出码 9 秒退；
#      启动前清空子进程的 NODE_OPTIONS 作防御。

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $PSScriptRoot
$log = Join-Path $PSScriptRoot 'watchdog.log'
function Write-WdLog([string]$m) {
  try { Set-Content -LiteralPath $log -Value ((Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + '  ' + $m) -Encoding UTF8 } catch {}
}

if (-not (Test-Path -LiteralPath $root)) { Write-WdLog "root missing: $root"; exit 0 }

# 同时兼容源码运行（node_modules 里的 Electron）与便携版（根目录的 ScreenLedger.exe）
$portable = Join-Path $root 'ScreenLedger.exe'
$electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
$main = Join-Path $root 'main.js'
if (Test-Path -LiteralPath $portable) {
  $exe = $portable
  $procName = 'ScreenLedger'
  $appArgs = @('--hidden')
  $mode = 'portable'
} elseif ((Test-Path -LiteralPath $electron) -and (Test-Path -LiteralPath $main)) {
  $exe = $electron
  $procName = 'electron'
  # 必须以“项目目录”作为应用路径启动（与开机自启项一致），这样 Electron 才会按 package.json
  # 里的 name=screen-ledger 把数据写进 %APPDATA%\screen-ledger；传 main.js 会退化成 %APPDATA%\Electron。
  $appArgs = @("`"$root`"", '--hidden')
  $mode = 'dev'
} else {
  Write-WdLog "app files missing under $root"
  exit 0
}

# 已有实例（命令行里带本项目路径）就不再启动，避免重复采集
$running = Get-CimInstance Win32_Process -Filter "Name = '$procName.exe'" |
  Where-Object { $_.CommandLine -and $_.CommandLine -like "*$root*" }
if ($running) { exit 0 }

# 清掉可能让 Electron 秒退的全局 NODE_OPTIONS（只影响本脚本拉起的子进程）
Remove-Item Env:NODE_OPTIONS -ErrorAction SilentlyContinue
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue

try {
  $p = Start-Process -FilePath $exe -ArgumentList $appArgs `
    -WorkingDirectory $root -WindowStyle Hidden -PassThru -ErrorAction Stop
  Write-WdLog "launched pid=$($p.Id) mode=$mode root=$root"
  $p.WaitForExit()
  Write-WdLog "app exited pid=$($p.Id) code=$($p.ExitCode)"
} catch {
  Write-WdLog ("launch failed: " + $_.Exception.Message)
}