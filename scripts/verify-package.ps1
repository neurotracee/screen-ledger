# 发布前自检：便携包有没有踩到已知的几个坑。
# 用法：pwsh -NoProfile -File scripts/verify-package.ps1 [-Zip <path>] [-Ico <path>]
# 全部通过输出 PASS；任何一项不过抛错并以非 0 退出，方便挂在发版流程里。
param(
  [string]$Zip,
  [string]$Ico
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$root = Split-Path -Parent $PSScriptRoot

if (-not $Zip) {
  $Zip = @(Get-ChildItem (Join-Path $root 'dist') -Filter 'ScreenLedger-*-portable.zip' |
    Sort-Object LastWriteTime -Descending)[0].FullName
}
if (-not $Ico) { $Ico = Join-Path $root 'assets\icon.ico' }

$fail = @()
function Check($ok, $msg) {
  if ($ok) { Write-Output "  ok   $msg" } else { Write-Output "  FAIL $msg"; $script:fail += $msg }
}

Write-Output "zip: $Zip"
$f = Get-Item $Zip
# Gitee 单附件上限 100 MiB = 104857600 字节
Check ($f.Length -le 104857600) ("体积 $($f.Length) 字节 ≤ 100 MiB")

$arch = [IO.Compression.ZipFile]::OpenRead($Zip)
try {
  $names = $arch.Entries | ForEach-Object { $_.FullName }
  $top = @($names | Where-Object { $_ -match '^[^/]+/$' })
  Check ($top.Count -eq 1 -and $top[0] -eq '屏幕时间账本/') "压缩包第一层只有「屏幕时间账本」目录（实际：$($top -join ',')）"

  # 文件名若以 GBK 裸字节写入且没置 UTF-8 标志，.NET 解码后会出替换符
  $bad = @($names | Where-Object { $_ -match "[\uFFFD]" -or $_ -match 'ï¿½' })
  Check ($bad.Count -eq 0) "压缩包内文件名无乱码（$($bad.Count) 个可疑）"

  Check (-not ($names -match 'debug\.log$')) "包里没有 debug.log"
  Check ($names -match '^屏幕时间账本/icon\.ico$') "包里带 icon.ico"

  $exe = $names | Where-Object { $_ -match '^屏幕时间账本/[^/]+\.exe$' }
  Check ([bool]$exe) "包里第一层有 exe（$exe）"
} finally { $arch.Dispose() }

# ICO 自检：七档尺寸、四角全透明、内容占比 88%~96%
$bytes = [IO.File]::ReadAllBytes($Ico)
$count = [BitConverter]::ToUInt16($bytes, 4)
Check ($count -ge 7) "ico 至少 7 档尺寸（实际 $count）"
$sizes = @()
for ($i = 0; $i -lt $count; $i++) {
  $e = 6 + 16 * $i
  $w = $bytes[$e]; if ($w -eq 0) { $w = 256 }
  $sizes += $w
}
Check ((16, 24, 32, 48, 64, 128, 256 | Where-Object { $sizes -notcontains $_ }).Count -eq 0) "尺寸齐全：$($sizes -join '/')"

$worst = 1.0
foreach ($i in 0..($count - 1)) {
  $e = 6 + 16 * $i
  $w = $bytes[$e]; if ($w -eq 0) { $w = 256 }
  $h = $bytes[$e + 1]; if ($h -eq 0) { $h = 256 }
  $offset = [BitConverter]::ToUInt32($bytes, $e + 12)
  $dib = $offset + 40
  $stride = $w * 4
  $alphaAt = { param($x, $y) $bytes[$dib + ($h - 1 - $y) * $stride + $x * 4 + 3] }
  $c1 = & $alphaAt 0 ($h - 1)
  $c2 = & $alphaAt ($w - 1) ($h - 1)
  $c3 = & $alphaAt 0 0
  $c4 = & $alphaAt ($w - 1) 0
  $corners = @($c1, $c2, $c3, $c4)
  Check ((-join $corners) -eq '0000') "  ${w}px 四角 alpha 全为 0（$($corners -join ',')）"

  if ($w -eq 256) {
    $minX = $w; $maxX = -1; $minY = $h; $maxY = -1
    for ($y = 0; $y -lt $h; $y++) {
      for ($x = 0; $x -lt $w; $x++) {
        if ($bytes[$dib + ($h - 1 - $y) * $stride + $x * 4 + 3] -ge 128) {
          if ($x -lt $minX) { $minX = $x }; if ($x -gt $maxX) { $maxX = $x }
          if ($y -lt $minY) { $minY = $y }; if ($y -gt $maxY) { $maxY = $y }
        }
      }
    }
    $ratio = ($maxX - $minX + 1) / $w
    Check ($ratio -ge 0.88 -and $ratio -le 0.96) ("  256px 内容占画布 {0:P1}（目标 92%）" -f $ratio)
  }
}

if ($fail.Count) { throw "自检未通过：$($fail.Count) 项" }
Write-Output 'PASS'