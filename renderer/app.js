const $ = (sel) => document.querySelector(sel);
const I18N = window.I18N;
let LANG = 'zh';
const t = (key, vars) => I18N.t(LANG, key, vars);

const state = { view: 'day', metric: 'fg', weekOffset: 0, day: null, week: null, settings: null };

// 应用名：能对应上英文名的就给两套，其余专有名词两边一样写
const NAMES = {
  chrome: 'Chrome',
  msedge: 'Edge',
  firefox: 'Firefox',
  code: 'VS Code',
  explorer: ['文件资源管理器', 'File Explorer'],
  wechat: ['微信', 'WeChat'],
  weixin: ['微信', 'WeChat'],
  qq: 'QQ',
  douyin: ['抖音', 'Douyin'],
  doubao: 'Doubao',
  opencode: 'OpenCode',
  steam: 'Steam',
  vlc: 'VLC',
  spotify: 'Spotify',
  potplayermini64: 'PotPlayer',
  potplayermini: 'PotPlayer',
  windowsterminal: ['Windows 终端', 'Windows Terminal'],
  wt: ['Windows 终端', 'Windows Terminal'],
  powershell: 'PowerShell',
  pwsh: 'PowerShell',
  cmd: ['命令提示符', 'Command Prompt'],
  notepad: ['记事本', 'Notepad'],
  mspaint: ['画图', 'Paint'],
  calculator: ['计算器', 'Calculator'],
  shellhost: 'ShellHost',
  textinputhost: 'TextInputHost',
  shellexperiencehost: ['桌面窗口管理', 'Shell Experience'],
  applicationframehost: 'AppFrameHost',
  searchapp: ['搜索', 'Search'],
  startmenuexperiencehost: ['开始菜单', 'Start Menu'],
  widgetservice: ['小组件', 'Widgets'],
  systemsettings: ['系统设置', 'Settings'],
  lockapp: ['锁屏界面', 'Lock screen'],
  logonui: ['登录界面', 'Sign-in screen'],
  dwm: ['桌面合成', 'Desktop compositor'],
  svchost: ['系统服务宿主', 'Service host'],
  runtimebroker: ['应用权限代理', 'Runtime broker'],
  ctfmon: ['输入法服务', 'Input service'],
  sihost: ['Shell 基础设施', 'Shell host'],
  conhost: ['控制台窗口宿主', 'Console host'],
  backgroundtaskhost: ['后台任务宿主', 'Background tasks'],
  smartscreen: ['安全筛选', 'SmartScreen'],
  securityhealthsystray: ['安全中心托盘', 'Security tray'],
  musnotificationux: ['更新通知', 'Update prompt'],
  searchhost: ['搜索体验', 'Search host'],
  searchui: ['搜索界面', 'Search UI'],
  widgetboard: ['小组件面板', 'Widget board'],
  'windows.immersivecontrolpanel': ['系统设置面板', 'Control panel'],
  phoneexperiencehost: ['手机连接', 'Phone Link'],
  olk: ['Outlook', 'Outlook'],
  photos: ['照片', 'Photos'],
  store: ['Microsoft Store', 'Microsoft Store'],
  snippingtool: ['截图工具', 'Snipping Tool'],
  taskmgr: ['任务管理器', 'Task Manager'],
  notion: 'Notion',
  obsidian: 'Obsidian',
  wps: 'WPS',
  winword: 'Word',
  excel: 'Excel',
  powerpnt: 'PowerPoint',
  telegram: 'Telegram',
  discord: 'Discord',
  bilibili: ['哔哩哔哩', 'Bilibili'],
};

const pretty = (p) => {
  const v = NAMES[String(p).toLowerCase()];
  if (Array.isArray(v)) return v[LANG === 'en' ? 1 : 0];
  return v || p.charAt(0).toUpperCase() + p.slice(1);
};

const pad = (n) => String(n).padStart(2, '0');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function fmt(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  if (sec < 60) return t('dur.sec', { n: sec });
  const totalMin = Math.round(sec / 60);   // 先折成分钟再拆，避免出现 60 分
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return t('dur.min', { n: m });
  return t('dur.hm', { h, m: pad(m) });
}

function fmtShort(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const totalMin = Math.round(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m}m`;
  return `${h}h${pad(m)}`;
}

function deltaNode(pctValue, suffix = '') {
  if (pctValue === null || pctValue === undefined || !Number.isFinite(pctValue)) {
    return `<span class="flat">${t('trend.none')}</span>`;
  }
  const up = pctValue >= 0.05;
  const down = pctValue <= -0.05;
  const cls = up ? 'up' : down ? 'down' : 'flat';
  const arrow = up ? '↑' : down ? '↓' : '→';
  return `<span class="${cls}">${arrow} ${Math.abs(pctValue).toFixed(1)}%${suffix}</span>`;
}

function weekdayCN(key) {
  const [y, m, d] = key.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay();
  return LANG === 'en' ? WD_EN[day] : '周' + '日一二三四五六'[day];
}

function md(key) {
  const [, m, d] = key.split('-').map(Number);
  return LANG === 'en' ? `${MON[m - 1]} ${d}` : `${m}月${d}日`;
}

function mdShort(key) {
  const [, m, d] = key.split('-').map(Number);
  return LANG === 'en' ? `${MON[m - 1]} ${d}` : `${m}/${d}`;
}

// 英文把星期放前面（Sun, Dec 13），中文保持「12月13日 周日」
function dateLabel(key) {
  return LANG === 'en' ? `${weekdayCN(key)}, ${md(key)}` : `${md(key)} ${weekdayCN(key)}`;
}

// 主进程只给对比的事实（昨日/上周/某个日期），文案在这边按当前语言拼
function compareLabel(cmp, fallbackKey = 'cmp.yesterday') {
  if (!cmp) return t(fallbackKey);
  if (cmp.kind === 'date') return t('cmp.vsDate', { date: cmp.date });
  if (cmp.kind === 'lastWeek') return t('cmp.lastWeek');
  return t('cmp.yesterday');
}

/* ---------------- 翻译静态标记 ---------------- */

function applyStatic() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (key) el.textContent = t(key);
  });
  document.documentElement.lang = LANG === 'en' ? 'en' : 'zh-CN';
  // 英文文案更长，侧栏给宽一点，避免一行折成三行
  document.body.dataset.lang = LANG;
  document.title = t('app.title');
  document.querySelectorAll('#langSeg button').forEach((b) => {
    b.classList.toggle('on', b.dataset.lang === LANG);
  });
  const gear = $('#openSettings');
  if (gear) {
    gear.title = t('set.title');
    gear.setAttribute('aria-label', t('set.title'));
  }
}

/* ---------------- 今天 ---------------- */

// 主数字排版：数字大、单位小，中文写成「9 小时 12 分」，英文写成「9h 12m」
function heroTime(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const totalMin = Math.round(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `<b>${m}</b><i>${t('hero.min')}</i>`;
  return `<b>${h}</b><i>${t('hero.h')}</i>${m ? `<b>${pad(m)}</b><i>${t('hero.m')}</i>` : ''}`;
}

function factRow(label, value, cls = '') {
  return `<div class="fact"><span>${label}</span><b class="${cls}">${value}</b></div>`;
}

function renderDay(data) {
  state.day = data;
  const isToday = data.isToday;
  $('#pageTitle').textContent = isToday ? t('day.today') : dateLabel(data.date);
  $('#pageSub').textContent = isToday ? dateLabel(data.date) : t('day.past');

  const activeShare = data.fg ? (data.act / data.fg) * 100 : 0;
  const cmp = compareLabel(data.compare);
  const big = state.metric === 'fg' ? data.fg : data.act;

  $('#heroNum').innerHTML = heroTime(big);
  $('#heroFacts').innerHTML = [
    factRow(t(state.metric === 'fg' ? 'kpi.act' : 'kpi.fg'), fmt(state.metric === 'fg' ? data.act : data.fg), 'strong'),
    factRow(cmp, deltaNode(state.metric === 'fg' ? data.deltaFgPct : data.deltaActPct)),
    factRow(t('kpi.share'), `${activeShare.toFixed(0)}%`),
    factRow(t('kpi.uptime'), fmt(data.uptime)),
  ].join('');

  $('#legend').hidden = false;
  $('#chartTitle').textContent = t('chart.hours');
  const maxFg = Math.max(1800, ...data.hours.map((h) => h.fg));
  const hasData = data.hours.some((h) => h.fg > 0);
  $('#chart').className = 'chart';
  $('#chart').style.display = '';
  $('#chart').innerHTML = hasData
    ? data.hours
        .map((h) => {
          const outer = h.fg ? Math.max(1.5, (h.fg / maxFg) * 100) : 0;
          const inner = h.fg ? Math.max(1.5, (h.act / h.fg) * outer) : 0;
          const label = h.h % 3 === 0 ? `${h.h}` : '';
          return `<div class="bar-wrap" title="${t('tt.bar', { h: h.h, fg: fmt(h.fg), act: fmt(h.act) })}">
        <div class="bar" style="height:${outer}%"><div class="inner" style="height:${outer ? (inner / outer) * 100 : 0}%"></div></div>
        <span>${label}</span>
      </div>`;
        })
        .join('')
    : `<div class="empty" style="width:100%;align-self:center">${t('chart.hoursEmpty')}</div>`;

  renderApps(data.apps, cmp);
  $('#chartNote').hidden = true;
  setAppsBlock(true);
  renderRecent();
}

/* ---------------- 本周 / 历史周 ---------------- */

function renderWeek(data) {
  state.week = data;
  const label = data.isCurrent ? t('week.thisTitle') : `${md(data.from)} — ${md(data.to)}`;
  $('#pageTitle').textContent = label;
  $('#pageSub').textContent = `${md(data.from)} — ${md(data.to)}`;

  const days = data.days.length ? data.days : [];
  const avg = days.length ? data.fg / days.length : 0;
  const maxDay = Math.max(1, ...days.map((d) => d.fg));
  const big = state.metric === 'fg' ? data.fg : data.act;

  $('#heroNum').innerHTML = heroTime(big);
  $('#heroFacts').innerHTML = [
    factRow(t('kpi.dayAvg'), fmt(avg), 'strong'),
    factRow(compareLabel(data.compare), deltaNode(state.metric === 'fg' ? data.deltaFgPct : data.deltaActPct)),
    factRow(t(state.metric === 'fg' ? 'kpi.weekAct' : 'kpi.weekFg'), fmt(state.metric === 'fg' ? data.act : data.fg)),
    factRow(t('kpi.dayAvgHint', { n: days.length }), ''),
  ]
    .filter((x) => !x.includes('<b class=""></b>'))
    .join('');

  $('#legend').hidden = false;
  $('#chartTitle').textContent = t('chart.perDay');
  $('#chart').style.display = 'block';
  $('#chart').className = 'chart-block';
  $('#chart').innerHTML =
    `<div class="wbar-head"><div class="day"></div><div></div>
       <div class="num">${t('chart.fg')}</div><div class="delta">${t('chart.act')}</div></div>` +
    `<div style="display:flex;flex-direction:column">` +
    days
      .map((d) => {
        const w = (d.fg / maxDay) * 100;
        const a = d.fg ? (d.act / d.fg) * w : 0;
        return `<div class="wbar-row">
          <div class="day">${dateLabel(d.date)}</div>
          <div class="wbar-track">
            <div class="wbar-fill" style="width:${w}%"></div>
            <div class="wbar-act" style="width:${a}%"></div>
          </div>
          <div class="num">${fmtShort(d.fg)}</div>
          <div class="delta">${d.fg ? fmtShort(d.act) : '—'}</div>
        </div>`;
      })
      .join('') +
    `</div>`;

  renderApps(data.apps, compareLabel({ kind: 'lastWeek' }));
  $('#chartNote').hidden = true;
  setAppsBlock(true);
}

/* ---------------- 整体历史 ---------------- */

async function renderHistory() {
  const weeks = (await window.api.history(10)).filter((w) => w.fg > 0);
  $('#pageTitle').textContent = t('hist.title');
  $('#pageSub').textContent = t('hist.sub');

  const max = Math.max(1, ...weeks.map((w) => w.fg));
  const avg = weeks.length ? weeks.reduce((s, w) => s + w.fg, 0) / weeks.length : 0;
  const peak = weeks.reduce((a, w) => (w.fg > (a ? a.fg : 0) ? w : a), null);

  $('#heroNum').innerHTML = heroTime(avg);
  $('#heroFacts').innerHTML = [
    factRow(t('hist.weeks'), String(weeks.length), 'strong'),
    factRow(t('hist.peak'), peak ? fmtShort(peak.fg) : '—'),
    factRow(t('hist.latest'), weeks.length ? fmtShort(weeks[0].fg) : '—'),
  ].join('');

  $('#legend').hidden = true;
  $('#chartTitle').textContent = t('chart.weekly');
  $('#chart').style.display = 'block';
  $('#chart').className = 'chart-block';
  $('#chart').innerHTML =
    `<div class="wbar-head hist"><div class="day"></div><div></div>
       <div class="num">${t('chart.fg')}</div><div class="delta">${t('chart.act')}</div>
       <div class="delta">${t('hist.delta')}</div></div>` +
    `<div style="display:flex;flex-direction:column">` +
    weeks
      .map((w) => {
        const width = (w.fg / max) * 100;
        const act = w.fg ? (w.act / w.fg) * width : 0;
        return `<div class="wbar-row link hist" data-from="${w.from}">
          <div class="day">${mdShort(w.from)} — ${mdShort(w.to)}</div>
          <div class="wbar-track">
            <div class="wbar-fill" style="width:${width}%"></div>
            <div class="wbar-act" style="width:${act}%"></div>
          </div>
          <div class="num">${fmtShort(w.fg)}</div>
          <div class="delta">${w.act ? fmtShort(w.act) : '—'}</div>
          <div class="delta">${deltaNode(w.deltaFgPct)}</div>
        </div>`;
      })
      .join('') +
    `</div>`;

  $('#chart').querySelectorAll('.wbar-row').forEach((row) => {
    row.addEventListener('click', async () => {
      const [y, m, d] = row.dataset.from.split('-').map(Number);
      const from = new Date(y, m - 1, d);
      const now = new Date();
      const thisMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      thisMonday.setDate(thisMonday.getDate() - ((thisMonday.getDay() + 6) % 7));
      const offset = -Math.round((thisMonday - from) / (7 * 86400000));
      const data = await window.api.week(offset);
      switchView('week', offset);
      renderWeek(data);
    });
  });

  $('#chartNote').hidden = false;
  $('#chartNote').textContent = t('hist.hint');
  setAppsBlock(false);
}

/* 历史页没有「某一周的应用榜」，整块收起来，别留一个空标题 */
function setAppsBlock(visible) {
  for (const id of ['appsTitle', 'appsHint', 'apps']) {
    const el = document.getElementById(id);
    if (el) el.hidden = !visible;
  }
}

/* ---------------- 应用列表 ---------------- */

// 图标还没取到时的占位：取名字首字，用进程名散列出色相，避免一排灰块
function letterAvatar(name) {
  const pool = Array.from(String(name || '?'));
  let hash = 0;
  for (const ch of pool) hash = (hash * 31 + ch.codePointAt(0)) % 360;
  const letter = (pool[0] || '?').toUpperCase();
  return `<span class="letter" style="--h:${hash}">${letter}</span>`;
}

let appsSeq = 0;

// 图标按进程名缓存；取不到就一直是首字占位，不影响排行与数字
const iconMap = Object.create(null);

async function loadIcons(rows) {
  const need = rows.filter((r) => !iconMap[r.p]).map((r) => ({ p: r.p, exe: r.exe || null }));
  if (!need.length || !window.api.appIcons) return;
  try {
    const got = (await window.api.appIcons(need)) || {};
    Object.assign(iconMap, got);
  } catch (_) {
    /* 取图标失败不该挡住榜单 */
  }
}

async function renderApps(rows, compare = '') {
  const seq = ++appsSeq; // 图标是异步取的，慢一步的旧渲染不许覆盖新数据
  const key = state.metric;
  const total = rows.reduce((s, r) => s + (key === 'fg' ? r.fg : r.act), 0) || 1;
  if (!rows.length) {
    $('#apps').innerHTML = `<div class="empty">${t('apps.empty')}</div>`;
    return;
  }

  // 先按首字母头像把整张榜画出来，图标到货再替换——避免等 IPC 时列表一片空白
  $('#apps').innerHTML = rows
    .map((r, i) => {
      const value = key === 'fg' ? r.fg : r.act;
      const share = (value / total) * 100;
      const delta = key === 'fg' ? r.deltaPct : r.actDeltaPct;
      return `<div class="app-row" data-proc="${r.p}"
          title="${t('tt.app', { name: pretty(r.p), fg: fmt(r.fg), act: fmt(r.act), share: share.toFixed(1) })}">
        <div class="app-rank">${i + 1}</div>
        <div class="avatar">${letterAvatar(r.p)}</div>
        <div class="app-name">${pretty(r.p)}</div>
        <div class="track"><i style="width:${share.toFixed(1)}%"></i></div>
        <div class="time">${fmt(value)}</div>
        <div class="share">${share.toFixed(0)}%</div>
        <div class="delta-cell">${deltaNode(delta)}</div>
      </div>`;
    })
    .join('');

  $('#apps').querySelectorAll('.app-row').forEach((row) => {
    row.addEventListener('click', () => openDrawer(row.dataset.proc));
  });
  $('#appsHint').textContent = compare ? t('apps.hintWith', { compare }) : t('apps.hint');

  await loadIcons(rows);
  if (seq !== appsSeq) return;
  $('#apps')
    .querySelectorAll('.app-row')
    .forEach((row) => {
      const icon = iconMap[row.dataset.proc];
      if (!icon) return;
      const box = row.querySelector('.avatar');
      if (box) box.innerHTML = `<img class="ico" src="${icon}" alt="" draggable="false">`;
    });
}

/* ---------------- 最近 7 天 ---------------- */

async function renderRecent() {
  const days = await window.api.recent(7);
  const max = Math.max(1, ...days.map((d) => d.fg));
  $('#recent').innerHTML = days
    .map((d, i) => {
      const h = d.fg ? Math.max(6, (d.fg / max) * 100) : 3;
      const actPct = d.fg ? (d.act / d.fg) * 100 : 0;
      const isToday = i === days.length - 1;
      return `<button class="wd${isToday ? ' today' : ''}" data-date="${d.date}"
          title="${t('tt.recent', { date: d.date, fg: fmt(d.fg), act: fmt(d.act) })}">
        <span class="wd-bar"><i style="height:${h}%"><b style="height:${actPct}%"></b></i></span>
        <span class="wd-num">${d.fg ? fmtShort(d.fg) : '—'}</span>
        <span class="wd-day">${isToday ? t('day.today') : weekdayCN(d.date)}</span>
      </button>`;
    })
    .join('');

  $('#recent').querySelectorAll('.wd').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const data = await window.api.day(btn.dataset.date);
      switchView('day', 0);
      renderDay(data);
    });
  });
}

/* ---------------- 抽屉 ---------------- */

async function openDrawer(proc) {
  drawerProc = proc;
  const detail = await window.api.appDetail(proc, 14);
  $('#drawerTitle').textContent = pretty(proc);
  $('#drawerSub').textContent = t('drawer.total', { dur: fmt(detail.total) });
  syncDrawerExclude();
  const max = Math.max(1, ...detail.series.map((s) => s.fg));

  $('#drawerBody').innerHTML = `
    <div class="dseries">
      ${detail.series
        .map(
          (s) => `<div class="b" style="height:${Math.max(2, (s.fg / max) * 100)}%" title="${s.date} ${fmt(s.fg)}">
            <i style="height:${s.fg ? (s.act / s.fg) * 100 : 0}%"></i>
          </div>`,
        )
        .join('')}
    </div>
    <table class="dtable">
      <thead><tr><th>${t('drawer.date')}</th><th>${t('drawer.fg')}</th><th>${t('drawer.act')}</th><th>${t('drawer.delta')}</th></tr></thead>
      <tbody>
        ${detail.series
          .slice()
          .reverse()
          .map(
            (s) => `<tr>
              <td>${dateLabel(s.date)}</td>
              <td>${fmt(s.fg)}</td>
              <td>${fmt(s.act)}</td>
              <td>${deltaNode(s.deltaPct)}</td>
            </tr>`,
          )
          .join('')}
      </tbody>
    </table>`;

  $('#drawer').classList.remove('hidden');
}

$('#drawerClose').addEventListener('click', () => $('#drawer').classList.add('hidden'));
$('#drawer').addEventListener('click', (e) => {
  if (e.target.id === 'drawer') $('#drawer').classList.add('hidden');
});

/* ---------------- 统计范围（排除系统应用） ---------------- */

let drawerProc = null;
let scope = { excludeSystem: true, excludeBuiltin: true, system: [], builtin: [], excluded: [] };

const isManual = (p) => scope.excluded.some((x) => x.toLowerCase() === p.toLowerCase());

function syncDrawerExclude() {
  const btn = $('#drawerExclude');
  if (!drawerProc) return;
  const out = isManual(drawerProc);
  btn.textContent = t(out ? 'drawer.include' : 'drawer.exclude');
  btn.dataset.on = out ? '1' : '0';
}

async function toggleExcluded(proc, on) {
  scope = await window.api.setExcluded(proc, on);
  renderScope();
  syncDrawerExclude();
  await refresh();
}

$('#drawerExclude').addEventListener('click', () => {
  if (!drawerProc) return;
  toggleExcluded(drawerProc, !isManual(drawerProc));
});

function chip(label, proc, onClick) {
  return `<button class="chip" data-proc="${proc}" ${onClick ? '' : 'disabled'}>${label}${
    onClick ? '<i>×</i>' : ''
  }</button>`;
}

function scopeChips(list, dim, max) {
  const names = [];
  const seen = new Set();
  for (const p of list) {
    const v = NAMES[String(p).toLowerCase()];
    const n = Array.isArray(v) ? v[LANG === 'en' ? 1 : 0] : v;
    // 没配显示名的进程不往界面上堆，避免一片英文小写进程名
    if (!n || seen.has(n)) continue;
    seen.add(n);
    names.push(n);
  }
  const head = names.slice(0, max);
  const rest = names.length - head.length;
  return (
    head.map((n) => `<span class="chip ${dim ? 'dim' : ''}">${n}</span>`).join('') +
    (rest > 0
      ? `<span class="chip more ${dim ? 'dim' : ''}">+${rest}</span>`
      : '')
  );
}

function renderScope() {
  $('#excludeSystem').checked = scope.excludeSystem !== false;
  $('#excludeBuiltin').checked = scope.excludeBuiltin !== false;
  $('#sysChips').innerHTML = scopeChips(scope.system, scope.excludeSystem === false, 9);
  $('#builtinChips').innerHTML = scopeChips(scope.builtin, scope.excludeBuiltin === false, 6);
  $('#manualChips').innerHTML = scope.excluded.length
    ? scope.excluded
        .map((p) => chip(pretty(p), p, true))
        .join('')
    : `<span class="muted">${t('set.empty')}</span>`;
  $('#manualChips')
    .querySelectorAll('.chip[data-proc]')
    .forEach((el) => el.addEventListener('click', () => toggleExcluded(el.dataset.proc, false)));
}

$('#excludeSystem').addEventListener('change', async (e) => {
  scope = await window.api.setScope({ excludeSystem: e.target.checked });
  renderScope();
  await refresh();
});

$('#excludeBuiltin').addEventListener('change', async (e) => {
  scope = await window.api.setScope({ excludeBuiltin: e.target.checked });
  renderScope();
  await refresh();
});

$('#openSettings').addEventListener('click', () => {
  renderScope();
  syncUpdateControls();
  $('#setDlg').classList.remove('hidden');
});
$('#setClose').addEventListener('click', () => $('#setDlg').classList.add('hidden'));
$('#setDlg').addEventListener('click', (e) => {
  if (e.target.id === 'setDlg') $('#setDlg').classList.add('hidden');
});

/* 更新检查方式：自动（启动时静默查一次）/ 手动 */
function syncUpdateControls() {
  const s = state.settings || {};
  const auto = s.autoCheck !== false;
  $('#checkModeSeg')
    .querySelectorAll('button')
    .forEach((b) => b.classList.toggle('on', (b.dataset.mode === 'auto') === auto));
  // updateSource 的 auto 只是「没选过」，界面上落到实际生效的那个源
  const src = s.updateChannel || (s.updateSource === 'github' ? 'github' : 'gitee');
  $('#srcGitee').checked = src !== 'github';
  $('#srcGithub').checked = src === 'github';
  $('#srcGitee').closest('.radio-card').classList.toggle('on', src !== 'github');
  $('#srcGithub').closest('.radio-card').classList.toggle('on', src === 'github');
}

$('#checkModeSeg').addEventListener('click', async (e) => {
  const btn = e.target.closest('button[data-mode]');
  if (!btn) return;
  const auto = btn.dataset.mode === 'auto';
  await window.api.setAutoCheck(auto);
  if (state.settings) state.settings.autoCheck = auto;
  const box = $('#autoCheck');
  if (box) box.checked = auto;
  syncUpdateControls();
});

$('#checkModeSeg').addEventListener('change', () => {});

document.querySelectorAll('input[name="updSource"]').forEach((el) => {
  el.addEventListener('change', async () => {
    const res = await window.api.setUpdateSource(el.value);
    if (state.settings) {
      state.settings.updateSource = res.updateSource;
      state.settings.updateChannel = res.updateChannel;
    }
    syncUpdateControls();
  });
});

const repoUrl = () => (state.settings && state.settings.repo) || 'https://github.com/neurotracee/screen-ledger';
// Gitee 是国内镜像：同一个版本、同一份代码，网络不通时给用户一个能打开的入口
const giteeUrl = () => (state.settings && state.settings.gitee) || 'https://gitee.com/bio234/screen-ledger';
$('#setRepo').addEventListener('click', () => window.api.openUrl(repoUrl()));
$('#setRepoGitee').addEventListener('click', () => window.api.openUrl(giteeUrl()));
$('#starGh').addEventListener('click', () => window.api.openUrl(repoUrl()));
$('#starGitee').addEventListener('click', () => window.api.openUrl(giteeUrl()));
$('#setDiff').addEventListener('click', () =>
  window.api.openUrl(`${repoUrl()}/blob/main/MODIFICATIONS.md`),
);

/* ---------------- 检查更新 ---------------- */

let lastUpdate = null;

function renderUpdate(res) {
  lastUpdate = res;
  const dlg = $('#updateDlg');
  $('#setDlg').classList.add('hidden');
  const title = $('#updTitle');
  const line = $('#updLine');
  const notes = $('#updNotes');
  const openBtn = $('#updOpen');
  const manualBtn = $('#updManual');
  const skipBtn = $('#updSkip');

  title.textContent = t('upd.title');
  notes.innerHTML = '';
  openBtn.classList.add('hidden');
  manualBtn.classList.add('hidden');
  skipBtn.classList.add('hidden');
  openBtn.disabled = false;
  openBtn.textContent = t('upd.download');

  if (!res) return;
  if (res.ok && res.hasUpdate) {
    title.textContent = t('upd.available', { ver: res.latest });
    const parts = [t('upd.current', { ver: res.current })];
    if (res.channel) parts.push(t('upd.channel', { channel: res.channel }));
    line.textContent = parts.join(' · ');
    if (res.notes && res.notes.length) {
      notes.innerHTML = `<b>${t('upd.notes')}</b><ul>${res.notes.map((n) => `<li>${n}</li>`).join('')}</ul>`;
    } else if (res.strong) {
      notes.innerHTML = `<p class="muted">${t('upd.strong')}</p>`;
    }
    // 自动更新只做原地覆盖，不换目录、不动用户数据
    notes.innerHTML += `<p class="muted upd-safe">${t('upd.installNote')}</p>`;
    openBtn.textContent = t('upd.install');
    openBtn.classList.remove('hidden');
    openBtn.dataset.url = res.url || res.releasesUrl || '';
    manualBtn.classList.remove('hidden');
    skipBtn.classList.remove('hidden');
  } else if (res.ok) {
    title.textContent = t('upd.latest', { ver: res.current });
    line.textContent = res.channel ? t('upd.channel', { channel: res.channel }) : '';
  } else if (res.error === 'no-asset') {
    title.textContent = t('upd.title');
    line.textContent = t('upd.noAsset');
    openBtn.textContent = t('upd.releases');
    openBtn.classList.remove('hidden');
    openBtn.dataset.url = res.url || res.releasesUrl || '';
  } else if (res.error === 'rate-limited') {
    title.textContent = t('upd.title');
    line.textContent = t('upd.limited', { code: 403 });
  } else {
    title.textContent = t('upd.title');
    line.textContent = t('upd.fail', { msg: res.detail || res.error || 'unknown' });
  }
  if (openBtn.classList.contains('hidden')) openBtn.textContent = t('upd.download');
  dlg.classList.remove('hidden');
}

function closeUpdate() {
  $('#updateDlg').classList.add('hidden');
}

$('#updClose').addEventListener('click', closeUpdate);
$('#updateDlg').addEventListener('click', (e) => {
  if (e.target.id === 'updateDlg') closeUpdate();
});

let updateBusy = false;
let installNote = '';

$('#updManual').addEventListener('click', () => {
  const url = (lastUpdate && (lastUpdate.url || lastUpdate.releasesUrl)) || '';
  if (url) window.api.openUrl(url);
});

$('#updOpen').addEventListener('click', async (e) => {
  const btn = e.currentTarget;
  // 没有可自动更新的新版本时（例如发布页还没有安装包），这个按钮只是打开发布页
  if (!lastUpdate || !lastUpdate.hasUpdate || !lastUpdate.urls || !lastUpdate.urls.length) {
    const url = btn.dataset.url || (lastUpdate && lastUpdate.releasesUrl);
    if (url) window.api.openUrl(url);
    return;
  }
  if (updateBusy) return;
  updateBusy = true;
  installNote = $('#updNotes').innerHTML;
  btn.disabled = true;
  btn.textContent = t('upd.downloading');
  const line = $('#updLine');
  line.textContent = t('upd.downloading');
  try {
    const res = await window.api.installUpdate({
      urls: lastUpdate.urls || [lastUpdate.url],
      version: lastUpdate.latest || '',
    });
    if (!res || !res.ok) {
      updateBusy = false;
      btn.disabled = false;
      btn.textContent = t('upd.install');
      const why = (res && (res.error || res.detail)) || 'unknown';
      line.textContent = t('upd.installFail', { msg: why });
    }
    // 成功时主进程会自己退出并重启，这里不用做什么
  } catch (err) {
    updateBusy = false;
    btn.disabled = false;
    btn.textContent = t('upd.install');
    line.textContent = t('upd.installFail', { msg: String((err && err.message) || err) });
  }
});

window.api.onUpdateProgress((p) => {
  if (!p) return;
  const line = $('#updLine');
  if (p.phase === 'download') {
    line.textContent = typeof p.pct === 'number' && p.pct > 0 ? t('upd.dlPct', { pct: p.pct }) : t('upd.downloading');
  } else if (p.phase === 'extract') {
    line.textContent = t('upd.extract');
  } else if (p.phase === 'apply') {
    line.textContent = t('upd.apply');
  } else if (p.phase === 'restarting') {
    line.textContent = t('upd.restarting');
  } else if (p.phase === 'error') {
    updateBusy = false;
    const btn = $('#updOpen');
    btn.disabled = false;
    btn.textContent = t('upd.install');
    line.textContent = t('upd.installFail', { msg: p.detail || p.error || 'unknown' });
  }
});

$('#updSkip').addEventListener('click', async () => {
  if (lastUpdate && lastUpdate.latest) await window.api.skipVersion(lastUpdate.latest);
  closeUpdate();
});

$('#autoCheck').addEventListener('change', (e) => {
  window.api.setAutoCheck(e.target.checked);
});

let checking = false;
$('#checkUpdate').addEventListener('click', async () => {
  if (checking) return;
  checking = true;
  const btn = $('#checkUpdate');
  btn.disabled = true;
  btn.textContent = t('side.checking');
  try {
    const res = await window.api.checkUpdate();
    renderUpdate(res);
  } finally {
    checking = false;
    btn.disabled = false;
    btn.textContent = t('side.check');
  }
});

window.api.onUpdateResult((res) => renderUpdate(res));

// 点通知回到面板：周报直接跳到本周，更新提示直接把检查结果摊开
window.api.onToastOpen(async (view) => {
  if (view === 'week') {
    switchView('week', 0);
    await refresh();
  } else if (view === 'update') {
    $('#checkUpdate').click();
  }
});

/* ---------------- 语言 ---------------- */

async function switchLang(lang, persist = true) {
  LANG = I18N.normalize(lang);
  applyStatic();
  renderScope();
  syncDrawerExclude();
  if (persist) await window.api.setLang(LANG);
  await refresh();
  if (lastUpdate) renderUpdate(lastUpdate);
}

$('#langSeg').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-lang]');
  if (!btn || btn.dataset.lang === LANG) return;
  switchLang(btn.dataset.lang);
});

window.api.onLangChanged((lang) => {
  if (I18N.normalize(lang) !== LANG) switchLang(lang, false);
});

/* ---------------- 视图切换 ---------------- */

function switchView(view, offset = 0) {
  state.view = view;
  state.weekOffset = offset;
  const recentCard = document.querySelector('#recentCard');
  if (recentCard) recentCard.classList.toggle('hidden', view !== 'day');
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  document.querySelectorAll('#metricSeg button').forEach((b) => b.classList.toggle('active', b.dataset.metric === state.metric));
}

async function refresh() {
  if (state.view === 'day') {
    const data = await window.api.refresh();
    renderDay(data);
  } else if (state.view === 'week') {
    const data = await window.api.week(state.weekOffset);
    renderWeek(data);
  } else {
    await renderHistory();
  }
}

document.querySelectorAll('.tab').forEach((btn) => {
  btn.addEventListener('click', async () => {
    switchView(btn.dataset.view, 0);
    await refresh();
  });
});

document.querySelectorAll('#metricSeg button').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.metric = btn.dataset.metric;
    document.querySelectorAll('#metricSeg button').forEach((b) => b.classList.toggle('active', b === btn));
    // 大数字与整页都跟着口径走，不只是排行榜
    if (state.view === 'day' && state.day) renderDay(state.day);
    else if (state.view === 'week' && state.week) renderWeek(state.week);
  });
});

$('#refresh').addEventListener('click', refresh);
$('#openData').addEventListener('click', () => window.api.openData());
$('#openRepo').addEventListener('click', () => window.api.openRepo());

window.api.onWeeklyReport((report) => {
  const banner = $('#banner');
  const trend = (p) =>
    p === null || p === undefined || !Number.isFinite(p)
      ? t('trend.none')
      : t(p >= 0 ? 'trend.up' : 'trend.down', { pct: Math.abs(p).toFixed(1) });
  // 先活跃输入、再前台（含挂机），两行都带比上周的涨跌
  banner.innerHTML = `<strong>${t('banner.title', { from: report.from, to: report.to })}</strong>
    <div class="banner-line">${t('banner.active', { act: fmt(report.act), trend: trend(report.deltaActPct) })}</div>
    <div class="banner-line">${t('banner.fore', { fg: fmt(report.fg), trend: trend(report.deltaFgPct) })}</div>`;
  banner.classList.remove('hidden');
});

(async function init() {
  const settings = await window.api.settings();
  state.settings = settings;
  scope = settings.scope || scope;
  LANG = I18N.normalize(settings.lang);
  applyStatic();
  renderScope();
  if (settings.version) $('#verText').textContent = t('side.version', { ver: settings.version });
  $('#autoCheck').checked = settings.autoCheck !== false;
  syncUpdateControls();

  const data = await window.api.day();
  renderDay(data);
  setInterval(() => {
    if (state.view === 'day') refresh();
  }, 15000);
})();
