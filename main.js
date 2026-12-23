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
const METRICS_DIR = path.join(DATA_DIR, 'metrics');
const METRICS_RAW_DIR = path.join(METRICS_DIR, 'raw');
const METRICS_DAY_DIR = path.join(METRICS_DIR, 'days');
const CONFIG_FILE = path.join(DATA_DIR, 'config.json');

for (const dir of [DATA_DIR, RAW_DIR, DAY_DIR, REPORT_DIR, METRICS_DIR, METRICS_RAW_DIR, METRICS_DAY_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const METRICS_SAMPLE_SECONDS = 30;

let storedConfig = null;
try {
  storedConfig = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
} catch {
  /* first run */
}
const CONFIG_NEEDS_REPORT_BASELINE = Boolean(storedConfig) && !Object.prototype.hasOwnProperty.call(storedConfig, 'lastMonthlyReport');

let config = {
  lastWeeklyReport: null,
  lastMonthlyReport: null,
  lastQuarterReport: null,
  lastYearReport: null,
  idleThreshold: ACTIVE_IDLE_SECONDS,
  lang: 'auto',        // auto = 跟随系统；也可以固定 'zh' / 'en'
  autoCheck: true,     // 启动时静默查一次更新（关掉就纯手动）
  updateSource: 'auto', // auto / github / gitee（未镜像到 Gitee 时只有 GitHub）
  updDismissed: '',    // 「这个版本先不提醒」记下的版本号
  excludeSystem: true, // 统计时跳过系统壳进程（ShellHost / TextInputHost / DWM …）
  excludeBuiltin: true, // 统计时跳过 Windows 自带应用（资源管理器 / 终端 / 记事本 …）
  excluded: [],        // 用户手动排除的进程名（小写）
  notifyWeekly: true,
  notifyMonthly: true,
  notifyQuarterly: true,
  notifyYearly: true,
  notifyTraffic: true,
  trafficScope: 'system', // system | app
  trafficScopeHintDismissed: false,
};
if (storedConfig) Object.assign(config, storedConfig);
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
let metricsSidecar = null;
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
const ymKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
const yKey = (d) => String(d.getFullYear());
const qNum = (d) => Math.floor(d.getMonth() / 3) + 1;
const qKey = (d) => `${d.getFullYear()}-Q${qNum(d)}`;
const startOfMonth = (d) => new Date(d.getFullYear(), d.getMonth(), 1);
const startOfQuarter = (d) => new Date(d.getFullYear(), Math.floor(d.getMonth() / 3) * 3, 1);
const endOfMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0);
const daysInRange = (from, to) => Math.round((parseKey(to) - parseKey(from)) / 86400000) + 1;

// Older config files predate the new report schedule. Treat the last completed
// periods as already seen so upgrading does not fire a backlog of notifications.
if (CONFIG_NEEDS_REPORT_BASELINE) {
  const now = new Date();
  config.lastMonthlyReport = ymKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  config.lastQuarterReport = qKey(new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3 - 3, 1));
  config.lastYearReport = yKey(new Date(now.getFullYear() - 1, 0, 1));
  saveConfig();
}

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

/* ------------------------------------------------------------ 性能与流量数据层 */

const metricDayCache = new Map(); // 'YYYY-MM-DD' -> metrics day object
let metricTodayKey = null;
let metricRawOffset = 0;
let metricRawPath = null;

function emptyMetricsDay(key) {
  return {
    date: key,
    schemaVersion: 1,
    samples: 0,
    coverageSec: 0,
    total: {
      weightSec: 0,
      cpuW: 0,
      gpuW: 0,
      gpuSec: 0,
      memW: 0,
      powerSec: 0,
      powerWSum: 0,
      powerWh: 0,
      mAh: 0,
      up: 0,
      down: 0,
      appTraffic: false,
    },
    apps: {},
  };
}

function loadMetricsDay(key) {
  if (metricDayCache.has(key)) return metricDayCache.get(key);
  let day = emptyMetricsDay(key);
  try {
    const parsed = JSON.parse(fs.readFileSync(path.join(METRICS_DAY_DIR, `${key}.json`), 'utf8'));
    if (parsed && parsed.total) day = parsed;
  } catch {
    /* no metrics for this day (old data or powered off) */
  }
  metricDayCache.set(key, day);
  return day;
}

function applyMetricsSample(day, rec) {
  if (!rec || typeof rec !== 'object') return;
  const dt = Math.min(Math.max(Number(rec.dt) || METRICS_SAMPLE_SECONDS, 0.5), 300);
  day.samples += 1;
  day.coverageSec += dt;
  const t = day.total;
  t.weightSec += dt;
  if (Number.isFinite(rec.cpu)) t.cpuW += rec.cpu * dt;
  if (Number.isFinite(rec.mem)) t.memW += rec.mem * dt;
  if (Number.isFinite(rec.gpu) && rec.gpuOk !== false) {
    t.gpuW += rec.gpu * dt;
    t.gpuSec += dt;
  }
  if (rec.battery !== false && Number.isFinite(rec.powerW)) {
    t.powerSec += dt;
    t.powerWSum += rec.powerW * dt;
    t.powerWh += (rec.powerW * dt) / 3600;
    if (Number.isFinite(rec.mAh)) t.mAh += rec.mAh;
  }
  if (Number.isFinite(rec.up)) t.up += Math.max(0, rec.up);
  if (Number.isFinite(rec.down)) t.down += Math.max(0, rec.down);
  if (rec.appTraffic) t.appTraffic = true;

  for (const a of Array.isArray(rec.apps) ? rec.apps : []) {
    const name = lower(a && a.p);
    if (!name) continue;
    const e = (day.apps[name] ||= {
      p: String(a.p),
      sec: 0,
      weightSec: 0,
      cpuW: 0,
      gpuW: 0,
      gpuSec: 0,
      memW: 0,
      powerSec: 0,
      powerWSum: 0,
      powerWh: 0,
      mAh: 0,
      up: 0,
      down: 0,
    });
    e.sec += dt;
    e.weightSec += dt;
    if (Number.isFinite(a.cpu)) e.cpuW += a.cpu * dt;
    if (Number.isFinite(a.mem)) e.memW += a.mem * dt;
    if (Number.isFinite(a.gpu)) {
      e.gpuW += a.gpu * dt;
      e.gpuSec += dt;
    }
    if (Number.isFinite(a.powerW)) {
      e.powerSec += dt;
      e.powerWSum += a.powerW * dt;
      e.powerWh += (a.powerW * dt) / 3600;
    }
    if (Number.isFinite(a.mAh)) e.mAh += a.mAh;
    if (Number.isFinite(a.up)) { e.up += Math.max(0, a.up); t.appTraffic = true; }
    if (Number.isFinite(a.down)) { e.down += Math.max(0, a.down); t.appTraffic = true; }
  }
}

function ingestMetricsRaw() {
  const now = new Date();
  const key = dateKey(now);
  const file = path.join(METRICS_RAW_DIR, `${key}.jsonl`);
  if (key !== metricTodayKey || file !== metricRawPath) {
    metricTodayKey = key;
    metricRawPath = file;
    metricRawOffset = 0;
    metricDayCache.set(key, emptyMetricsDay(key));
  }
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return;
  }
  if (stat.size < metricRawOffset) {
    metricRawOffset = 0;
    metricDayCache.set(key, emptyMetricsDay(key));
  }
  if (stat.size <= metricRawOffset) return;

  const fd = fs.openSync(file, 'r');
  const length = stat.size - metricRawOffset;
  const buf = Buffer.alloc(length);
  fs.readSync(fd, buf, 0, length, metricRawOffset);
  fs.closeSync(fd);

  const lastNl = buf.lastIndexOf(0x0a);
  if (lastNl < 0) return;
  metricRawOffset += lastNl + 1;
  const text = buf.subarray(0, lastNl + 1).toString('utf8').replace(/^\uFEFF/, '');
  const day = loadMetricsDay(key);
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      applyMetricsSample(day, JSON.parse(line));
    } catch {
      /* skip half-written line */
    }
  }
}

function flushMetricsDay(key = metricTodayKey) {
  if (!key || !metricDayCache.has(key)) return;
  fs.writeFileSync(path.join(METRICS_DAY_DIR, `${key}.json`), JSON.stringify(metricDayCache.get(key)), 'utf8');
}

function pruneMetricsRaw() {
  try {
    const cutoff = dateKey(addDays(new Date(), -30));
    for (const name of fs.readdirSync(METRICS_RAW_DIR)) {
      const m = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(name);
      if (m && m[1] < cutoff) fs.unlinkSync(path.join(METRICS_RAW_DIR, name));
    }
  } catch {
    /* pruning is best-effort */
  }
}

function isMetricsExcluded(proc) {
  const p = lower(proc);
  if (!p) return true;
  if (['screenledger', 'electron', 'powershell', 'pwsh', 'conhost'].includes(p)) return true;
  return isExcluded(p);
}

function sumMetricsRange(fromKey, toKey) {
  const acc = {
    weightSec: 0,
    cpuW: 0,
    gpuW: 0,
    gpuSec: 0,
    memW: 0,
    powerSec: 0,
    powerWSum: 0,
    powerWh: 0,
    mAh: 0,
    up: 0,
    down: 0,
    appTraffic: false,
  };
  const apps = {};
  let daysWithMetrics = 0;
  let coverageSec = 0;
  for (let d = parseKey(fromKey); dateKey(d) <= toKey; d = addDays(d, 1)) {
    const key = dateKey(d);
    const day = loadMetricsDay(key);
    if (!day || !day.samples) continue;
    daysWithMetrics += 1;
    coverageSec += day.coverageSec || 0;
    const t = day.total || {};
    for (const k of Object.keys(acc)) {
      if (k === 'appTraffic') {
        if (t.appTraffic) acc.appTraffic = true;
      } else if (Number.isFinite(t[k])) {
        acc[k] += t[k];
      }
    }
    for (const [name, a] of Object.entries(day.apps || {})) {
      if (isMetricsExcluded(a.p || name)) continue;
      const e = (apps[name] ||= {
        p: a.p || name,
        sec: 0,
        weightSec: 0,
        cpuW: 0,
        gpuW: 0,
        gpuSec: 0,
        memW: 0,
        powerSec: 0,
        powerWSum: 0,
        powerWh: 0,
        mAh: 0,
        up: 0,
        down: 0,
      });
      for (const k of Object.keys(e)) {
        if (k === 'p') continue;
        if (Number.isFinite(a[k])) e[k] += a[k];
      }
    }
  }

  const totalAvg = {
    cpu: acc.weightSec ? acc.cpuW / acc.weightSec : null,
    gpu: acc.gpuSec ? acc.gpuW / acc.gpuSec : null,
    mem: acc.weightSec ? acc.memW / acc.weightSec : null,
    powerW: acc.powerSec ? acc.powerWSum / acc.powerSec : null,
    mAh: acc.powerSec ? acc.mAh : null,
    powerWh: acc.powerSec ? acc.powerWh : null,
    up: acc.up,
    down: acc.down,
    appTraffic: acc.appTraffic,
  };

  const appOut = {};
  for (const [name, a] of Object.entries(apps)) {
    appOut[name] = {
      p: a.p || name,
      sec: a.sec,
      cpu: a.weightSec ? a.cpuW / a.weightSec : null,
      gpu: a.gpuSec ? a.gpuW / a.gpuSec : null,
      mem: a.weightSec ? a.memW / a.weightSec : null,
      powerW: a.powerSec ? a.powerWSum / a.powerSec : null,
      mAh: a.powerSec ? a.mAh : null,
      up: a.up,
      down: a.down,
    };
  }

  return {
    hasData: acc.weightSec > 0,
    daysWithMetrics,
    coverageSec,
    total: totalAvg,
    apps: appOut,
  };
}

function metricDeltaPct(cur, prev) {
  if (!Number.isFinite(cur) || !Number.isFinite(prev) || prev === 0) return null;
  return ((cur - prev) / prev) * 100;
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
  if (Math.abs(p) > 999.9) return L(p >= 0 ? 'trend.up' : 'trend.down', { pct: '>999' });
  return L(p >= 0 ? 'trend.up' : 'trend.down', { pct: Math.abs(p).toFixed(1) });
};

let cachedFirstDataDay;
function firstDataDay() {
  if (cachedFirstDataDay !== undefined) return cachedFirstDataDay;
  let earliest = null;
  for (const dir of [DAY_DIR, METRICS_DAY_DIR]) {
    try {
      for (const name of fs.readdirSync(dir)) {
        const m = /^(\d{4}-\d{2}-\d{2})\.json$/.exec(name);
        if (m && (!earliest || m[1] < earliest)) earliest = m[1];
      }
    } catch {
      /* directory is created at startup; ignore read errors */
    }
  }
  if (earliest) cachedFirstDataDay = earliest;
  return earliest;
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
    const recorded = day.uptime > 0 || Object.keys(day.apps || {}).length > 0;
    days.push({ date: key, fg: dayFg, act: dayAct, recorded });
  }
  return { fg, act, uptime, apps, days, hours };
}

function appRows(current, previous, curMetrics = null, prevMetrics = null) {
  return Object.values(current.apps)
    .sort((a, b) => b.fg - a.fg)
    .slice(0, 12)
    .map((a) => {
      const prev = previous?.apps[a.p]?.fg ?? 0;
      const prevAct = previous?.apps[a.p]?.act ?? 0;
      const m = curMetrics?.apps?.[lower(a.p)] || null;
      const pm = prevMetrics?.apps?.[lower(a.p)] || null;
      return {
        p: a.p,
        exe: a.exe || null,
        fg: a.fg,
        act: a.act,
        share: current.fg ? (a.fg / current.fg) * 100 : 0,
        actShare: current.act ? (a.act / current.act) * 100 : 0,
        deltaSec: previous && previous.fg ? a.fg - prev : null,
        deltaPct: previous && previous.fg ? pct(a.fg, prev) : null,
        actDeltaPct: previous && previous.act ? pct(a.act, prevAct) : null,
        cpu: m ? m.cpu : null,
        gpu: m ? m.gpu : null,
        mem: m ? m.mem : null,
        powerW: m ? m.powerW : null,
        mAh: m ? m.mAh : null,
        up: m ? m.up : null,
        down: m ? m.down : null,
        cpuDeltaPct: m && pm ? metricDeltaPct(m.cpu, pm.cpu) : null,
        gpuDeltaPct: m && pm ? metricDeltaPct(m.gpu, pm.gpu) : null,
        memDeltaPct: m && pm ? metricDeltaPct(m.mem, pm.mem) : null,
        upDeltaPct: m && pm ? metricDeltaPct(m.up, pm.up) : null,
        downDeltaPct: m && pm ? metricDeltaPct(m.down, pm.down) : null,
      };
    });
}

const BROWSER_PROCS = new Set([
  'chrome', 'msedge', 'firefox', 'opera', 'brave', 'vivaldi', 'arc', 'chromium',
  '360se', '360chrome', 'qqbrowser', 'sogouexplorer', 'waterfox', 'librewolf', 'seamonkey',
]);
const isBrowserProc = (proc) => BROWSER_PROCS.has(lower(proc));

function browserSummary(current, previous) {
  let fg = 0;
  let act = 0;
  let prevFg = 0;
  let prevAct = 0;
  for (const [name, a] of Object.entries(current.apps || {})) {
    if (!isBrowserProc(name)) continue;
    fg += a.fg || 0;
    act += a.act || 0;
  }
  for (const [name, a] of Object.entries(previous?.apps || {})) {
    if (!isBrowserProc(name)) continue;
    prevFg += a.fg || 0;
    prevAct += a.act || 0;
  }
  return {
    fg,
    act,
    share: current.fg ? (fg / current.fg) * 100 : 0,
    deltaPct: previous && previous.fg ? pct(fg, prevFg) : null,
    actDeltaPct: previous && previous.act ? pct(act, prevAct) : null,
  };
}

function trafficSummary(curMetrics, prevMetrics, scope = config.trafficScope) {
  const useApp = scope === 'app';
  const from = curMetrics?.total || {};
  const prev = prevMetrics?.total || {};
  // Whole-machine totals are always available; per-app totals are summed from app rows.
  let up = useApp ? 0 : (Number.isFinite(from.up) ? from.up : 0);
  let down = useApp ? 0 : (Number.isFinite(from.down) ? from.down : 0);
  let prevUp = useApp ? 0 : (Number.isFinite(prev.up) ? prev.up : 0);
  let prevDown = useApp ? 0 : (Number.isFinite(prev.down) ? prev.down : 0);
  if (useApp) {
    for (const a of Object.values(curMetrics?.apps || {})) {
      up += a.up || 0;
      down += a.down || 0;
    }
    for (const a of Object.values(prevMetrics?.apps || {})) {
      prevUp += a.up || 0;
      prevDown += a.down || 0;
    }
  }
  const available = useApp ? Boolean(from.appTraffic) : curMetrics?.hasData !== false;
  return {
    scope: useApp ? 'app' : 'system',
    available,
    up,
    down,
    prevUp,
    prevDown,
    deltaUpPct: metricDeltaPct(up, prevUp),
    deltaDownPct: metricDeltaPct(down, prevDown),
    deltaTotalPct: metricDeltaPct(up + down, prevUp + prevDown),
  };
}

function buildRangeReport(opts) {
  const {
    kind,
    offset = 0,
    id = '',
    isCurrent = false,
    fromKey,
    toKey,
    prevFromKey,
    prevToKey,
    cutoff = 24,
    compare = null,
  } = opts;
  const today = dateKey(new Date());
  const cur = sumRange(fromKey, toKey, cutoff);
  const prev = sumRange(prevFromKey, prevToKey, cutoff);
  const curM = sumMetricsRange(fromKey, toKey);
  const prevM = sumMetricsRange(prevFromKey, prevToKey);
  const recordedDays = cur.days.filter((d) => d.recorded).length;
  const prevRecordedDays = prev.days.filter((d) => d.recorded).length;
  const activeDays = cur.days.filter((d) => d.fg > 0).length;
  // Only flag gaps inside the period we have actually been tracking; a month or year
  // from before the app was installed should not look like the PC was off for months.
  const firstDay = firstDataDay();
  const missingDays = cur.days
    .filter((d) => !d.recorded && d.date < today && (!firstDay || d.date >= firstDay))
    .map((d) => d.date);
  const avgFg = recordedDays ? cur.fg / recordedDays : 0;
  const avgAct = recordedDays ? cur.act / recordedDays : 0;
  const prevAvgFg = prevRecordedDays ? prev.fg / prevRecordedDays : 0;
  const prevAvgAct = prevRecordedDays ? prev.act / prevRecordedDays : 0;
  return {
    kind,
    offset,
    id,
    isCurrent,
    from: fromKey,
    to: toKey,
    fg: cur.fg,
    act: cur.act,
    uptime: cur.uptime,
    hours: cur.hours,
    days: cur.days,
    totalDays: cur.days.length,
    recordedDays,
    activeDays,
    missingDays,
    avgFg,
    avgAct,
    prevAvgFg,
    prevAvgAct,
    deltaFgPct: pct(cur.fg, prev.fg),
    deltaActPct: pct(cur.act, prev.act),
    deltaAvgFgPct: recordedDays && prevRecordedDays ? pct(avgFg, prevAvgFg) : null,
    deltaAvgActPct: recordedDays && prevRecordedDays ? pct(avgAct, prevAvgAct) : null,
    deltaFgSec: prev.fg ? cur.fg - prev.fg : null,
    apps: appRows(cur, prev, curM, prevM),
    browser: browserSummary(cur, prev),
    traffic: trafficSummary(curM, prevM),
    metrics: curM,
    prevMetrics: prevM,
    compare,
  };
}

function dayReport(key) {
  const now = new Date();
  const isToday = key === dateKey(now);
  const cutoff = isToday ? now.getHours() + 1 : 24;
  const prevKey = dateKey(addDays(parseKey(key), -1));
  const report = buildRangeReport({
    kind: 'day',
    id: key,
    isCurrent: isToday,
    fromKey: key,
    toKey: key,
    prevFromKey: prevKey,
    prevToKey: prevKey,
    cutoff,
    compare: isToday ? { kind: 'yesterday' } : { kind: 'date', date: prevKey },
  });
  return {
    ...report,
    date: key,
    isToday,
    hours: report.hours,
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
  return buildRangeReport({
    kind: 'week',
    offset,
    id: isoWeek(monday),
    isCurrent,
    fromKey: dateKey(monday),
    toKey: dateKey(sunday),
    prevFromKey: dateKey(prevMonday),
    prevToKey: dateKey(addDays(prevMonday, 6)),
    cutoff,
    compare: { kind: isCurrent ? 'lastWeek' : 'prevPeriod', period: 'week' },
  });
}

function monthReport(offset = -1) {
  const now = new Date();
  const n = Math.min(-1, Number(offset) || -1);
  const start = startOfMonth(new Date(now.getFullYear(), now.getMonth() + n, 1));
  const prevStart = startOfMonth(new Date(start.getFullYear(), start.getMonth() - 1, 1));
  const prevEnd = endOfMonth(prevStart);
  return buildRangeReport({
    kind: 'month',
    offset: n,
    id: ymKey(start),
    isCurrent: false,
    fromKey: dateKey(start),
    toKey: dateKey(endOfMonth(start)),
    prevFromKey: dateKey(prevStart),
    prevToKey: dateKey(prevEnd),
    cutoff: 24,
    compare: { kind: 'prevPeriod', period: 'month' },
  });
}

function quarterReport(offset = -1) {
  const now = new Date();
  const n = Math.min(-1, Number(offset) || -1);
  const currQStart = startOfQuarter(now);
  const start = startOfQuarter(new Date(currQStart.getFullYear(), currQStart.getMonth() + n * 3, 1));
  const prevStart = startOfQuarter(new Date(start.getFullYear(), start.getMonth() - 3, 1));
  const startEnd = new Date(start.getFullYear(), start.getMonth() + 3, 0);
  const prevEnd = new Date(prevStart.getFullYear(), prevStart.getMonth() + 3, 0);
  return buildRangeReport({
    kind: 'quarter',
    offset: n,
    id: qKey(start),
    isCurrent: false,
    fromKey: dateKey(start),
    toKey: dateKey(startEnd),
    prevFromKey: dateKey(prevStart),
    prevToKey: dateKey(prevEnd),
    cutoff: 24,
    compare: { kind: 'prevPeriod', period: 'quarter' },
  });
}

function yearReport(offset = -1) {
  const now = new Date();
  const n = Math.min(-1, Number(offset) || -1);
  const year = now.getFullYear() + n;
  return buildRangeReport({
    kind: 'year',
    offset: n,
    id: String(year),
    isCurrent: false,
    fromKey: `${year}-01-01`,
    toKey: `${year}-12-31`,
    prevFromKey: `${year - 1}-01-01`,
    prevToKey: `${year - 1}-12-31`,
    cutoff: 24,
    compare: { kind: 'prevPeriod', period: 'year' },
  });
}

function periodReport(kind, offset) {
  if (kind === 'week') return weekReport(offset || 0);
  if (kind === 'month') return monthReport(offset);
  if (kind === 'quarter') return quarterReport(offset);
  return yearReport(offset);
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

function reportKeyFor(kind) {
  if (kind === 'week') return 'lastWeeklyReport';
  if (kind === 'month') return 'lastMonthlyReport';
  if (kind === 'quarter') return 'lastQuarterReport';
  return 'lastYearReport';
}

function lastCompletedPeriod(kind, now = new Date()) {
  if (kind === 'week') {
    const monday = addDays(startOfWeek(now), -7);
    return { id: isoWeek(monday), offset: -1 };
  }
  if (kind === 'month') {
    const d = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    return { id: ymKey(d), offset: -1 };
  }
  if (kind === 'quarter') {
    const d = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3 - 3, 1);
    return { id: qKey(d), offset: -1 };
  }
  return { id: String(now.getFullYear() - 1), offset: -1 };
}

function olderMissedCount(kind, lastId, targetId) {
  if (!lastId || lastId === targetId) return 0;
  try {
    if (kind === 'month') {
      const toIndex = (s) => {
        const [y, m] = s.split('-').map(Number);
        return y * 12 + (m - 1);
      };
      return Math.max(0, toIndex(targetId) - toIndex(lastId) - 1);
    }
    if (kind === 'quarter') {
      const toIndex = (s) => {
        const [ys, qs] = s.split('-Q');
        return Number(ys) * 4 + (Number(qs) - 1);
      };
      return Math.max(0, toIndex(targetId) - toIndex(lastId) - 1);
    }
    if (kind === 'year') return Math.max(0, Number(targetId) - Number(lastId) - 1);
    if (kind === 'week') {
      // Walk back from the latest completed week until we meet the previous marker.
      const targetMonday = addDays(startOfWeek(new Date()), -7);
      let n = 0;
      let d = addDays(targetMonday, -7);
      for (let i = 0; i < 520; i += 1, d = addDays(d, -7)) {
        if (isoWeek(d) === lastId) return n;
        n += 1;
      }
      return 0;
    }
  } catch {
    return 0;
  }
  return 0;
}

function fmtBytes(bytes) {
  const n = Math.max(0, Number(bytes) || 0);
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
}

function dateText(key) {
  const [, m, d] = key.split('-').map(Number);
  return uiLang() === 'en' ? `${m}/${d}` : `${m}月${d}日`;
}

function missingDaysText(keys) {
  if (!keys || !keys.length) return '';
  const sorted = [...keys].sort();
  const ranges = [];
  let start = sorted[0];
  let prev = sorted[0];
  for (let i = 1; i <= sorted.length; i += 1) {
    const k = sorted[i];
    const contiguous = k && parseKey(k) - parseKey(prev) === 86400000;
    if (contiguous) {
      prev = k;
      continue;
    }
    ranges.push(start === prev ? dateText(start) : `${dateText(start)} – ${dateText(prev)}`);
    start = k;
    prev = k;
  }
  return ranges.join(uiLang() === 'en' ? ', ' : '、');
}

function reportNotifyTitle(kind, report) {
  if (kind === 'week') return L('notify.weeklyTitle');
  if (kind === 'month') {
    const [y, m] = report.id.split('-');
    return L('notify.monthlyTitle', { year: y, month: Number(m) });
  }
  if (kind === 'quarter') {
    const [y, q] = report.id.split('-Q');
    return L('notify.quarterlyTitle', { q: Number(q), year: y });
  }
  return L('notify.yearlyTitle', { year: report.id });
}

function reportTrend(report) {
  // Percentages are based on effective recorded-day averages; total duration is still shown too.
  return {
    fg: report.deltaAvgFgPct,
    act: report.deltaAvgActPct,
  };
}

function isLateReport(kind, now = new Date()) {
  if (kind === 'week') return now.getDay() !== 1;
  if (kind === 'month') return now.getDate() !== 1;
  if (kind === 'quarter') return !(now.getDate() === 1 && now.getMonth() % 3 === 0);
  return !(now.getDate() === 1 && now.getMonth() === 0);
}

function reportNotifyBody(report, kind, opts = {}) {
  const tr = reportTrend(report);
  const lines = [];
  lines.push(L('notify.rangeLine', { from: dateText(report.from), to: dateText(report.to) }));
  if (opts.catchup) lines.push(L('notify.catchupNote'));
  lines.push(
    L('notify.summaryLine', {
      fg: fmt(report.fg),
      avg: fmt(report.avgFg),
      trend: trendText(tr.fg),
    }),
  );
  if (report.browser && (report.browser.fg > 0 || report.browser.deltaPct !== null)) {
    lines.push(
      L('notify.browserLine', {
        dur: fmt(report.browser.fg),
        trend: trendText(report.browser.deltaPct),
      }),
    );
  }
  if (config.notifyTraffic !== false && report.traffic && report.traffic.available) {
    lines.push(
      L('notify.trafficLine', {
        up: fmtBytes(report.traffic.up),
        down: fmtBytes(report.traffic.down),
        upTrend: trendText(report.traffic.deltaUpPct),
        downTrend: trendText(report.traffic.deltaDownPct),
      }),
    );
  }
  if (opts.mergedQuarter) {
    const q = opts.mergedQuarter;
    lines.push(
      L('notify.quarterBrief', {
        fg: fmt(q.fg),
        trend: trendText(q.deltaAvgFgPct),
      }),
    );
  }
  if (report.missingDays && report.missingDays.length) {
    lines.push(L('notify.missingLine', { dates: missingDaysText(report.missingDays), n: report.missingDays.length }));
  }
  if (opts.olderCount > 0) {
    lines.push(L('notify.catchupLine', { n: opts.olderCount }));
  }
  if (config.notifyTraffic !== false && !config.trafficScopeHintDismissed) {
    lines.push(L('notify.trafficHint'));
  }
  return lines.join('\n');
}

function saveReport(kind, id, report) {
  try {
    fs.writeFileSync(path.join(REPORT_DIR, `${id}.json`), JSON.stringify({ kind, ...report }), 'utf8');
  } catch {
    /* best-effort archive */
  }
}

function hasReportData(report) {
  return (report.recordedDays || 0) > 0 || (report.metrics && report.metrics.hasData);
}

function sendPeriodReport(kind, report, opts = {}) {
  const title = reportNotifyTitle(kind, report);
  const body = reportNotifyBody(report, kind, opts);
  toast(title, body, `report:${kind}`);
  if (mainWindow) {
    mainWindow.webContents.send('period-report', { kind, report, ...opts });
    mainWindow.show();
  }
}

function checkReports(forceWeekly = false) {
  const now = new Date();
  const pending = {};
  const kinds = ['week', 'month', 'quarter', 'year'];
  for (const kind of kinds) {
    const cfgKey = reportKeyFor(kind);
    const target = lastCompletedPeriod(kind, now);
    const last = config[cfgKey];
    const isDue = kind === 'week' && forceWeekly ? true : last !== target.id;
    pending[kind] = {
      kind,
      cfgKey,
      target,
      due: isDue,
      olderCount: olderMissedCount(kind, last, target.id),
      enabled:
        kind === 'week'
          ? config.notifyWeekly !== false
          : kind === 'month'
            ? config.notifyMonthly !== false
            : kind === 'quarter'
              ? config.notifyQuarterly !== false
              : config.notifyYearly !== false,
    };
  }

  // Disabled report types still advance their marker so turning them back on later
  // does not replay a backlog.
  if (pending.quarter.due && !pending.quarter.enabled) {
    config.lastQuarterReport = pending.quarter.target.id;
    saveConfig();
    delete pending.quarter;
  }

  // Jan 1 can produce both Q4 and the annual report. Merge them into one concise notice.
  const qDue = Boolean(pending.quarter && pending.quarter.due && pending.quarter.enabled);
  const yDue = Boolean(pending.year && pending.year.due && pending.year.enabled);
  const isQ4 = qDue && /-Q4$/.test(pending.quarter.target.id);
  if (qDue && yDue && isQ4 && pending.quarter.target.id.slice(0, 4) === pending.year.target.id) {
    const yearRep = yearReport(-1);
    const qRep = quarterReport(-1);
    const canSend = hasReportData(yearRep) || hasReportData(qRep);
    saveReport('year', pending.year.target.id, yearRep);
    saveReport('quarter', pending.quarter.target.id, qRep);
    config.lastYearReport = pending.year.target.id;
    config.lastQuarterReport = pending.quarter.target.id;
    saveConfig();
    if (canSend) {
      sendPeriodReport('year', yearRep, {
        mergedQuarter: qRep,
        olderCount: pending.year.olderCount + pending.quarter.olderCount,
        catchup: isLateReport('year', now) || isLateReport('quarter', now),
      });
    }
    delete pending.quarter;
    delete pending.year;
  } else if (pending.quarter && pending.quarter.due && pending.quarter.enabled) {
    const qRep = quarterReport(-1);
    const canSend = hasReportData(qRep);
    saveReport('quarter', pending.quarter.target.id, qRep);
    config.lastQuarterReport = pending.quarter.target.id;
    saveConfig();
    if (canSend) {
      sendPeriodReport('quarter', qRep, {
        olderCount: pending.quarter.olderCount,
        catchup: isLateReport('quarter', now),
      });
    }
    delete pending.quarter;
  }

  for (const kind of ['week', 'month', 'year']) {
    const p = pending[kind];
    if (!p) continue;
    if (p.due && p.enabled) {
      const rep = periodReport(kind, -1);
      const canSend = hasReportData(rep);
      saveReport(kind, p.target.id, rep);
      config[p.cfgKey] = p.target.id;
      saveConfig();
      if (canSend) sendPeriodReport(kind, rep, { olderCount: p.olderCount, catchup: isLateReport(kind, now) });
    } else if (p.due && !p.enabled) {
      // Keep the marker moving even when notifications for this type are disabled.
      config[p.cfgKey] = p.target.id;
      saveConfig();
    }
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

function startMetricsSidecar() {
  const script = path.join(__dirname, 'sidecar', 'metrics.ps1');
  // Windows PowerShell 5.1 has System.Diagnostics.PerformanceCounter on every Windows 10/11 install.
  const shellExe = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  if (!fs.existsSync(shellExe)) return;
  metricsSidecar = spawn(
    shellExe,
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-WindowStyle',
      'Hidden',
      '-File',
      script,
      '-OutDir',
      METRICS_RAW_DIR,
      '-IntervalSeconds',
      String(METRICS_SAMPLE_SECONDS),
    ],
    { windowsHide: true, stdio: 'ignore', detached: false },
  );
  metricsSidecar.on('exit', () => {
    if (!quitting) setTimeout(startMetricsSidecar, 5000);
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
ipcMain.handle(
  'period',
  (_e, kind, offset) => periodReport(String(kind || 'month'), offset === undefined ? -1 : Number(offset)),
);
ipcMain.handle('history', (_e, count) => historyWeeks(count || 8));
ipcMain.handle('app-detail', (_e, proc, days) => appDetail(proc, days || 14));
ipcMain.handle('settings', () => ({
  idleThreshold: config.idleThreshold,
  dataDir: DATA_DIR,
  sampleSeconds: SAMPLE_SECONDS,
  metricsSeconds: METRICS_SAMPLE_SECONDS,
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
  notifyWeekly: config.notifyWeekly !== false,
  notifyMonthly: config.notifyMonthly !== false,
  notifyQuarterly: config.notifyQuarterly !== false,
  notifyYearly: config.notifyYearly !== false,
  notifyTraffic: config.notifyTraffic !== false,
  trafficScope: config.trafficScope === 'app' ? 'app' : 'system',
  trafficScopeHintDismissed: !!config.trafficScopeHintDismissed,
}));

ipcMain.handle('set-notify-settings', (_e, patch) => {
  for (const k of ['notifyWeekly', 'notifyMonthly', 'notifyQuarterly', 'notifyYearly', 'notifyTraffic']) {
    if (patch && typeof patch[k] === 'boolean') config[k] = patch[k];
  }
  saveConfig();
  return {
    notifyWeekly: config.notifyWeekly !== false,
    notifyMonthly: config.notifyMonthly !== false,
    notifyQuarterly: config.notifyQuarterly !== false,
    notifyYearly: config.notifyYearly !== false,
    notifyTraffic: config.notifyTraffic !== false,
  };
});

ipcMain.handle('set-traffic-scope', (_e, scope) => {
  const next = scope === 'app' ? 'app' : 'system';
  config.trafficScope = next;
  // Any explicit scope change counts as the user having seen/decided the hint.
  config.trafficScopeHintDismissed = true;
  saveConfig();
  return {
    trafficScope: config.trafficScope,
    trafficScopeHintDismissed: !!config.trafficScopeHintDismissed,
  };
});

ipcMain.handle('dismiss-traffic-hint', () => {
  config.trafficScopeHintDismissed = true;
  saveConfig();
  return { trafficScope: config.trafficScope === 'app' ? 'app' : 'system', trafficScopeHintDismissed: true };
});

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
  ingestMetricsRaw();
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
  ingestMetricsRaw();
  pruneMetricsRaw();
  syncAutostart();
  ensureToastIdentity();
  createWindow();
  createTray();
  startSidecar();
  startMetricsSidecar();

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
          const kindArg = process.argv.find((a) => a.startsWith('--shot-kind='));
          const shotKind = kindArg && ['week', 'month', 'quarter', 'year'].includes(kindArg.split('=')[1]) ? kindArg.split('=')[1] : '';
          if (view === 'reports' && shotKind) {
            await mainWindow.webContents.executeJavaScript(
              `state.reportKind='${shotKind}'; state.reportOffset=-1; switchView('reports', -1); refresh();`,
            );
          } else {
            await mainWindow.webContents.executeJavaScript(
              `switchView('${view}', ${weekOff}); refresh();`,
            );
          }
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
        const scrollArg = process.argv.find((a) => a.startsWith('--shot-scroll='));
        if (scrollArg) {
          const y = Number(scrollArg.split('=')[1]) || 0;
          await mainWindow.webContents.executeJavaScript(
            `(()=>{const d=document.querySelector('#setDlg:not(.hidden) .modal-card'); if(d){d.scrollTop=${y};} else {window.scrollTo(0,${y});}})()`,
          );
          await new Promise((r) => setTimeout(r, 400));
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
    ingestMetricsRaw();
    if (Date.now() - lastFlush > 30000) {
      flushDay();
      flushMetricsDay();
      lastFlush = Date.now();
    }
  }, SAMPLE_SECONDS * 1000);
  setInterval(checkReports, 30 * 60 * 1000);
  setTimeout(() => checkReports(process.argv.includes('--weekly-now')), 2500);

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
  flushMetricsDay();
  sidecar?.kill();
  metricsSidecar?.kill();
});




