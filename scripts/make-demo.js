/*
 * 生成演示数据（截图 / README 主视觉用）。
 *
 *   node scripts/make-demo.js [输出目录，默认 .demo/data]
 *
 * 只写 raw/*.jsonl 和 days/*.json 两种文件，格式与真实采集完全一致：
 *   {"t":<epoch>,"p":"<进程名>","i":<空闲秒数>,"e":"<exe 路径>"}
 * 进程名和 exe 都在本机真实存在，所以截图里能直接看到真实应用图标。
 * 数据按「今天往前 14 天」动态生成，什么时候跑截图都是最近两周。
 */
const fs = require('node:fs');
const path = require('node:path');

const OUT = path.resolve(process.argv[2] || path.join(__dirname, '..', '.demo', 'data'));
const RAW = path.join(OUT, 'raw');
const DAYS = path.join(OUT, 'days');
fs.mkdirSync(RAW, { recursive: true });
fs.mkdirSync(DAYS, { recursive: true });

const SAMPLE = 10; // 演示数据每 10 秒一条，够画出曲线，又不会把文件撑大
const IDLE_ACTIVE = 15; // 与主进程 ACTIVE_IDLE_SECONDS 保持一致
const W = 'C:\\WINDOWS';
const PF = 'C:\\Program Files';
const PFX = 'C:\\Program Files (x86)';

// 本机真实存在的程序；不在的会自动跳过（ini 里写死路径，换机器时会退回首字母）
const APPS = {
  doubao: { exe: 'C:\\Users\\YB\\AppData\\Local\\Doubao\\Application\\app\\Doubao.exe', weight: 1 },
  edge: { exe: `${PFX}\\Microsoft\\Edge\\Application\\msedge.exe`, weight: 1 },
  code: { exe: 'D:\\EggyPartyLab\\apps\\VSCode\\Code.exe', weight: 1 },
  word: { exe: `${PF}\\Microsoft Office\\Root\\Office16\\WINWORD.EXE`, weight: 1 },
  excel: { exe: `${PF}\\Microsoft Office\\Root\\Office16\\EXCEL.EXE`, weight: 1 },
  vlc: { exe: 'D:\\VLC\\vlc.exe', weight: 1 },
  explorer: { exe: `${W}\\Explorer.EXE`, weight: 1 }, // 默认被「排除自带应用」跳过
  shellhost: { exe: `${W}\\System32\\ShellHost.exe`, weight: 1 }, // 默认被「排除系统组件」跳过
  notepad: { exe: `${PF}\\WindowsApps\\Notepad.exe`, weight: 1 },
  terminal: { exe: `${W}\\System32\\WindowsTerminal.exe`, weight: 1 },
};

const PROC = {
  doubao: 'Doubao',
  edge: 'msedge',
  code: 'Code',
  word: 'WINWORD',
  excel: 'EXCEL',
  vlc: 'vlc',
  explorer: 'explorer',
  shellhost: 'ShellHost',
  notepad: 'notepad',
  terminal: 'WindowsTerminal',
};

// 一天的作息：[开始小时, 结束小时, 应用, 平均空闲秒数]
// 空闲 < 15 秒才算「活跃输入」，所以几个应用给了高低不同的空闲，曲线才有层次
const WEEKDAY = [
  [7.5, 8.5, 'edge', 35],
  [8.5, 9.5, 'doubao', 6],
  [9.5, 10.5, 'code', 9],
  [10.5, 11.5, 'word', 14],
  [11.5, 12.5, 'explorer', 40],
  [12.5, 13, 'shellhost', 90],
  [13, 15, 'doubao', 7],
  [15, 16, 'edge', 18],
  [16, 17.5, 'code', 10],
  [17.5, 18.5, 'vlc', 55],
  [18.5, 21, 'doubao', 6],
  [21, 22, 'notepad', 20],
  [22, 23, 'terminal', 25],
];

const WEEKEND = [
  [9, 10.5, 'vlc', 50],
  [10.5, 12, 'edge', 30],
  [12, 13, 'doubao', 8],
  [13, 14, 'excel', 15],
  [14, 16, 'doubao', 7],
  [16, 17, 'code', 12],
  [17, 18, 'explorer', 35],
  [18, 19.5, 'vlc', 60],
  [19.5, 22, 'doubao', 6],
];

const pad = (n) => String(n).padStart(2, '0');
const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const round1 = (v) => Math.round(v * 10) / 10;

const exists = (p) => {
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
};

function buildDay(d, offset) {
  const isWeekend = d.getDay() === 0 || d.getDay() === 6;
  const plan = isWeekend ? WEEKEND : WEEKDAY;
  const day = { date: dayKey(d), uptime: 0, apps: {} };
  const lines = [];
  const scale = 1 + ((offset % 5) - 2) * 0.06; // 每天略有涨落，周对比才有东西看

  for (const [from, to, key, idleBase] of plan) {
    const app = APPS[key];
    if (!app || !exists(app.exe)) continue;
    const proc = PROC[key];
    const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(from), Math.round((from % 1) * 60), 0);
    const end = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(to), Math.round((to % 1) * 60), 0);
    const endAt = end.getTime() - (to - from) * 3600000 * (1 - scale) * 0.5;
    let t = start.getTime() / 1000;
    let toggle = 0;
    while (t * 1000 < endAt) {
      // 空闲值在基准附近来回摆一点，避免所有应用都恰好落在阈值同一边
      toggle += 1;
      const idle = Math.max(0, round1(idleBase + (toggle % 4) * (idleBase > IDLE_ACTIVE ? 8 : 3)));
      lines.push({ t: Math.round(t), p: proc, i: idle, e: app.exe });
      t += SAMPLE;
    }
  }

  lines.sort((a, b) => a.t - b.t);

  let prev = null;
  for (const rec of lines) {
    const dt = prev ? Math.min(Math.max(rec.t - prev, 1), 60) : SAMPLE;
    prev = rec.t;
    day.uptime += dt;
    const entry = (day.apps[rec.p] ||= { fg: 0, act: 0, h: [], exe: rec.e });
    const hour = new Date(rec.t * 1000).getHours();
    const bucket = (entry.h[hour] ||= { fg: 0, act: 0 });
    entry.fg += dt;
    bucket.fg += dt;
    if (rec.i < IDLE_ACTIVE) {
      entry.act += dt;
      bucket.act += dt;
    }
  }
  return { day, lines };
}

const today = new Date();
let written = 0;
for (let i = 13; i >= 0; i -= 1) {
  const d = addDays(today, -i);
  const key = dayKey(d);
  const { day, lines } = buildDay(d, i);
  // 今天的数据不写死：留空让主进程按 raw 现算，截图时才和真实时钟对得上
  if (i !== 0) {
    fs.writeFileSync(path.join(DAYS, `${key}.json`), JSON.stringify(day), 'utf8');
    fs.writeFileSync(path.join(RAW, `${key}.jsonl`), lines.map((l) => JSON.stringify(l)).join('\n') + '\n', 'utf8');
  } else {
    fs.writeFileSync(path.join(RAW, `${key}.jsonl`), lines.map((l) => JSON.stringify(l)).join('\n') + '\n', 'utf8');
  }
  written += 1;
}

console.log(`demo written: ${written} days -> ${OUT}`);
