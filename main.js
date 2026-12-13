const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn } = require('node:child_process');

const SAMPLE_SECONDS = 5;
const ACTIVE_IDLE_SECONDS = 15; // "碰了鼠标/键盘/触屏" 的判定：空闲小于 15 秒
const LAUNCH_HIDDEN = process.argv.includes('--hidden'); // 开机自启时静默进托盘
const SHOT_MODE = process.argv.includes('--screenshot'); // 截图自检：窗口始终不显示，后台渲染后抓图

// 署名与仓库地址：ADDITIONAL-TERMS 要求「让使用者看得见」，所以托盘菜单与面板页脚都放一份
const REPO_URL = 'https://github.com/neurotracee/screen-ledger';
const ABOUT_LINES = [
  '屏幕时间账本 · Screen Ledger',
  '指导作者：项目创作时为初中生',
  '由 豆包工作任务 × DeepSeek-V4.1-Flash 开发',
  '（DeepSeek-V4.1-Flash 为豆包平台官方支持的第三方模型，非豆包自研）',
  `开源协议：GPL-3.0  ${REPO_URL}`,
];

try {
  app.setAppUserModelId('com.neurotracee.screenledger');
} catch {
  /* 老系统忽略 */
}

// 允许用独立数据目录跑演示/自检，不影响真实记录
if (process.env.SCREENLEDGER_DATA) app.setPath('userData', process.env.SCREENLEDGER_DATA);

const DATA_DIR = path.join(app.getPath('userData'), 'data');
const RAW_DIR = path.join(DATA_DIR, 'raw');
const DAY_DIR = path.join(DATA_DIR, 'days');
const REPORT_DIR = path.join(DATA_DIR, 'reports');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

for (const dir of [DATA_DIR, RAW_DIR, DAY_DIR, REPORT_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

let config = { lastWeeklyReport: null, idleThreshold: ACTIVE_IDLE_SECONDS };
try {
  Object.assign(config, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')));
} catch {
  /* first run */
}
const saveConfig = () => fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');

/* --------------------------------------------------------------- 开机自启 */

// 开发态是 electron.exe + 项目路径，打包后是 exe 自己
function autostartArgs() {
  return app.isPackaged ? ['--hidden'] : [app.getAppPath(), '--hidden'];
}

function setAutostart(on) {
  config.autostart = !!on;
  saveConfig();
  try {
    app.setLoginItemSettings({
      openAtLogin: !!on,
      path: process.execPath,
      args: autostartArgs(),
    });
  } catch {
    /* 无权限写注册表时静默失败 */
  }
}

function syncAutostart() {
  if (typeof config.autostart !== 'boolean') config.autostart = true; // 首次运行默认开启
  let current = false;
  try {
    current = app.getLoginItemSettings({ path: process.execPath, args: autostartArgs() }).openAtLogin;
  } catch {
    current = false;
  }
  if (!!config.autostart !== current) setAutostart(config.autostart);
}

let mainWindow = null;
let tray = null;
let sidecar = null;
let quitting = false;

/* ------------------------------------------------------------------ 数据层 */

const dayCache = new Map(); // 'YYYY-MM-DD' -> day object
let todayKey = null;
let rawOffset = 0;
let rawPath = null;
let lastFlush = 0;

const pad = (n) => String(n).padStart(2, '0');
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const addDays = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
const startOfWeek = (d) => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dow = (x.getDay() + 6) % 7; // Monday = 0
  return addDays(x, -dow);
};

function emptyDay(key) {
  return { date: key, uptime: 0, apps: {} };
}

function loadDay(key) {
  if (dayCache.has(key)) return dayCache.get(key);
  let day = emptyDay(key);
  try {
    day = JSON.parse(fs.readFileSync(path.join(DAY_DIR, `${key}.json`), 'utf8'));
  } catch {
    /* no data yet */
  }
  dayCache.set(key, day);
  return day;
}

function addSample(key, hour, proc, idle, dt) {
  const day = loadDay(key);
  day.uptime += dt;
  if (proc === '__none__') return;
  const appEntry = (day.apps[proc] ||= { fg: 0, act: 0, h: [] });
  appEntry.fg += dt;
  const bucket = (appEntry.h[hour] ||= { fg: 0, act: 0 });
  bucket.fg += dt;
  if (idle < config.idleThreshold) {
    appEntry.act += dt;
    bucket.act += dt;
  }
}

function ingestRaw() {
  const now = new Date();
  const key = dateKey(now);
  const file = path.join(RAW_DIR, `${key}.jsonl`);
  if (key !== todayKey || file !== rawPath) {
    todayKey = key;
    rawPath = file;
    rawOffset = 0;
    // 新的一天 / 程序刚启动：用原始流水重建当天，避免和上次的缓存重复累加
    dayCache.set(key, emptyDay(key));
  }
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return;
  }
  if (stat.size <= rawOffset) return;

  const fd = fs.openSync(file, 'r');
  const length = stat.size - rawOffset;
  const buf = Buffer.alloc(length);
  fs.readSync(fd, buf, 0, length, rawOffset);
  fs.closeSync(fd);
  rawOffset = stat.size;

  const text = buf.toString('utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/);
  let prevTs = null;
  for (const line of lines) {
    if (!line.trim()) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    if (!prevTs) prevTs = rec.t - SAMPLE_SECONDS;
    const dt = Math.min(Math.max(rec.t - prevTs, 1), 60);
    prevTs = rec.t;
    addSample(key, new Date(rec.t * 1000).getHours(), rec.p, rec.i ?? 0, dt);
  }
}

function flushDay(key = todayKey) {
  if (!key || !dayCache.has(key)) return;
  fs.writeFileSync(path.join(DAY_DIR, `${key}.json`), JSON.stringify(dayCache.get(key)), 'utf8');
}

/* ------------------------------------------------------------------ 汇总 */

const fmt = (sec) => {
  const totalMin = Math.round(Math.max(0, sec) / 60);  // 先折成分钟再拆，避免出现 60 分
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} 分钟`;
  return `${h} 小时 ${pad(m)} 分`;
};

function pct(current, previous) {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

function sumRange(fromKey, toKey, cutoffHour = 24) {
  const apps = {};
  const hours = Array.from({ length: 24 }, (_, h) => ({ h, fg: 0, act: 0 }));
  let fg = 0;
  let act = 0;
  let uptime = 0;
  const days = [];
  for (let d = parseKey(fromKey); dateKey(d) <= toKey; d = addDays(d, 1)) {
    const key = dateKey(d);
    const day = loadDay(key);
    let dayFg = 0;
    let dayAct = 0;
    for (const [name, a] of Object.entries(day.apps)) {
      let aFg = 0;
      let aAct = 0;
      a.h.forEach((bucket, hour) => {
        if (!bucket || hour >= cutoffHour) return;
        aFg += bucket.fg;
        aAct += bucket.act;
        hours[hour].fg += bucket.fg;
        hours[hour].act += bucket.act;
      });
      if (aFg === 0 && aAct === 0) continue;
      dayFg += aFg;
      dayAct += aAct;
      const target = (apps[name] ||= { p: name, fg: 0, act: 0 });
      target.fg += aFg;
      target.act += aAct;
    }
    fg += dayFg;
    act += dayAct;
    uptime += day.uptime;
    days.push({ date: key, fg: dayFg, act: dayAct });
  }
  return { fg, act, uptime, apps, days, hours };
}

function appRows(current, previous) {
  return Object.values(current.apps)
    .sort((a, b) => b.fg - a.fg)
    .slice(0, 12)
    .map((a) => {
      const prev = previous?.apps[a.p]?.fg ?? 0;
      const prevAct = previous?.apps[a.p]?.act ?? 0;
      return {
        p: a.p,
        fg: a.fg,
        act: a.act,
        share: current.fg ? (a.fg / current.fg) * 100 : 0,
        actShare: current.act ? (a.act / current.act) * 100 : 0,
        deltaSec: previous ? a.fg - prev : null,
        deltaPct: previous ? pct(a.fg, prev) : null,
        actDeltaPct: previous ? pct(a.act, prevAct) : null,
      };
    });
}

function dayReport(key) {
  const now = new Date();
  const isToday = key === dateKey(now);
  const cutoff = isToday ? now.getHours() + 1 : 24;
  const today = sumRange(key, key, cutoff);
  const prevKey = dateKey(addDays(parseKey(key), -1));
  const prev = sumRange(prevKey, prevKey, cutoff);
  const hours = today.hours;
  return {
    date: key,
    isToday,
    fg: today.fg,
    act: today.act,
    uptime: today.uptime,
    deltaFgPct: pct(today.fg, prev.fg),
    deltaActPct: pct(today.act, prev.act),
    deltaFgSec: prev.fg ? today.fg - prev.fg : null,
    hours,
    apps: appRows(today, prev),
    compareLabel: isToday ? '较昨日同期' : `较 ${prevKey}`,
  };
}

function weekReport(offset = 0) {
  const base = startOfWeek(new Date());
  const monday = addDays(base, offset * 7);
  const sunday = addDays(monday, 6);
  const now = new Date();
  const isCurrent = offset === 0;
  const prevMonday = addDays(monday, -7);
  const cutoff = isCurrent ? now.getHours() + 1 : 24;

  const cur = sumRange(dateKey(monday), dateKey(sunday), cutoff);
  const prev = sumRange(dateKey(prevMonday), dateKey(addDays(prevMonday, 6)), cutoff);

  return {
    offset,
    isCurrent,
    from: dateKey(monday),
    to: dateKey(sunday),
    fg: cur.fg,
    act: cur.act,
    uptime: cur.uptime,
    days: cur.days,
    deltaFgPct: pct(cur.fg, prev.fg),
    deltaActPct: pct(cur.act, prev.act),
    deltaFgSec: prev.fg ? cur.fg - prev.fg : null,
    apps: appRows(cur, prev),
    compareLabel: '较上周同期',
  };
}

function historyWeeks(count = 8) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const current = weekReport(-i);
    const previous = weekReport(-i - 1);
    out.push({
      from: current.from,
      to: current.to,
      fg: current.fg,
      act: current.act,
      deltaFgPct: pct(current.fg, previous.fg),
      days: current.days.length,
    });
  }
  return out;
}

function appDetail(proc, days = 14) {
  const series = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = dateKey(addDays(new Date(), -i));
    const day = loadDay(key);
    const fg = day.apps[proc]?.fg ?? 0;
    const act = day.apps[proc]?.act ?? 0;
    const prevKey = dateKey(addDays(parseKey(key), -1));
    const prev = loadDay(prevKey).apps[proc]?.fg ?? 0;
    series.push({ date: key, fg, act, deltaPct: prev ? pct(fg, prev) : null });
  }
  const total = series.reduce((s, x) => s + x.fg, 0);
  return { proc, total, series };
}

/* ------------------------------------------------------------------ 每周提醒 */

const isoWeek = (d) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${pad(Math.ceil(((t - yearStart) / 86400000 + 1) / 7))}`;
};

function checkWeeklyReport(force = false) {
  const now = new Date();
  if (!force && now.getDay() !== 1) return; // 只在周一触发
  const lastMonday = addDays(startOfWeek(now), -7);
  const weekId = isoWeek(lastMonday);
  if (config.lastWeeklyReport === weekId) return;

  const report = weekReport(-1);
  if (report.fg <= 0) return;

  fs.writeFileSync(path.join(REPORT_DIR, `${weekId}.json`), JSON.stringify(report), 'utf8');
  config.lastWeeklyReport = weekId;
  saveConfig();

  const trend =
    report.deltaFgPct === null
      ? ''
      : `，较前一周${report.deltaFgPct >= 0 ? '上升' : '下降'} ${Math.abs(report.deltaFgPct).toFixed(1)}%`;
  const title = '上周屏幕时间报告已生成';
  const body = `${report.from} 至 ${report.to}：前台共 ${fmt(report.fg)}${trend}`;

  try {
    if (Notification.isSupported()) new Notification({ title, body }).show();
  } catch {
    /* 某些 Windows 环境没有注册 AppUserModelID，弹窗会失败，这里静默降级 */
  }
  if (mainWindow) {
    mainWindow.webContents.send('weekly-report', report);
    mainWindow.show();
  }
}

/* ------------------------------------------------------------------ 采集进程 */

function startSidecar() {
  const script = path.join(__dirname, 'sidecar', 'tracker.ps1');
  const candidates = ['pwsh', 'powershell.exe'];
  const shellExe = candidates.find((exe) => {
    try {
      require('node:child_process').execSync(`where ${exe}`, { stdio: 'ignore' });
      return true;
    } catch {
      return false;
    }
  });
  if (!shellExe) return;
  sidecar = spawn(
    shellExe,
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', script, '-OutDir', RAW_DIR],
    { windowsHide: true, stdio: 'ignore', detached: false },
  );
  sidecar.on('exit', () => {
    if (!quitting) setTimeout(startSidecar, 5000);
  });
}

/* ------------------------------------------------------------------ 窗口 */

function createWindow() {
  mainWindow = new BrowserWindow({
    width: SHOT_MODE ? 1400 : 1180,
    height: SHOT_MODE ? 1180 : 820,
    minWidth: 900,
    minHeight: 640,
    show: false,
    paintWhenInitiallyHidden: true,
    backgroundColor: '#0f1117',
    autoHideMenuBar: true,
    title: '屏幕时间账本',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.once('ready-to-show', () => {
    if (!LAUNCH_HIDDEN && !SHOT_MODE) mainWindow.show();
  });
  // 保活：渲染进程崩溃就自己拉起来，不让它变白窗或静默退出
  mainWindow.webContents.on('render-process-gone', () => {
    setTimeout(() => {
      try {
        mainWindow.reload();
      } catch {
        /* window already gone */
      }
    }, 1500);
  });
  mainWindow.on('unresponsive', () => {
    try {
      mainWindow.webContents.reload();
    } catch {
      /* ignore */
    }
  });
  mainWindow.on('close', (e) => {
    if (!quitting) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
}

function createTray() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  let image = nativeImage.createFromPath(iconPath);
  if (image.isEmpty()) image = nativeImage.createEmpty();
  tray = new Tray(image.resize({ width: 16, height: 16 }));
  tray.setToolTip('屏幕时间账本');
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: '打开面板', click: () => mainWindow?.show() },
      {
        label: '开机自动启动',
        type: 'checkbox',
        checked: config.autostart !== false,
        click: (item) => setAutostart(item.checked),
      },
      { label: '数据目录', click: () => shell.openPath(DATA_DIR) },
      {
        label: '关于 · 开源仓库',
        click: () => {
          try {
            new Notification({ title: '屏幕时间账本', body: ABOUT_LINES.join('\n') }).show();
          } catch {
            /* 无 AppUserModelID 的环境忽略气泡 */
          }
          shell.openExternal(REPO_URL);
        },
      },
      { type: 'separator' },
      {
        label: '退出',
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]),
  );
  tray.on('click', () => (mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show()));
}

/* ------------------------------------------------------------------ 应用图标 */

// 用进程名反查 exe 路径，再让 Electron 取系统图标；结果按进程名缓存，一个进程只查一次
const iconCache = new Map();
const { execFileSync } = require('node:child_process');

const exeCache = new Map();

// 批量解析进程名 → exe 路径。逐个查要走十几次 PowerShell，图标会晚到好几秒，界面先画一半再跳变
function exePathsOf(procs) {
  const todo = [...new Set(procs)].filter(
    (p) => !exeCache.has(p) && p !== 'electron' && p !== 'screen-ledger',
  );
  if (todo.length) {
    try {
      const list = todo.map((p) => `'${String(p).replace(/'/g, "''")}'`).join(',');
      const script = [
        `$names=@(${list})`,
        "$appRoots=@('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths')",
        '$all=Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.Path }',
        'foreach($n in $names){',
        '  $p=($all | Where-Object { $_.ProcessName -ieq $n } | Select-Object -First 1).Path',
        '  if(-not $p){',
        '    foreach($root in $appRoots){',
        '      $k=Get-ChildItem $root -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -ieq ($n+".exe") } | Select-Object -First 1',
        "      if($k){ $v=(Get-ItemProperty $k.PSPath -ErrorAction SilentlyContinue).'(default)'; if($v){ $p=$v; break } }",
        '    }',
        '  }',
        '  if(-not $p){ $p=($all | Where-Object { $_.ProcessName -like ($n+"*") } | Select-Object -First 1).Path }',
        '  "$n|$p"',
        '}',
      ].join('\n');
      const out = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
        encoding: 'utf8',
        timeout: 20000,
        windowsHide: true,
      });
      for (const line of out.split(/\r?\n/)) {
        const i = line.indexOf('|');
        if (i > 0) exeCache.set(line.slice(0, i), line.slice(i + 1).trim() || null);
      }
    } catch {
      /* 查不到就走首字母兜底 */
    }
    for (const p of todo) if (!exeCache.has(p)) exeCache.set(p, null);
  }
  const out = {};
  for (const p of procs) {
    out[p] = p === 'electron' || p === 'screen-ledger' ? process.execPath : exeCache.get(p) || null;
  }
  return out;
}

function exePathOf(proc) {
  return exePathsOf([proc])[proc];
}

async function iconFor(proc) {
  if (iconCache.has(proc)) return iconCache.get(proc);
  let url = null;
  const exe = exePathOf(proc);
  if (exe) {
    try {
      const img = await app.getFileIcon(exe, { size: 'normal' });
      if (!img.isEmpty()) url = img.toDataURL();
    } catch {
      /* 取不到图标就退回首字母 */
    }
  }
  iconCache.set(proc, url);
  return url;
}

/* ------------------------------------------------------------------ IPC */

ipcMain.handle('day', (_e, key) => dayReport(key || dateKey(new Date())));
ipcMain.handle('week', (_e, offset) => weekReport(offset || 0));
ipcMain.handle('history', (_e, count) => historyWeeks(count || 8));
ipcMain.handle('app-detail', (_e, proc, days) => appDetail(proc, days || 14));
ipcMain.handle('settings', () => ({
  idleThreshold: config.idleThreshold,
  dataDir: DATA_DIR,
  sampleSeconds: SAMPLE_SECONDS,
  autostart: config.autostart !== false,
}));
ipcMain.handle('recent', (_e, days) => {
  const n = Math.max(1, Math.min(31, days || 7));
  const out = [];
  const now = new Date();
  for (let i = n - 1; i >= 0; i -= 1) {
    const key = dateKey(addDays(now, -i));
    const cutoff = i === 0 ? now.getHours() + 1 : 24;
    const s = sumRange(key, key, cutoff);
    out.push({ date: key, fg: s.fg, act: s.act });
  }
  return out;
});

ipcMain.handle('app-icons', async (_e, procs) => {
  const names = procs || [];
  exePathsOf(names); // 一次性批量解析，避免每个进程单开一次 PowerShell
  const out = {};
  for (const p of names) out[p] = await iconFor(p);
  return out;
});

ipcMain.handle('open-data', () => shell.openPath(DATA_DIR));ipcMain.handle('open-repo', () => shell.openExternal(REPO_URL));
ipcMain.handle('about', () => ({
  name: '屏幕时间账本',
  repo: REPO_URL,
  lines: ABOUT_LINES,
}));
ipcMain.handle('refresh', () => {
  ingestRaw();
  return dayReport(dateKey(new Date()));
});

/* ------------------------------------------------------------------ 生命周期 */

if (!SHOT_MODE) {
  app.requestSingleInstanceLock();
  app.on('second-instance', () => mainWindow?.show());
}

app.whenReady().then(() => {
  ingestRaw();
  syncAutostart();
  createWindow();
  createTray();
  startSidecar();

  // 便于自动化截图检查（--screenshot 输出 shot.png 后退出）
  if (process.argv.includes('--screenshot')) {
    const viewArg = process.argv.find((a) => a.startsWith('--shot-view='));
    const view = viewArg ? viewArg.split('=')[1] : 'day';
    const dateArg = process.argv.find((a) => a.startsWith('--shot-date='));
    const shotDate = dateArg ? dateArg.split('=')[1] : null;
    setTimeout(async () => {
      try {
        if (shotDate && view === 'day') {
          const rep = dayReport(shotDate);
          await mainWindow.webContents.executeJavaScript(
            `switchView('day', 0); renderDay(${JSON.stringify(rep)});`,
          );
          await new Promise((r) => setTimeout(r, 3000));
        } else if (view !== 'day') {
          await mainWindow.webContents.executeJavaScript(
            `switchView('${view}', 0); refresh();`,
          );
          await new Promise((r) => setTimeout(r, 3000));
        }
        const image = await mainWindow.webContents.capturePage();
        fs.writeFileSync(path.join(__dirname, `shot-${view}.png`), image.toPNG());
      } catch (err) {
        fs.writeFileSync(path.join(__dirname, 'shot-error.txt'), String(err), 'utf8');
      }
      quitting = true;
      app.quit();
    }, 3000);
  }
  setInterval(() => {
    ingestRaw();
    if (Date.now() - lastFlush > 30000) {
      flushDay();
      lastFlush = Date.now();
    }
  }, SAMPLE_SECONDS * 1000);
  setInterval(checkWeeklyReport, 30 * 60 * 1000);
  setTimeout(() => checkWeeklyReport(process.argv.includes('--weekly-now')), 2500);
});

app.on('window-all-closed', () => {
  /* keep running in tray */
});

app.on('before-quit', () => {
  quitting = true;
  flushDay();
  sidecar?.kill();
});



