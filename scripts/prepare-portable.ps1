# 打包后处理：把 electron-packager 的产物整理成「解压即用」的便携包。
# 1) 只留中英文语言包，把体积压到 100 MB 以内（Gitee 单附件上限 100 MB）
# 2) 目录改名为「屏幕时间账本」，把使用说明放进去
# 3) 在 dist 目录内压缩，保证 zip 第一层就是「屏幕时间账本\ScreenLedger.exe」
param(
  [string]$Root = (Split-Path -Parent $PSScriptRoot),
  [string]$Version = ''
)
$ErrorActionPreference = 'Stop'
$sevenZip = 'C:\Program Files\7-Zip\7z.exe'
if (-not (Test-Path $sevenZip)) { throw 'need 7-Zip at C:\Program Files\7-Zip\7z.exe' }

$dist = Join-Path $Root 'dist'
$src = Join-Path $dist 'ScreenLedger-win32-x64'
$dst = Join-Path $dist '屏幕时间账本'
if (Test-Path $src) {
  if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
  Rename-Item $src '屏幕时间账本'
} elseif (-not (Test-Path $dst)) {
  throw "no packaged output under $dist"
}


# 桌面/开始菜单快捷方式指向这个独立 ico（换图标来源才能绕开资源管理器的旧图标缓存）
Copy-Item (Join-Path $Root 'assets\icon.ico') (Join-Path $dst 'icon.ico') -Force

# 语言包瘦身：Electron 界面语言由程序自己控制，系统对话框留中英文即可
$keep = @('zh-CN.pak', 'zh-TW.pak', 'en-US.pak', 'en-GB.pak')
Get-ChildItem (Join-Path $dst 'locales') -Filter *.pak | Where-Object { $keep -notcontains $_.Name } | Remove-Item -Force

# 使用说明（UTF-8 BOM，记事本才不乱码）
$note = Join-Path $Root 'packaging\使用说明.txt'
if (Test-Path $note) {
  $text = [IO.File]::ReadAllText($note, [Text.UTF8Encoding]::new($false))
  [IO.File]::WriteAllText((Join-Path $dst '使用说明.txt'), $text, [Text.UTF8Encoding]::new($true))
}

# 运行残留的调试日志不进包（体积小但会随运行膨胀，用户看着莫名其妙）
foreach ($junk in @('debug.log')) {
  $p = Join-Path $dst $junk
  if (Test-Path $p) { Remove-Item $p -Force }
}

$ver = $Version
if (-not $ver) {
  $pkg = [IO.File]::ReadAllText((Join-Path $Root 'package.json'), [Text.UTF8Encoding]::new($false))
  if ($pkg -match '"version"\s*:\s*"([^"]+)"') { $ver = $Matches[1] } else { throw 'version not found in package.json' }
}
$zip = Join-Path $dist "ScreenLedger-$ver-win-x64-portable.zip"
if (Test-Path $zip) { Remove-Item $zip -Force }
Push-Location $dist
try {
  # -mcu=on 强制用 UTF-8 存文件名并置 UTF-8 标志位，否则中文目录名会被写成 GBK 裸字节，
  # 在 macOS/Linux、7-Zip 或其他非中文 Windows 上解压就是乱码。
  & $sevenZip a -tzip -mx=9 -mm=Deflate -mcu=on $zip '屏幕时间账本' | Out-Null
} finally {
  Pop-Location
}
$mb = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Output "zip: $zip ($mb MB)"

# 收尾自检：体积上限、UTF-8 文件名、debug.log、ico 七档尺寸与四角透明、内容占比
& (Join-Path $PSScriptRoot 'verify-package.ps1') -Zip $zip

# 顺带把本机部署目录镜像成刚打好的这一份，并校验桌面快捷方式仍指向它
if (Test-Path 'M:\常用软件\屏幕时间账本') { & (Join-Path $PSScriptRoot 'deploy-local.ps1') } else { Write-Output 'local: 未检测到 M:\常用软件\屏幕时间账本，跳过本机同步' }
