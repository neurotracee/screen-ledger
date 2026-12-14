param(
    [Parameter(Mandatory = $true)][string]$OutDir,
    [int]$IntervalSeconds = 5
)

# Foreground-window sampler. Every interval it appends one JSON line:
#   {"t":<epoch>,"p":"<process name>","i":<idle seconds>,"x":<0|1 excluded>}
# Lines with p = "__none__" mean "nothing counted" (desktop / lock screen / our own window).

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

public class WLedger {
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll")] public static extern bool GetLastInputInfo(ref LASTINPUTINFO plii);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr hWnd, StringBuilder name, int max);
    [DllImport("kernel32.dll")] public static extern ulong GetTickCount64();

    [StructLayout(LayoutKind.Sequential)]
    public struct LASTINPUTINFO { public uint cbSize; public uint dwTime; }

    public static string ClassName(IntPtr h) {
        var sb = new StringBuilder(256);
        GetClassName(h, sb, 256);
        return sb.ToString();
    }

    public static uint IdleSeconds() {
        LASTINPUTINFO lii = new LASTINPUTINFO();
        lii.cbSize = (uint)Marshal.SizeOf(lii);
        GetLastInputInfo(ref lii);
        ulong now = GetTickCount64() & 0xFFFFFFFFUL;
        ulong last = lii.dwTime;
        ulong delta = (now >= last) ? (now - last) : (now + 0x100000000UL - last);
        return (uint)(delta / 1000);
    }
}
'@

if (-not (Test-Path -LiteralPath $OutDir)) {
    New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
}

$skipProcess = @('electron', 'screen-ledger', 'LockApp', 'LogonUI', 'ShellExperienceHost')
$skipClass = @('Progman', 'WorkerW', 'Windows.UI.Core.CoreWindow')

while ($true) {
    $name = '__none__'
    $exe = ''
    $h = [WLedger]::GetForegroundWindow()
    if ($h -ne [IntPtr]::Zero) {
        $cls = [WLedger]::ClassName($h)
        $procId = 0
        [void][WLedger]::GetWindowThreadProcessId($h, [ref]$procId)
        if ($procId -gt 0 -and $skipClass -notcontains $cls) {
            try {
                $p = Get-Process -Id $procId -ErrorAction Stop
                if ($skipProcess -notcontains $p.ProcessName) {
                    $name = $p.ProcessName
                    # 顺手把 exe 路径带上：界面要拿它取真实应用图标，省得事后再反查一遍
                    try { if ($p.Path) { $exe = $p.Path } } catch { }
                }
            } catch { }
        }
    }

    $idle = [WLedger]::IdleSeconds()
    $epoch = [DateTimeOffset]::Now.ToUnixTimeSeconds()
    $exePart = ''
    if ($exe) { $exePart = ',"e":"' + $exe.Replace('\', '\\').Replace('"', '\"') + '"' }
    $line = '{"t":' + $epoch + ',"p":"' + $name + '","i":' + $idle + $exePart + '}'

    $file = Join-Path $OutDir ((Get-Date).ToString('yyyy-MM-dd') + '.jsonl')
    Add-Content -LiteralPath $file -Value $line -Encoding utf8 -ErrorAction SilentlyContinue

    Start-Sleep -Milliseconds ($IntervalSeconds * 1000)
}
