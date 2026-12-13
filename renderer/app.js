const $ = (sel) => document.querySelector(sel);

const state = { view: 'day', metric: 'fg', weekOffset: 0, day: null, week: null };

const NAMES = {
  chrome: 'Chrome',
  msedge: 'Edge',
  firefox: 'Firefox',
  code: 'VS Code',
  explorer: '文件资源管理器',
  wechat: '微信',
  weixin: '微信',
  qq: 'QQ',
  douyin: '抖音',
  steam: 'Steam',
  spotify: 'Spotify',
  potplayermini64: 'PotPlayer',
  potplayermini: 'PotPlayer',
  windowsterminal: 'Windows 终端',
  powershell: 'PowerShell',
  pwsh: 'PowerShell',
  cmd: '命令提示符',
  notepad: '记事本',
  notion: 'Notion',
  obsidian: 'Obsidian',
  wps: 'WPS',
  winword: 'Word',
  excel: 'Excel',
  powerpnt: 'PowerPoint',
  telegram: 'Telegram',
  discord: 'Discord',
  bilibili: '哔哩哔哩',
};

const pretty = (p) => NAMES[p.toLowerCase()] || p.charAt(0).toUpperCase() + p.slice(1);

function fmt(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  if (sec < 60) return `${sec} 秒`;
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h === 0) return `${m} 分钟`;
  return `${h} 小时 ${String(m).padStart(2, '0')} 分`;
}

function fmtShort(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  if (h === 0) return `${m}m`;
  return `${h}h${String(m).padStart(2, '0')}`;
}

function deltaNode(pctValue, suffix = '') {
  if (pctValue === null || pctValue === undefined || !Number.isFinite(pctValue)) {
    return '<span class="flat">—</span>';
  }
  const up = pctValue >= 0.05;
  const down = pctValue <= -0.05;
  const cls = up ? 'up' : down ? 'down' : 'flat';
  const arrow = up ? '↑' : down ? '↓' : '→';
  return `<span class="${cls}">${arrow} ${Math.abs(pctValue).toFixed(1)}%${suffix}</span>`;
}

function weekdayCN(key) {
  const [y, m, d] = key.split('-').map(Number);
  return '周' + '日一二三四五六'[new Date(y, m - 1, d).getDay()];
}

function md(key) {
  const [, m, d] = key.split('-').map(Number);
  return `${m}月${d}日`;
}

/* ---------------- 今天 ---------------- */

function renderDay(data) {
  state.day = data;
  const isToday = data.isToday;
  $('#pageTitle').textContent = isToday ? '今天' : `${md(data.date)} ${weekdayCN(data.date)}`;
  $('#pageSub').textContent = isToday
    ? `${md(data.date)} ${weekdayCN(data.date)} · 每秒都在记，只算挂在前台的那个窗口`
    : `${md(data.date)} ${weekdayCN(data.date)} · 历史快照`;

  const activeShare = data.fg ? (data.act / data.fg) * 100 : 0;
  $('#kpis').innerHTML = `
    <div class="kpi accent">
      <div class="label">前台总时长</div>
      <div class="value">${fmt(data.fg)}</div>
      <div class="delta">${data.compareLabel} ${deltaNode(data.deltaFgPct)}</div>
    </div>
    <div class="kpi">
      <div class="label">活跃输入时长</div>
      <div class="value">${fmt(data.act)}</div>
      <div class="delta">${data.compareLabel} ${deltaNode(data.deltaActPct)}</div>
    </div>
    <div class="kpi">
      <div class="label">活跃占比</div>
      <div class="value">${activeShare.toFixed(0)}<small>%</small></div>
      <div class="delta flat">碰了键鼠 / 触屏的时间比例</div>
    </div>
    <div class="kpi">
      <div class="label">电脑醒着</div>
      <div class="value">${fmt(data.uptime)}</div>
      <div class="delta flat">含挂机与锁屏</div>
    </div>`;

  $('#chartTitle').textContent = '24 小时分布';
  const maxFg = Math.max(1800, ...data.hours.map((h) => h.fg));
  const hasData = data.hours.some((h) => h.fg > 0);
  $('#chart').className = 'chart';
  $('#chart').innerHTML = hasData
    ? data.hours
        .map((h) => {
          const outer = h.fg ? Math.max(2, (h.fg / maxFg) * 100) : 0;
          const inner = h.fg ? Math.max(2, (h.act / h.fg) * outer) : 0;
          const label = h.h % 3 === 0 ? `${h.h}:00` : '';
          return `<div class="bar-wrap" title="${h.h}:00 前台 ${fmt(h.fg)} / 活跃 ${fmt(h.act)}">
        <div class="bar" style="height:${outer}%"><div class="inner" style="height:${outer ? (inner / outer) * 100 : 0}%"></div></div>
        <span>${label}</span>
      </div>`;
        })
        .join('')
    : `<div class="empty" style="width:100%;align-self:center">这个小时段还没有记录，挂着跑一会儿就有了。</div>`;

  renderApps(data.apps);
}

/* ---------------- 本周 / 历史周 ---------------- */

function renderWeek(data) {
  state.week = data;
  const label = data.isCurrent ? '本周' : `${md(data.from)} — ${md(data.to)}`;
  $('#pageTitle').textContent = label;
  $('#pageSub').textContent = `${data.from} 至 ${data.to} · ${data.isCurrent ? '本周' : '已结束的一周'}`;

  const days = data.days.length ? data.days : [];
  const avg = days.length ? data.fg / days.length : 0;
  const maxDay = Math.max(1, ...days.map((d) => d.fg));

  $('#kpis').innerHTML = `
    <div class="kpi accent">
      <div class="label">本周前台总时长</div>
      <div class="value">${fmt(data.fg)}</div>
      <div class="delta">${data.compareLabel} ${deltaNode(data.deltaFgPct)}</div>
    </div>
    <div class="kpi">
      <div class="label">本周活跃输入</div>
      <div class="value">${fmt(data.act)}</div>
      <div class="delta">${data.compareLabel} ${deltaNode(data.deltaActPct)}</div>
    </div>
    <div class="kpi">
      <div class="label">日均前台</div>
      <div class="value">${fmt(avg)}</div>
      <div class="delta flat">按 ${days.length} 天计算</div>
    </div>
    <div class="kpi">
      <div class="label">相对上周变化</div>
      <div class="value">${data.deltaFgPct === null ? '—' : `${data.deltaFgPct >= 0 ? '+' : ''}${data.deltaFgPct.toFixed(1)}<small>%</small>`}</div>
      <div class="delta ${data.deltaFgPct >= 0 ? 'up' : 'down'}">${data.deltaFgSec === null ? '无上周数据' : `${data.deltaFgSec >= 0 ? '多' : '少'} ${fmt(Math.abs(data.deltaFgSec))}`}</div>
    </div>`;

  $('#chartTitle').textContent = '每天用时';
  $('#chart').style.display = 'block';
  $('#chart').className = 'chart-block';
  $('#chart').innerHTML =
    `<div style="display:flex;flex-direction:column;gap:10px">` +
    days
      .map((d) => {
        const w = (d.fg / maxDay) * 100;
        const a = d.fg ? (d.act / d.fg) * w : 0;
        return `<div class="wbar-row">
          <div class="day">${weekdayCN(d.date)} ${md(d.date)}</div>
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

  renderApps(data.apps, '上周同期');
}

/* ---------------- 整体历史 ---------------- */

async function renderHistory() {
  const weeks = (await window.api.history(10)).filter((w) => w.fg > 0);
  $('#pageTitle').textContent = '历史';
  $('#pageSub').textContent = '按周汇总，点一行看那一周的应用明细';
  $('#kpis').innerHTML = '';

  const max = Math.max(1, ...weeks.map((w) => w.fg));
  $('#chartTitle').textContent = '每周前台总时长';
  $('#chart').className = 'chart-block';
  $('#chart').innerHTML =
    `<div style="display:flex;flex-direction:column;gap:10px">` +
    weeks
      .map((w, i) => {
        const width = (w.fg / max) * 100;
        return `<div class="wbar-row" data-from="${w.from}" style="cursor:pointer">
          <div class="day" style="width:132px">${md(w.from).replace('月', '/').replace('日', '')} — ${md(w.to).replace('月', '/').replace('日', '')}</div>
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
    ? `<div class="empty">点上面的任意一周，就能看到那一周每个应用用了多久、比前一周涨跌多少。</div>`
    : `<div class="empty">还没有攒够数据。等记录满一周，这里会自动长出对比。</div>`;
  $('#appsHint').textContent = '';
}

/* ---------------- 应用列表 ---------------- */

function renderApps(rows, compareLabel = '较昨日同期') {
  const key = state.metric;
  const total = rows.reduce((s, r) => s + (key === 'fg' ? r.fg : r.act), 0) || 1;
  if (!rows.length) {
    $('#apps').innerHTML = `<div class="empty">还没有数据。保持程序运行几分钟，这里就会出现你正在用的应用。</div>`;
    return;
  }
  $('#apps').innerHTML = rows
    .map((r) => {
      const value = key === 'fg' ? r.fg : r.act;
      const share = (value / total) * 100;
      const delta = key === 'fg' ? r.deltaPct : r.deltaPct;
      return `<div class="app-row" data-proc="${r.p}">
        <div class="avatar">${pretty(r.p).slice(0, 1)}</div>
        <div class="app-name">${pretty(r.p)}</div>
        <div class="track"><i style="width:${share.toFixed(1)}%"></i></div>
        <div class="time">${fmt(value)}</div>
        <div class="share">${share.toFixed(1)}%</div>
        <div class="delta-cell">${deltaNode(delta)}</div>
      </div>`;
    })
    .join('');

  $('#apps').querySelectorAll('.app-row').forEach((row) => {
    row.addEventListener('click', () => openDrawer(row.dataset.proc));
  });
  $('#appsHint').textContent = `${compareLabel} · 点一行看历史`;
}

/* ---------------- 抽屉 ---------------- */

async function openDrawer(proc) {
  const detail = await window.api.appDetail(proc, 14);
  $('#drawerTitle').textContent = pretty(proc);
  $('#drawerSub').textContent = `近 14 天共 ${fmt(detail.total)} · 每天的涨跌按前一日算`;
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
      <thead><tr><th>日期</th><th>前台</th><th>活跃</th><th>较前一日</th></tr></thead>
      <tbody>
        ${detail.series
          .slice()
          .reverse()
          .map(
            (s) => `<tr>
              <td>${md(s.date)} ${weekdayCN(s.date)}</td>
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

/* ---------------- 视图切换 ---------------- */

function switchView(view, offset = 0) {
  state.view = view;
  state.weekOffset = offset;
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
    if (state.day && state.view === 'day') renderApps(state.day.apps);
    if (state.week && state.view === 'week') renderApps(state.week.apps, '上周同期');
  });
});

$('#refresh').addEventListener('click', refresh);
$('#openData').addEventListener('click', () => window.api.openData());
$('#openRepo').addEventListener('click', () => window.api.openRepo());

window.api.onWeeklyReport((report) => {
  const banner = $('#banner');
  const trend =
    report.deltaFgPct === null
      ? ''
      : `，较前一周${report.deltaFgPct >= 0 ? '上升' : '下降'} ${Math.abs(report.deltaFgPct).toFixed(1)}%`;
  banner.innerHTML = `<strong>上周报告：${report.from} — ${report.to}</strong><br/>前台共 ${fmt(report.fg)}，活跃 ${fmt(report.act)}${trend}`;
  banner.classList.remove('hidden');
});

(async function init() {
  const data = await window.api.day();
  renderDay(data);
  setInterval(() => {
    if (state.view === 'day') refresh();
  }, 15000);
})();
