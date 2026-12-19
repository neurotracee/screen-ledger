const { app, BrowserWindow, Tray, Menu, Notification, ipcMain, shell, nativeImage } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { spawn, execFileSync } = require('node:child_process');
const { t, normalize: normalizeLang, fromLocale } = require('./renderer/i18n');
const updater = require('./update');
const selfUpdate = require('./self-update');

const SAMPLE_SECONDS = 5;
const ACTIVE_IDLE_SECONDS = 15; // "碰了鼠标/键盘/触屏" 的判定：空闲小于 15 秒
const LAUNCH_HIDDEN = process.argv.includes('--hidden'); // 开机自启时静默进托盘
const SHOT_MODE = process.argv.includes('--screenshot'); // 截图自检：窗口始终不显示，后台渲染后抓图
const LANG_ARG = (process.argv.find((a) => a.startsWith('--lang=')) || '').split('=')[1] || '';

const APP_VERSION = app.getVersion();
updater.setVersionForUA(APP_VERSION);

// 署名与仓库地址：ADDITIONAL-TERMS 要求「让使用者看得见」，所以托盘菜单与面板页脚都放一份
const REPO_URL = 'https://github.com/neurotracee/screen-ledger';
// 国内镜像；两个仓库同代码同版本，GitHub 打不开时用户可以走这里
const GITEE_URL = 'https://gitee.com/bio234/screen-ledger';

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

let config = {
  lastWeeklyReport: null,
  idleThreshold: ACTIVE_IDLE_SECONDS,
  lang: 'auto',        // auto = 跟随系统；也可以固定 'zh' / 'en'
  autoCheck: true,     // 启动时静默查一次更新（关掉就纯手动）
  updateSource: 'auto', // auto / github / gitee（未镜像到 Gitee 时只有 GitHub）
  updDismissed: '',    // 「这个版本先不提醒」记下的版本号
  excludeSystem: true, // 统计时跳过系统壳进程（ShellHost / TextInputHost / DWM …）
  excludeBuiltin: true, // 统计时跳过 Windows 自带应用（资源管理器 / 终端 / 记事本 …）
  excluded: [],        // 用户手动排除的进程名（小写）
};
try {
  Object.assign(config, JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')));
} catch {
  /* first run */
}
const saveConfig = () => fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');

/* ------------------------------------------------------------ 统计范围 */

// 「系统组件」：桌面壳、输入法框架、搜索、开始菜单、账户锁屏这类过程，
// 它们确实占着前台，但不是用户「在用」的软件，默认不计入统计。
const SYSTEM_PROCS = new Set([
  'shellhost',
  'shellexperiencehost',
  'textinputhost',
  'applicationframehost',
  'searchapp',
  'searchhost',
  'searchui',
  'startmenuexperiencehost',
  'lockapp',
  'logonui',
  'dwm',
  'svchost',
  'runtimebroker',
  'ctfmon',
  'sihost',
  'conhost',
  'backgroundtaskhost',
  'widgetservice',
  'widgetboard',
  'smartscreen',
  'securityhealthsystray',
  'musnotificationux',
  'systemsettings',
  'windows.immersivecontrolpanel',
  'shellexperience',
]);

// 「Windows 自带应用」：随系统预装、随手会开一下的软件，用户可能想单独忽略掉。
const BUILTIN_PROCS = new Set([
  'explorer',
  'windowsterminal',
  'wt',
  'notepad',
  'mspaint',
  'calculator',
  'calc',
  'photos',
  'store',
  'snippingtool',
  'olk',
  'phoneexperiencehost',
]);

const lower = (s) => String(s || '').toLowerCase();

function isExcluded(proc) {
  const p = lower(proc);
  if (!p || p === '__none__') return false;
  if ((config.excluded || []).some((x) => lower(x) === p)) return true;
  if (config.excludeSystem !== false && SYSTEM_PROCS.has(p)) return true;
  if (config.excludeBuiltin !== false && BUILTIN_PROCS.has(p)) return true;
  return false;
}

// 设置面板要展示「哪些会被跳过」，交给界面按当前语言拼名字
function scopeInfo() {
  return {
    excludeSystem: config.excludeSystem !== false,
    excludeBuiltin: config.excludeBuiltin !== false,
    system: [...SYSTEM_PROCS],
    builtin: [...BUILTIN_PROCS],
    excluded: [...(config.excluded || [])],
  };
}


/* ------------------------------------------------------------------ 语言 */

// 解析后的界面语言：截图自检可用 --lang=en 强制英文
function uiLang() {
  if (LANG_ARG) return normalizeLang(LANG_ARG);
  if (config.lang && config.lang !== 'auto') return normalizeLang(config.lang);
  try {
    return fromLocale(app.getLocale());
  } catch {
    return 'zh';
  }
}
const L = (key, vars) => t(uiLang(), key, vars);

function aboutLines() {
  return [
    L('about.title'),
    L('about.author'),
    L('about.agent'),
    L('about.agentNote'),
    L('about.license', { repo: REPO_URL }),
  ];
}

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

/* --------------------------------------------------------------- 通知身份 */

// Windows 10/11 的 Toast 头里显示什么名字、什么图标，取决于「开始菜单里有没有一条
// AppUserModelID 对得上的快捷方式」。没有就只能把 com.neurotracee.screenledger 这串包名当标题。
// 所以启动时（以及切换语言后）补一条，文件名叫界面语言对应的应用名。
const TOAST_AUMID = 'com.neurotracee.screenledger';
const TOAST_MARKER = path.join(DATA_DIR, 'toast.json');

function ensureToastIdentity() {
  try {
    const name = L('app.name');
    const target = process.execPath;
    const args = app.isPackaged ? '' : `"${app.getAppPath()}"`;
    const icon = path.join(__dirname, 'assets', 'icon.ico');
    const programs = path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs');
    const lnk = path.join(programs, `${name}.lnk`);

    let marker = {};
    try {
      marker = JSON.parse(fs.readFileSync(TOAST_MARKER, 'utf8'));
    } catch {
      /* 第一次运行 */
    }
    const same = marker.name === name && marker.target === target && marker.args === args;
    if (same && fs.existsSync(lnk)) return;

    // 换过语言就把旧名字的快捷方式删掉，别让通知栏里留两个同名应用
    if (marker.name && marker.name !== name) {
      try {
        fs.unlinkSync(path.join(programs, `${marker.name}.lnk`));
      } catch {
        /* 删不掉就算了 */
      }
    }

    execFileSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        path.join(__dirname, 'scripts', 'make-shortcut.ps1'),
        '-TargetPath',
        target,
        '-Arguments',
        args,
        '-IconPath',
        icon,
        '-ShortcutPath',
        lnk,
        '-AppId',
        TOAST_AUMID,
        '-Description',
        L('app.tagline'),
      ],
      { windowsHide: true, timeout: 20000, stdio: 'ignore' },
    );
    fs.writeFileSync(TOAST_MARKER, JSON.stringify({ name, target, args }), 'utf8');
  } catch {
    /* 注册失败时通知仍会弹，只是头里显示包名 */
  }
}

// 统一发通知：带应用身份，并且点一下就回到面板（周报直接跳到本周，更新直接开弹窗）
function toast(title, body, view) {
  const log = (msg) => {
    try {
      fs.appendFileSync(path.join(DATA_DIR, 'toast.log'), `${new Date().toISOString()} ${msg}\n`, 'utf8');
    } catch {
      /* ignore */
    }
  };
  try {
    if (!Notification.isSupported()) {
      log(`unsupported: ${title}`);
      return;
    }
    const note = new Notification({ title, body });
    note.on('failed', (_e, err) => log(`failed: ${err}`));
    note.on('show', () => log(`shown: ${title}`));
    note.on('click', () => {
      if (!mainWindow) return;
      mainWindow.show();
      mainWindow.focus();
      if (view) mainWindow.webContents.send('toast-open', view);
    });
    note.show();
    log(`posted: ${title}`);
  } catch (e) {
    log(`error: ${e && e.message}`);
  }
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

function addSample(key, hour, proc, idle, dt, exe) {
  const day = loadDay(key);
  day.uptime += dt;
  if (proc === '__none__') return;
  const appEntry = (day.apps[proc] ||= { fg: 0, act: 0, h: [] });
  // 采集进程顺手给了 exe 路径，存下来后图标就不用再满系统反查了
  if (exe) {
    if (!appEntry.exe) appEntry.exe = exe;
    knownExe.set(proc, exe);
  }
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
    addSample(key, new Date(rec.t * 1000).getHours(), rec.p, rec.i ?? 0, dt, rec.e);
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
  if (h === 0) return L('dur.min', { n: m });
  return L('dur.hm', { h, m: pad(m) });
};

function pct(current, previous) {
  if (!previous) return null;
  return ((current - previous) / previous) * 100;
}

// 涨跌统一成「↑ 12.3% / ↓ 8.0% / —」，通知和横幅用同一套说法
const trendText = (p) => {
  if (p === null || p === undefined || !Number.isFinite(p)) return L('trend.none');
  return L(p >= 0 ? 'trend.up' : 'trend.down', { pct: Math.abs(p).toFixed(1) });
};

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
      // 统计范围：系统组件 / 自带应用 / 手动排除的，原始流水照旧保留，这里只是不参与汇总
      if (isExcluded(name)) continue;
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
      if (a.exe && !target.exe) target.exe = a.exe;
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
        exe: a.exe || null,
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
    // 对比说明交给界面按当前语言拼，主进程只给事实，避免切语言后残留旧文案
    compare: isToday ? { kind: 'yesterday' } : { kind: 'date', date: prevKey },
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
    compare: { kind: 'lastWeek' },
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

  // 周报只说两件事：先「活跃输入」，再「前台（含挂机）」，各自带上比上周的百分比。
  // 时间长短自己会看，重点是涨跌。
  const body = [
    L('notify.weeklyActive', { act: fmt(report.act), trend: trendText(report.deltaActPct) }),
    L('notify.weeklyForeground', { fg: fmt(report.fg), trend: trendText(report.deltaFgPct) }),
  ].join('\n');

  toast(L('notify.weeklyTitle'), body, 'week');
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
    width: SHOT_MODE ? 1400 : 1240,
    height: SHOT_MODE ? 1400 : 860,
    minWidth: 960,
    minHeight: 700,
    show: false,
    paintWhenInitiallyHidden: true,
    backgroundColor: '#eee8de',
    autoHideMenuBar: true,
    title: L('app.title'),
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true },
  });
  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // 截图时屏幕高度有限，缩一点让一整页进得来（只影响截图模式，正常窗口不动）
  if (SHOT_MODE) mainWindow.webContents.setZoomFactor(0.9);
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
  tray.setToolTip(L('app.name'));
  applyTrayMenu();
  tray.on('click', () => (mainWindow.isVisible() ? mainWindow.hide() : mainWindow.show()));
}

// 语言切换后整份菜单要重建，否则托盘还停在旧语言
function applyTrayMenu() {
  if (!tray) return;
  tray.setToolTip(L('app.name'));
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: L('tray.open'), click: () => mainWindow?.show() },
      {
        label: L('tray.autostart'),
        type: 'checkbox',
        checked: config.autostart !== false,
        click: (item) => setAutostart(item.checked),
      },
      { label: L('tray.data'), click: () => shell.openPath(DATA_DIR) },
      {
        label: L('tray.lang'),
        submenu: [
          {
            label: '跟随系统 / Follow system',
            type: 'radio',
            checked: !config.lang || config.lang === 'auto',
            click: () => setLang('auto'),
          },
          { label: '简体中文', type: 'radio', checked: config.lang === 'zh', click: () => setLang('zh') },
          { label: 'English', type: 'radio', checked: config.lang === 'en', click: () => setLang('en') },
        ],
      },
      {
        label: L('tray.check'),
        click: async () => {
          const res = await runUpdateCheck();
          if (mainWindow) {
            mainWindow.show();
            mainWindow.webContents.send('update-result', res);
          }
        },
      },
      {
        label: L('tray.about'),
        click: () => {
          toast(L('app.name'), aboutLines().join('\n'));
          shell.openExternal(REPO_URL);
        },
      },
      { type: 'separator' },
      {
        label: L('tray.quit'),
        click: () => {
          quitting = true;
          app.quit();
        },
      },
    ]),
  );
}

/* ------------------------------------------------------------------ 检查更新 */

let updateInFlight = null;

function runUpdateCheck() {
  if (updateInFlight) return updateInFlight;
  updateInFlight = updater
    .checkUpdate({ current: APP_VERSION, lang: uiLang(), source: config.updateSource })
    .catch((e) => ({
      ok: false,
      current: APP_VERSION,
      error: 'unreachable',
      detail: String(e && e.message ? e.message : e),
      releasesUrl: updater.GITHUB_PAGE,
      url: updater.GITHUB_PAGE,
    }))
    .finally(() => {
      updateInFlight = null;
    });
  return updateInFlight;
}

// 启动时静默查一次：有更新才出声；用户点过「这个版本先不提醒」就不再提
async function autoCheckUpdate() {
  if (config.autoCheck === false) return;
  const res = await runUpdateCheck();
  if (!res.ok || !res.hasUpdate || res.latest === config.updDismissed) return;
  toast(
    L('notify.updateTitle', { ver: res.latest }),
    L('notify.updateBody', { cur: APP_VERSION }),
    'update',
  );
  if (mainWindow) mainWindow.webContents.send('update-result', res);
}

function setLang(lang) {
  config.lang = lang === 'zh' || lang === 'en' ? lang : 'auto';
  saveConfig();
  applyTrayMenu();
  ensureToastIdentity(); // 通知头里的应用名跟着界面语言走
  // 回给渲染进程的是「刚选定的语言」，不是 uiLang()——截图自检时会用 --lang 强制语言，
  // 那种情况下 uiLang() 会把人刚点的选择顶回去。
  const effective = config.lang === 'auto' ? uiLang() : normalizeLang(config.lang);
  if (mainWindow) mainWindow.webContents.send('lang-changed', effective);
  return effective;
}

/* ------------------------------------------------------------------ 应用图标 */

// 图标缓存落盘：下次启动不用再把十几个 exe 重新解一遍，界面一出来就是真图标
const ICON_DIR = path.join(DATA_DIR, 'icons');
fs.mkdirSync(ICON_DIR, { recursive: true });
const ICON_INDEX = path.join(ICON_DIR, 'index.json');
let iconIndex = {};
try {
  iconIndex = JSON.parse(fs.readFileSync(ICON_INDEX, 'utf8')) || {};
} catch {
  iconIndex = {};
}
let iconDirty = false;
const saveIconIndex = () => {
  if (!iconDirty) return;
  try {
    fs.writeFileSync(ICON_INDEX, JSON.stringify(iconIndex), 'utf8');
    iconDirty = false;
  } catch {
    /* 磁盘只读就算了，下次还能重新取 */
  }
};

// 采集进程每次会带上前台窗口的 exe 路径，这里按进程名记一份，图标优先用它
const knownExe = new Map();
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
        "$appRoots=@('HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths','HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\App Paths','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\App Paths')",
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

const exeOk = (p) => {
  if (!p) return false;
  try {
    return fs.existsSync(p);
  } catch {
    return false;
  }
};

const exePathOf = (proc) => exePathsOf([proc])[proc];

// Electron 自带的 getFileIcon 对不少第三方 exe 会返回白底通用图标（实测豆包、Office 都是），
// 所以真正取图标走 System.Drawing 的 ExtractAssociatedIcon：和资源管理器里看到的是同一个。
const iconFileFor = (proc, exe) => {
  let h = 5381;
  for (let i = 0; i < exe.length; i += 1) h = ((h << 5) + h + exe.charCodeAt(i)) >>> 0;
  return path.join(ICON_DIR, `${String(proc).replace(/[^\w.-]/g, '_')}-${h.toString(16)}.png`);
};

function extractViaShell(entries) {
  if (!entries.length) return;
  const tmp = path.join(app.getPath('temp'), `sl-icons-${process.pid}.json`);
  fs.writeFileSync(tmp, JSON.stringify(entries), 'utf8');
  const script = [
    'Add-Type -AssemblyName System.Drawing',
    `$items = Get-Content -LiteralPath '${tmp.replace(/'/g, "''")}' -Raw -Encoding utf8 | ConvertFrom-Json`,
    'foreach ($it in $items) {',
    '  try {',
    '    if (-not (Test-Path -LiteralPath $it.exe)) { continue }',
    '    $ico = [System.Drawing.Icon]::ExtractAssociatedIcon($it.exe)',
    '    if ($ico) {',
    '      $bmp = $ico.ToBitmap()',
    '      $bmp.Save($it.out, [System.Drawing.Imaging.ImageFormat]::Png)',
    '      $bmp.Dispose(); $ico.Dispose()',
    '    }',
    '  } catch { }',
    '}',
  ].join('\n');
  try {
    execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8',
      timeout: 25000,
      windowsHide: true,
    });
  } catch {
    /* 提取失败就走首字母 */
  } finally {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
  }
}

function resolveExe(proc, exeHint) {
  const p = String(proc || '');
  if (p === 'electron' || p === 'screen-ledger') return process.execPath;
  if (exeOk(exeHint)) return exeHint;
  if (exeOk(knownExe.get(p))) return knownExe.get(p);
  if (exeOk(exeCache.get(p))) return exeCache.get(p);
  const found = exePathOf(p);
  return exeOk(found) ? found : null;
}

// 批量取图标：命中磁盘缓存就直接回，剩下的交给一次 PowerShell 统一解
function iconsFor(list) {
  const out = {};
  const todo = [];
  for (const it of list) {
    const exe = resolveExe(it.p, it.exe);
    if (!exe) {
      out[it.p] = null;
      continue;
    }
    const hit = iconIndex[it.p];
    if (hit && hit.exe === exe && hit.url) {
      out[it.p] = hit.url;
      continue;
    }
    todo.push({ p: it.p, exe, out: iconFileFor(it.p, exe) });
  }
  if (!todo.length) return out;

  extractViaShell(todo);

  for (const it of todo) {
    try {
      const png = fs.readFileSync(it.out);
      if (png.length > 200) {
        const url = `data:image/png;base64,${png.toString('base64')}`;
        out[it.p] = url;
        iconIndex[it.p] = { exe: it.exe, url };
        iconDirty = true;
      } else {
        out[it.p] = null;
      }
    } catch {
      out[it.p] = null;
    }
  }
  return out;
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
  lang: uiLang(),
  langPref: config.lang || 'auto',
  version: APP_VERSION,
  repo: REPO_URL,
  gitee: GITEE_URL,
  autoCheck: config.autoCheck !== false,
  updateSource: config.updateSource || 'auto',
  updateChannel: updater.resolveSource(config.updateSource, uiLang()),
  scope: scopeInfo(),
}));

// 统计范围：两个总开关 + 手动排除名单，改完立刻回给界面重算
ipcMain.handle('set-scope', (_e, patch) => {
  if (patch && typeof patch.excludeSystem === 'boolean') config.excludeSystem = patch.excludeSystem;
  if (patch && typeof patch.excludeBuiltin === 'boolean') config.excludeBuiltin = patch.excludeBuiltin;
  saveConfig();
  return scopeInfo();
});

ipcMain.handle('set-excluded', (_e, proc, on) => {
  const p = lower(proc);
  const list = new Set((config.excluded || []).map(lower));
  if (on) list.add(p);
  else list.delete(p);
  config.excluded = [...list];
  saveConfig();
  return scopeInfo();
});

ipcMain.handle('set-lang', (_e, lang) => setLang(lang));

ipcMain.handle('check-update', () => runUpdateCheck());

// 原地更新：下载新版便携包 → 解压校验 → 启动替换助手 → 应用退出，助手覆盖当前安装目录后重新拉起
let installInFlight = null;
ipcMain.handle('install-update', async (_e, payload) => {
  if (installInFlight) return installInFlight;
  const send = (p) => {
    try {
      if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('update-progress', p);
    } catch {
      /* ignore */
    }
  };
  installInFlight = (async () => {
    try {
      const res = await selfUpdate.prepareInstall({
        urls: (payload && payload.urls) || [],
        version: (payload && payload.version) || '',
        allowed: updater.allowedDownload,
        onProgress: send,
      });
      if (!res.ok) {
        send({ phase: 'error', error: res.error, detail: res.detail || '' });
        return res;
      }
      send({ phase: 'restarting' });
      setTimeout(() => {
        quitting = true;
        app.quit();
      }, 900);
      return res;
    } catch (err) {
      const detail = String(err && err.message ? err.message : err);
      send({ phase: 'error', error: 'unexpected', detail });
      return { ok: false, error: 'unexpected', detail };
    } finally {
      installInFlight = null;
    }
  })();
  return installInFlight;
});

ipcMain.handle('set-auto-check', (_e, on) => {
  config.autoCheck = !!on;
  saveConfig();
  return config.autoCheck;
});

// 更新源：gitee / github。界面上只给这两个单选，auto 只作为「没选过」的默认值保留
ipcMain.handle('set-update-source', (_e, src) => {
  const v = String(src || '');
  if (v === 'gitee' || v === 'github' || v === 'auto') config.updateSource = v;
  saveConfig();
  return { updateSource: config.updateSource, updateChannel: updater.resolveSource(config.updateSource, uiLang()) };
});

ipcMain.handle('skip-version', (_e, ver) => {
  config.updDismissed = String(ver || '');
  saveConfig();
  return config.updDismissed;
});

// 只允许打开白名单域名下的 https 链接：更新结果来自网络，不能直接当命令用
ipcMain.handle('open-url', (_e, url) => {
  if (!updater.allowedDownload(url)) return false;
  shell.openExternal(url);
  return true;
});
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
  // 界面传的是 [{p, exe}]（exe 来自采集流水），兼容老的纯字符串写法
  const list = (procs || []).map((x) => (typeof x === 'string' ? { p: x } : x || {})).filter((x) => x.p);
  // 缺 exe 的一次性批量反查，别让每个进程单开一次 PowerShell
  const need = list
    .filter((x) => !exeOk(x.exe) && !exeOk(knownExe.get(x.p)) && !exeOk(exeCache.get(x.p)))
    .map((x) => x.p);
  if (need.length) exePathsOf(need);
  const out = iconsFor(list.slice(0, 20));
  saveIconIndex();
  return out;
});

ipcMain.handle('open-data', () => shell.openPath(DATA_DIR));
ipcMain.handle('open-repo', () => shell.openExternal(REPO_URL));
ipcMain.handle('about', () => ({
  name: L('app.name'),
  version: APP_VERSION,
  repo: REPO_URL,
  lines: aboutLines(),
}));
ipcMain.handle('refresh', () => {
  ingestRaw();
  return dayReport(dateKey(new Date()));
});

/* ------------------------------------------------------------------ 生命周期 */

let hasSingleLock = true;
if (!SHOT_MODE) {
  hasSingleLock = app.requestSingleInstanceLock();
  if (!hasSingleLock) {
    // 已有实例在跑：把窗口叫出来，然后本进程直接退出，不再建第二个窗口
    app.quit();
  } else {
    app.on('second-instance', () => {
      if (!mainWindow) return;
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    });
  }
}

app.whenReady().then(() => {
  if (!hasSingleLock) return;
  ingestRaw();
  syncAutostart();
  ensureToastIdentity();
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
          // --shot-week=-1 可以截「上周」这种完整一周（默认本周可能才过了半天）
          const weekArg = process.argv.find((a) => a.startsWith('--shot-week='));
          const weekOff = weekArg ? Number(weekArg.split('=')[1]) || 0 : 0;
          await mainWindow.webContents.executeJavaScript(
            `switchView('${view}', ${weekOff}); refresh();`,
          );
          await new Promise((r) => setTimeout(r, 3000));
        }
        // 只为截图演示更新弹窗，不联网
        if (process.argv.includes('--shot-lang-switch')) {
          await mainWindow.webContents.executeJavaScript(
            `document.querySelector('#langSeg button[data-lang="en"]').click()`,
          );
          await new Promise((r) => setTimeout(r, 2500));
        }
        if (process.argv.includes('--shot-update')) {
          mainWindow.showInactive(); // 隐藏窗口时遮罩不进合成帧，截图前先显示
          const demo = {
            ok: true,
            current: APP_VERSION,
            latest: uiLang() === 'en' ? '0.2.0' : '0.2.0',
            hasUpdate: true,
            channel: 'GitHub',
            strong: false,
            url: updater.GITHUB_PAGE,
            releasesUrl: updater.GITHUB_PAGE,
            notes:
              uiLang() === 'en'
                ? ['Bilingual interface: Chinese and English, switch anytime in the sidebar or tray',
                   'Check for updates via GitHub releases, with download links kept inside the whitelist',
                   'Fixes the carry bug that could show “40 h 60 m”']
                : ['界面支持中英文双语，侧栏与托盘都能随时切换',
                   '新增检查更新：只读 GitHub 公开版本号，下载地址限定白名单域名',
                   '修掉可能显示「40 小时 60 分」的进位问题'],
          };
          await mainWindow.webContents.executeJavaScript(`renderUpdate(${JSON.stringify(demo)})`);
          await new Promise((r) => setTimeout(r, 600));
        }
        // 只为截图演示设置弹窗，不改任何配置
        if (process.argv.includes('--shot-settings')) {
          await mainWindow.webContents.executeJavaScript(
            `(()=>{try{document.querySelector('#openSettings').click()}catch(e){}})()`,
          );
          // 隐藏窗口时 fixed 遮罩层不进合成帧，截图前临时把窗口显示出来再抓
          mainWindow.showInactive();
          await new Promise((r) => setTimeout(r, 1200));
        }
        // 只为截图演示周报横幅
        if (process.argv.includes('--shot-banner')) {
          mainWindow.webContents.send('weekly-report', weekReport(-1));
          await new Promise((r) => setTimeout(r, 800));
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

  // 通知自检：--test-toast 弹一条周报样例（截图/核对通知头用，不写任何数据）
  if (process.argv.includes('--test-toast')) {
    setTimeout(() => {
      toast(
        L('notify.weeklyTitle'),
        [
          L('notify.weeklyActive', { act: fmt(46 * 3600 + 12 * 60), trend: trendText(-12.3) }),
          L('notify.weeklyForeground', { fg: fmt(69 * 3600 + 10 * 60), trend: trendText(5.4) }),
        ].join('\n'),
        'week',
      );
    }, 4000);
  }

  // 启动 6 秒后静默查一次更新：截图自检不联网，免得渲染结果被弹窗干扰
  if (!SHOT_MODE) setTimeout(autoCheckUpdate, 6000);
});

app.on('window-all-closed', () => {
  /* keep running in tray */
});

app.on('before-quit', () => {
  quitting = true;
  flushDay();
  sidecar?.kill();
});




