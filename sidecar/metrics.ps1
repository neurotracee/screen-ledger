param(
    [Parameter(Mandatory = $true)][string]$OutDir,
    [int]$IntervalSeconds = 30
)

# System / per-app metrics sampler (Windows PowerShell 5.1 for PerformanceCounter support).
# Writes one JSON line every interval to metrics/raw/YYYY-MM-DD.jsonl:
#   {"t":<epoch>,"dt":<sec>,"battery":true,"powerW":12.3,"mAh":0.11,
#    "cpu":18.2,"gpu":6.5,"gpuOk":true,"mem":43.1,"up":12345,"down":67890,
#    "apps":[{"p":"chrome","cpu":3.2,"gpu":1.1,"mem":8.4,"powerW":0.9,"mAh":0.008}]}
# Power / mAh are estimates: battery charge/discharge rate when available,
# otherwise a simple CPU+GPU load model; desktop without battery reports null.

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

public class SLMetrics {
    [StructLayout(LayoutKind.Sequential)]
    public struct MEMORYSTATUSEX {
        public uint dwLength;
        public uint dwMemoryLoad;
        public ulong ullTotalPhys;
        public ulong ullAvailPhys;
        public ulong ullTotalPageFile;
        public ulong ullAvailPageFile;
        public ulong ullTotalVirtual;
        public ulong ullAvailVirtual;
        public ulong ullAvailExtendedVirtual;
    }

    [StructLayout(LayoutKind.Sequential)]
    public struct SYSTEM_BATTERY_STATE {
        public byte AcOnLine;
        public byte BatteryPresent;
        public byte Charging;
        public byte Discharging;
        public byte Spare1;
        public byte Spare2;
        public byte Spare3;
        public byte Spare4;
        public uint MaxCapacity;
        public uint RemainingCapacity;
        public uint Rate;
        public uint EstimatedTime;
        public uint DefaultAlert1;
        public uint DefaultAlert2;
    }

        [DllImport("kernel32.dll", SetLastError = true)]
    static extern bool GlobalMemoryStatusEx(ref MEMORYSTATUSEX lpBuffer);

    [DllImport("powrprof.dll", SetLastError = true)]
    static extern uint CallNtPowerInformation(
        int InformationLevel,
        IntPtr lpInputBuffer,
        uint nInputBufferSize,
        out SYSTEM_BATTERY_STATE lpOutputBuffer,
        uint nOutputBufferSize
    );

    class PInfo {
        public string Name;
        public double Cpu;
        public long Ws;
    }

    class Agg {
        public string Name;
        public double Cpu;
        public double Gpu;
        public double Mem;
        public double Ws;
    }

    static Dictionary<int, double> prevCpu = new Dictionary<int, double>();
    static long prevUp = 0;
    static long prevDown = 0;
    static bool warmed = false;
    static bool gpuSupported = false;

    public static void Warmup() {
        try {
            var cat = new PerformanceCounterCategory("GPU Engine");
            gpuSupported = cat.GetInstanceNames() != null;
        } catch {
            gpuSupported = false;
        }
        var warm = SnapshotProcesses();
        prevCpu = new Dictionary<int, double>();
        foreach (var kv in warm) prevCpu[kv.Key] = kv.Value.Cpu;
        long up, down;
        ReadNetwork(out up, out down);
        prevUp = up;
        prevDown = down;
        warmed = true;
    }

    static Dictionary<int, PInfo> SnapshotProcesses() {
        var map = new Dictionary<int, PInfo>();
        Process[] procs;
        try { procs = Process.GetProcesses(); } catch { return map; }
        foreach (var p in procs) {
            try {
                var info = new PInfo();
                info.Name = p.ProcessName;
                info.Cpu = p.TotalProcessorTime.TotalSeconds;
                info.Ws = p.WorkingSet64;
                map[p.Id] = info;
            } catch {
                /* protected / exiting */
            } finally {
                try { p.Dispose(); } catch { }
            }
        }
        return map;
    }

    static readonly Regex VirtualIf = new Regex(
        "WFP|QoS Packet Scheduler|Native WiFi Filter|Virtual WiFi Filter|LightWeight Filter|Network Monitor|WAN Miniport|Kernel Debug|Wi-Fi Direct",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    static void ReadNetwork(out long up, out long down) {
        up = 0;
        down = 0;
        // GetIfTable returns several filter/miniport bindings that repeat the same
        // physical adapter counters; use .NET NetworkInterface and keep only real
        // adapters so traffic is not multiplied by the number of filter layers.
        try {
            foreach (var ni in NetworkInterface.GetAllNetworkInterfaces()) {
                if (ni.OperationalStatus != OperationalStatus.Up) continue;
                if (ni.NetworkInterfaceType == NetworkInterfaceType.Loopback ||
                    ni.NetworkInterfaceType == NetworkInterfaceType.Tunnel) continue;
                string desc = ni.Description ?? "";
                if (VirtualIf.IsMatch(desc)) continue;
                var st = ni.GetIPv4Statistics();
                if (st != null) {
                    up += Math.Max(0, st.BytesSent);
                    down += Math.Max(0, st.BytesReceived);
                }
            }
        } catch {
            /* keep zero on unsupported systems */
        }
    }

    static Dictionary<int, double> ReadGpuByPid() {
        var res = new Dictionary<int, double>();
        if (!gpuSupported) return res;
        try {
            var cat = new PerformanceCounterCategory("GPU Engine");
            foreach (var inst in cat.GetInstanceNames()) {
                var m = Regex.Match(inst, @"^pid_(\d+)_");
                if (!m.Success) continue;
                int pid;
                if (!int.TryParse(m.Groups[1].Value, out pid)) continue;
                try {
                    using (var pc = new PerformanceCounter("GPU Engine", "Utilization Percentage", inst, true)) {
                        float v = pc.NextValue();
                        if (v <= 0) continue;
                        double cur;
                        res.TryGetValue(pid, out cur);
                        res[pid] = cur + v;
                    }
                } catch { }
            }
        } catch { }
        return res;
    }

    static double TotalPhysBytes() {
        var st = new MEMORYSTATUSEX();
        st.dwLength = (uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));
        if (!GlobalMemoryStatusEx(ref st)) return 1;
        return st.ullTotalPhys > 0 ? (double)st.ullTotalPhys : 1;
    }

    static double UsedMemPercent() {
        var st = new MEMORYSTATUSEX();
        st.dwLength = (uint)Marshal.SizeOf(typeof(MEMORYSTATUSEX));
        if (!GlobalMemoryStatusEx(ref st)) return 0;
        ulong used = st.ullTotalPhys > st.ullAvailPhys ? st.ullTotalPhys - st.ullAvailPhys : 0;
        return st.ullTotalPhys > 0 ? (double)used / st.ullTotalPhys * 100.0 : 0;
    }

    static string N(double v, int digits) {
        if (double.IsNaN(v) || double.IsInfinity(v)) v = 0;
        return Math.Round(v, digits).ToString("0.####", CultureInfo.InvariantCulture);
    }

    static string Esc(string s) {
        if (s == null) return "";
        return s.Replace("\\", "\\\\").Replace("\"", "\\\"");
    }

    public static string Collect(double dt, double voltage) {
        if (!warmed) Warmup();
        if (dt <= 0.2) dt = 1.0;
        if (voltage <= 1.0) voltage = 7.7;
        int cores = Environment.ProcessorCount > 0 ? Environment.ProcessorCount : 1;

        var snap = SnapshotProcesses();
        var byName = new Dictionary<string, Agg>(StringComparer.OrdinalIgnoreCase);
        double totalPhys = TotalPhysBytes();
        double cpuTotal = 0;
        var nextCpu = new Dictionary<int, double>();

        foreach (var kv in snap) {
            int pid = kv.Key;
            var p = kv.Value;
            nextCpu[pid] = p.Cpu;
            double prev = 0;
            double cpuPct = 0;
            if (prevCpu.TryGetValue(pid, out prev)) {
                double dc = p.Cpu - prev;
                if (dc > 0) cpuPct = dc / dt / cores * 100.0;
            }
            if (cpuPct < 0) cpuPct = 0;
            if (cpuPct > 100) cpuPct = 100;
            double memPct = p.Ws > 0 ? (double)p.Ws / totalPhys * 100.0 : 0;
            Agg a;
            var key = p.Name ?? "";
            if (!byName.TryGetValue(key, out a)) {
                a = new Agg { Name = key };
                byName[key] = a;
            }
            a.Cpu += cpuPct;
            a.Mem += memPct;
            a.Ws += p.Ws;
        }
        prevCpu = nextCpu;

        var gpuByPid = ReadGpuByPid();
        double gpuTotalRaw = 0;
        foreach (var kv in gpuByPid) {
            var v = kv.Value;
            if (v <= 0) continue;
            gpuTotalRaw += v;
            PInfo p;
            if (!snap.TryGetValue(kv.Key, out p)) continue;
            var key = p.Name ?? "";
            Agg a;
            if (!byName.TryGetValue(key, out a)) {
                a = new Agg { Name = key };
                byName[key] = a;
            }
            a.Gpu += v;
        }

        foreach (var a in byName.Values) {
            if (a.Cpu > 100) a.Cpu = 100;
            if (a.Gpu > 100) a.Gpu = 100;
            if (a.Mem > 100) a.Mem = 100;
            cpuTotal += a.Cpu;
        }
        if (cpuTotal > 100) cpuTotal = 100;
        double gpuTotal = gpuSupported ? Math.Min(100.0, gpuTotalRaw) : 0;
        double memTotal = UsedMemPercent();

        long curUp, curDown;
        ReadNetwork(out curUp, out curDown);
        long up = Math.Max(0, curUp - prevUp);
        long down = Math.Max(0, curDown - prevDown);
        prevUp = curUp;
        prevDown = curDown;

        bool batteryPresent = false;
        double powerW = 0;
        bool powerOk = false;
        try {
            SYSTEM_BATTERY_STATE bs;
            uint ret = CallNtPowerInformation(5, IntPtr.Zero, 0, out bs, (uint)Marshal.SizeOf(typeof(SYSTEM_BATTERY_STATE)));
            if (ret == 0 && bs.BatteryPresent != 0) {
                batteryPresent = true;
                double rateW = Math.Abs((double)bs.Rate) / 1000.0;
                if (rateW > 0.05) {
                    powerW = rateW;
                } else {
                    powerW = 5.0 + (cpuTotal / 100.0) * 25.0 + (gpuTotal / 100.0) * 20.0;
                }
                powerOk = true;
            }
        } catch { }
        double mahTotal = powerOk ? powerW * (dt / 3600.0) / voltage * 1000.0 : 0;

        // Allocate estimated power proportionally to CPU/GPU/memory load.
        double scoreSum = 0;
        var score = new Dictionary<string, double>(StringComparer.OrdinalIgnoreCase);
        foreach (var a in byName.Values) {
            double s = a.Cpu * 0.6 + a.Gpu * 0.8 + a.Mem * 0.03;
            score[a.Name] = s;
            if (s > 0) scoreSum += s;
        }

        var top = new List<Agg>(byName.Values);
        top.Sort((x, y) => {
            double sx = x.Cpu * 0.6 + x.Gpu * 0.8 + x.Mem * 0.1;
            double sy = y.Cpu * 0.6 + y.Gpu * 0.8 + y.Mem * 0.1;
            return sy.CompareTo(sx);
        });

        var sb = new StringBuilder(2048);
        sb.Append("{\"t\":").Append(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
        sb.Append(",\"dt\":").Append(N(dt, 2));
        sb.Append(",\"battery\":").Append(batteryPresent ? "true" : "false");
        sb.Append(",\"powerW\":").Append(powerOk ? N(powerW, 3) : "null");
        sb.Append(",\"mAh\":").Append(powerOk ? N(mahTotal, 5) : "null");
        sb.Append(",\"cpu\":").Append(N(cpuTotal, 2));
        sb.Append(",\"gpu\":").Append(gpuSupported ? N(gpuTotal, 2) : "null");
        sb.Append(",\"gpuOk\":").Append(gpuSupported ? "true" : "false");
        sb.Append(",\"mem\":").Append(N(memTotal, 2));
        sb.Append(",\"up\":").Append(up);
        sb.Append(",\"down\":").Append(down);
        sb.Append(",\"appTraffic\":false");
        sb.Append(",\"apps\":[");

        int added = 0;
        foreach (var a in top) {
            if (string.IsNullOrEmpty(a.Name)) continue;
            bool useful = a.Cpu >= 0.05 || a.Gpu >= 0.05 || a.Mem >= 0.12;
            if (!useful && added >= 6) continue;
            if (added >= 15) break;
            double sc = 0;
            score.TryGetValue(a.Name, out sc);
            double appW = (powerOk && scoreSum > 0) ? powerW * sc / scoreSum : 0;
            double appMah = (powerOk && scoreSum > 0) ? appW * (dt / 3600.0) / voltage * 1000.0 : 0;
            if (added > 0) sb.Append(",");
            sb.Append("{\"p\":\"").Append(Esc(a.Name)).Append("\"");
            sb.Append(",\"cpu\":").Append(N(a.Cpu, 2));
            if (gpuSupported) sb.Append(",\"gpu\":").Append(N(a.Gpu, 2));
            else sb.Append(",\"gpu\":null");
            sb.Append(",\"mem\":").Append(N(a.Mem, 2));
            if (powerOk) {
                sb.Append(",\"powerW\":").Append(N(appW, 3));
                sb.Append(",\"mAh\":").Append(N(appMah, 5));
            } else {
                sb.Append(",\"powerW\":null,\"mAh\":null");
            }
            sb.Append("}");
            added++;
        }
        sb.Append("]}");
        return sb.ToString();
    }
}
'@

if (-not (Test-Path -LiteralPath $OutDir)) {
    New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
}

$voltage = 7.7
try {
    $batt = Get-CimInstance -Namespace root\wmi -ClassName BatteryStatus -ErrorAction Stop | Select-Object -First 1
    if ($batt -and $batt.Voltage -and [double]$batt.Voltage -gt 1000) {
        $voltage = [double]$batt.Voltage / 1000.0
    }
} catch { }

[SLMetrics]::Warmup()
$sw = [System.Diagnostics.Stopwatch]::StartNew()
while ($true) {
    Start-Sleep -Milliseconds ($IntervalSeconds * 1000)
    $dt = $sw.Elapsed.TotalSeconds
    $sw.Restart()
    try {
        $line = [SLMetrics]::Collect($dt, $voltage)
        $file = Join-Path $OutDir ((Get-Date).ToString('yyyy-MM-dd') + '.jsonl')
        [System.IO.File]::AppendAllText($file, $line + "`n", [System.Text.UTF8Encoding]::new($false))
    } catch {
        # Keep the sampler alive on transient counter/permission failures.
    }
}