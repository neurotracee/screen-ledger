# 把刚打好的便携目录镜像到本机部署位置，并确保桌面快捷方式仍指向它
# 用法：pwsh -NoProfile -File scripts\deploy-local.ps1 [-Src <便携目录>] [-Dst <本机目录>] [-Lnk <快捷方式>]
param(
  [string]$Src = (Join-Path $PSScriptRoot '..\dist\屏幕时间账本'),
  [string]$Dst = 'M:\常用软件\屏幕时间账本',
  [string]$Lnk = 'M:\屏幕时间账本.lnk'
)

$ErrorActionPreference = 'Stop'
$Src = (Resolve-Path -LiteralPath $Src).Path

if (-not (Test-Path -LiteralPath $Dst)) { throw "本机部署目录不存在：$Dst" }

# 正在运行会让 exe 被占用，镜像会只复制一半，先停掉
Get-Process -Name 'ScreenLedger' -ErrorAction SilentlyContinue | ForEach-Object {
  try { $_.CloseMainWindow() | Out-Null; Start-Sleep -Milliseconds 600 } catch {}
  if (-not $_.HasExited) { try { $_.Kill() } catch {} }
}
Start-Sleep -Milliseconds 300

# M: 是 CloudDrive2 挂载，偶尔会瞬时返回 10/11（Extras/Failed），重试几次就过
$code = 8
for ($i = 1; $i -le 4; $i++) {
  robocopy $Src $Dst /MIR /R:2 /W:1 /NFL /NDL /NJH /NJS /NP | Out-Null
  $code = $LASTEXITCODE
  if ($code -lt 8) { break }
  Start-Sleep -Milliseconds 800
}
if ($code -ge 8) { throw "robocopy 失败（退出码 $code）" }

$srcExe = Join-Path $Src 'ScreenLedger.exe'
$dstExe = Join-Path $Dst 'ScreenLedger.exe'
$h1 = (Get-FileHash -LiteralPath $srcExe).Hash
$h2 = (Get-FileHash -LiteralPath $dstExe).Hash
if ($h1 -ne $h2) { throw '本机副本的 exe 与打包目录不一致' }

$srcJs = Join-Path $Src 'resources\app\renderer\app.js'
$dstJs = Join-Path $Dst 'resources\app\renderer\app.js'
if ((Test-Path -LiteralPath $srcJs) -and ((Get-FileHash -LiteralPath $srcJs).Hash -ne (Get-FileHash -LiteralPath $dstJs).Hash)) {
  throw '本机副本的前端文件与打包目录不一致'
}

# 快捷方式必须指向部署目录里的 exe，图标用同目录的 icon.ico
$sh = New-Object -ComObject WScript.Shell
$wantIcon = Join-Path $Dst 'icon.ico'
$needFix = $true
if (Test-Path -LiteralPath $Lnk) {
  $sc = $sh.CreateShortcut($Lnk)
  if ($sc.TargetPath -eq $dstExe -and $sc.WorkingDirectory -eq $Dst -and $sc.IconLocation -eq "$wantIcon,0") { $needFix = $false }
}
if ($needFix) {
  $sc = $sh.CreateShortcut($Lnk)
  $sc.TargetPath = $dstExe
  $sc.WorkingDirectory = $Dst
  $sc.IconLocation = "$wantIcon,0"
  $sc.Save()
  Write-Output "shortcut: 已重建 $Lnk -> $dstExe"
} else {
  Write-Output "shortcut: $Lnk -> $dstExe（无需改动）"
}

Write-Output "local: $Dst 已同步，exe 哈希一致 $($h1.Substring(0,12))…"