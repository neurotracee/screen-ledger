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

function renderDay(data) {
  state.day = data;
  const isToday = data.isToday;
  $('#pageTitle').textContent = isToday ? t('day.today') : dateLabel(data.date);
  $('#pageSub').textContent = isToday
    ? t('day.subNow', { date: dateLabel(data.date) })
    : t('day.subPast', { date: dateLabel(data.date) });

  const activeShare = data.fg ? (data.act / data.fg) * 100 : 0;
  const cmp = compareLabel(data.compare);
  $('#kpis').innerHTML = `
    <div class="kpi accent">
      <div class="label">${t('kpi.fg')}</div>
      <div class="value">${fmt(data.fg)}</div>
      <div class="delta">${cmp} ${deltaNode(data.deltaFgPct)}</div>
    </div>
    <div class="kpi">
      <div class="label">${t('kpi.act')}</div>
      <div class="value">${fmt(data.act)}</div>
      <div class="delta">${cmp} ${deltaNode(data.deltaActPct)}</div>
    </div>
    <div class="kpi">
      <div class="label">${t('kpi.share')}</div>
      <div class="value">${activeShare.toFixed(0)}<small>%</small></div>
      <div class="delta flat">${t('kpi.shareHint')}</div>
    </div>
    <div class="kpi">
      <div class="label">${t('kpi.uptime')}</div>
      <div class="value">${fmt(data.uptime)}</div>
      <div class="delta flat">${t('kpi.uptimeHint')}</div>
    </div>`;

  $('#chartTitle').textContent = t('chart.hours');
  const maxFg = Math.max(1800, ...data.hours.map((h) => h.fg));
  const hasData = data.hours.some((h) => h.fg > 0);
  $('#chart').className = 'chart';
  $('#chart').style.display = '';
  $('#chart').innerHTML = hasData
    ? data.hours
        .map((h) => {
          const outer = h.fg ? Math.max(2, (h.fg / maxFg) * 100) : 0;
          const inner = h.fg ? Math.max(2, (h.act / h.fg) * outer) : 0;
          const label = h.h % 3 === 0 ? `${h.h}:00` : '';
          return `<div class="bar-wrap" title="${t('tt.bar', { h: h.h, fg: fmt(h.fg), act: fmt(h.act) })}">
        <div class="bar" style="height:${outer}%"><div class="inner" style="height:${outer ? (inner / outer) * 100 : 0}%"></div></div>
        <span>${label}</span>
      </div>`;
        })
        .join('')
    : `<div class="empty" style="width:100%;align-self:center">${t('chart.hoursEmpty')}</div>`;

  renderApps(data.apps, cmp);
  renderRecent();
}

/* ---------------- 本周 / 历史周 ---------------- */

function renderWeek(data) {
  state.week = data;
  const label = data.isCurrent ? t('week.thisTitle') : `${md(data.from)} — ${md(data.to)}`;
  $('#pageTitle').textContent = label;
  $('#pageSub').textContent = `${data.from} → ${data.to} · ${t(data.isCurrent ? 'week.this' : 'week.past')}`;

  const days = data.days.length ? data.days : [];
  const avg = days.length ? data.fg / days.length : 0;
  const maxDay = Math.max(1, ...days.map((d) => d.fg));

  $('#kpis').innerHTML = `
    <div class="kpi accent">
      <div class="label">${t('kpi.weekFg')}</div>
      <div class="value">${fmt(data.fg)}</div>
      <div class="delta">${compareLabel(data.compare)} ${deltaNode(data.deltaFgPct)}</div>
    </div>
    <div class="kpi">
      <div class="label">${t('kpi.weekAct')}</div>
      <div class="value">${fmt(data.act)}</div>
      <div class="delta">${compareLabel(data.compare)} ${deltaNode(data.deltaActPct)}</div>
    </div>
    <div class="kpi">
      <div class="label">${t('kpi.dayAvg')}</div>
      <div class="value">${fmt(avg)}</div>
      <div class="delta flat">${t('kpi.dayAvgHint', { n: days.length })}</div>
    </div>
    <div class="kpi">
      <div class="label">${t('kpi.vsPrevWeek')}</div>
      <div class="value">${data.deltaFgPct === null ? t('trend.none') : `${data.deltaFgPct >= 0 ? '+' : ''}${data.deltaFgPct.toFixed(1)}<small>%</small>`}</div>
      <div class="delta ${data.deltaFgPct >= 0 ? 'up' : 'down'}">${data.deltaFgSec === null ? t('kpi.noPrev') : `${t(data.deltaFgSec >= 0 ? 'kpi.changeMore' : 'kpi.changeLess')} ${fmt(Math.abs(data.deltaFgSec))}`}</div>
    </div>`;

  $('#chartTitle').textContent = t('chart.perDay');
  $('#chart').style.display = 'block';
  $('#chart').className = 'chart-block';
  $('#chart').innerHTML =
    `<div style="display:flex;flex-direction:column;gap:10px">` +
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
}

/* ---------------- 整体历史 ---------------- */

async function renderHistory() {
  const weeks = (await window.api.history(10)).filter((w) => w.fg > 0);
  $('#pageTitle').textContent = t('hist.title');
  $('#pageSub').textContent = t('hist.sub');
  $('#kpis').innerHTML = '';

  const max = Math.max(1, ...weeks.map((w) => w.fg));
  $('#chartTitle').textContent = t('chart.weekly');
  $('#chart').style.display = 'block';
  $('#chart').className = 'chart-block';
  $('#chart').innerHTML =
    `<div style="display:flex;flex-direction:column;gap:10px">` +
    weeks
      .map((w) => {
        const width = (w.fg / max) * 100;
        return `<div class="wbar-row" data-from="${w.from}" style="cursor:pointer">
          <div class="day" style="width:132px">${mdShort(w.from)} — ${mdShort(w.to)}</div>
          <div class="wbar-track"><div class="wbar-fill" style="width:${width}%"></div></div>
          <div class="num">${fmtShort(w.fg)}</div>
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

  $('#apps').innerHTML = weeks.length
    ? `<div class="empty">${t('hist.hint')}</div>`
    : `<div class="empty">${t('hist.empty')}</div>`;
  $('#appsHint').textContent = '';
}

/* ---------------- 应用列表 ---------------- */

const PALETTE = ['#6c5ce7', '#4f8dff', '#22b8a6', '#f5a623', '#ef5b7f', '#8b5cf6'];
let iconMap = {};

async function loadIcons(rows) {
  try {
    // 带上采集流水里的 exe 路径，主进程直接拿它解图标，不用满系统反查
    iconMap =
      (await window.api.appIcons(rows.slice(0, 12).map((r) => ({ p: r.p, exe: r.exe || null }))) ||
        {});
  } catch {
    iconMap = {};
  }
}

// 拿不到图标时才用的首字母兜底：按名字散列出一个柔和底色，一眼能区分不同应用
function letterAvatar(name) {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) % 360;
  const txt = pretty(name).slice(0, 1).toUpperCase();
  return `<span class="letter" style="--h:${h}">${txt}</span>`;
}

function renderDonut(rows, key) {
  const el = $('#donut');
  const total = rows.reduce((s, r) => s + (key === 'fg' ? r.fg : r.act), 0);
  if (!total) {
    el.innerHTML = '';
    return;
  }
  const top = rows.slice(0, 5);
  const segs = top.map((r, i) => ({
    label: pretty(r.p),
    v: key === 'fg' ? r.fg : r.act,
    c: PALETTE[i % PALETTE.length],
  }));
  const rest = total - segs.reduce((s, x) => s + x.v, 0);
  if (rest > 1) segs.push({ label: t('apps.other'), v: rest, c: '#c9cede' });

  const R = 54;
  const C = 2 * Math.PI * R;
  let off = 0;
  const arcs = segs
    .map((s) => {
      const len = (s.v / total) * C;
      const arc = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${s.c}" stroke-width="17"
        stroke-dasharray="${len.toFixed(2)} ${(C - len).toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}"
        transform="rotate(-90 70 70)"></circle>`;
      off += len;
      return arc;
    })
    .join('');

  el.innerHTML = `
    <svg viewBox="0 0 140 140" width="158" height="158" class="donut">
      ${arcs}
      <text x="70" y="66" text-anchor="middle" class="dn-v">${fmtShort(total)}</text>
      <text x="70" y="84" text-anchor="middle" class="dn-l">${t(key === 'fg' ? 'donut.fg' : 'donut.act')}</text>
    </svg>
    <div class="dlegend">
      ${segs
        .map((s) => `<span><i style="background:${s.c}"></i>${s.label}<b>${((s.v / total) * 100).toFixed(0)}%</b></span>`)
        .join('')}
    </div>`;
}

let appsSeq = 0;

async function renderApps(rows, compare = '') {
  const seq = ++appsSeq; // 图标是异步取的，慢一步的旧渲染不许覆盖新数据
  const key = state.metric;
  const total = rows.reduce((s, r) => s + (key === 'fg' ? r.fg : r.act), 0) || 1;
  if (!rows.length) {
    $('#apps').innerHTML = `<div class="empty">${t('apps.empty')}</div>`;
    $('#donut').innerHTML = '';
    return;
  }
  await loadIcons(rows);
  if (seq !== appsSeq) return;

  $('#apps').innerHTML = rows
    .map((r, i) => {
      const value = key === 'fg' ? r.fg : r.act;
      const share = (value / total) * 100;
      const delta = key === 'fg' ? r.deltaPct : r.actDeltaPct;
      const icon = iconMap[r.p];
      const avatar = icon
        ? `<img class="ico" src="${icon}" alt="" draggable="false">`
        : letterAvatar(r.p);
      const color = PALETTE[i % PALETTE.length];
      return `<div class="app-row" data-proc="${r.p}"
          title="${t('tt.app', { name: pretty(r.p), fg: fmt(r.fg), act: fmt(r.act), share: share.toFixed(1) })}">
        <div class="avatar">${avatar}</div>
        <div class="app-name">${pretty(r.p)}</div>
        <div class="track"><i style="width:${share.toFixed(1)}%;background:${color}"></i></div>
        <div class="time">${fmt(value)}</div>
        <div class="share">${share.toFixed(1)}%</div>
        <div class="delta-cell">${deltaNode(delta)}</div>
      </div>`;
    })
    .join('');

  renderDonut(rows, key);

  $('#apps').querySelectorAll('.app-row').forEach((row) => {
    row.addEventListener('click', () => openDrawer(row.dataset.proc));
  });
  $('#appsHint').textContent = compare
    ? t('apps.hintWith', { compare })
    : t('apps.hint');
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
  const skipBtn = $('#updSkip');

  title.textContent = t('upd.title');
  notes.innerHTML = '';
  openBtn.classList.add('hidden');
  skipBtn.classList.add('hidden');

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
    openBtn.classList.remove('hidden');
    openBtn.dataset.url = res.url || res.releasesUrl || '';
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

$('#updOpen').addEventListener('click', (e) => {
  const url = e.currentTarget.dataset.url || (lastUpdate && lastUpdate.releasesUrl);
  if (url) window.api.openUrl(url);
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
  document.querySelectorAll('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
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

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', async () => {
    switchView(btn.dataset.view, 0);
    await refresh();
  });
});

document.querySelectorAll('#metricSeg button').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.metric = btn.dataset.metric;
    document.querySelectorAll('#metricSeg button').forEach((b) => b.classList.toggle('active', b === btn));
    if (state.day && state.view === 'day') renderApps(state.day.apps, compareLabel(state.day.compare));
    if (state.week && state.view === 'week') renderApps(state.week.apps, t('cmp.lastWeek'));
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
