/*
 * 中英文案表（简体中文 / English）。
 * 主进程 require('./i18n')，渲染进程用 <script src="i18n.js"> 直接拿到 window.I18N。
 * 两边共用同一份文案，避免托盘和界面各说一套。
 *
 * 复用参考：PDF 隐私打码工具用 _L(zh, en) + 一张中文→英文的 DICT 表，
 * 界面切语言时整页重译；这里沿用同一套思路，只是键名改成语义键，便于占位符。
 */
(function () {
  const ZH = {
    'app.name': '屏幕时间账本',
    'app.tagline': '只记账，不上云',
    'app.title': '屏幕时间账本',

    'nav.today': '今天',
    'nav.todaySub': '24 小时',
    'nav.week': '本周',
    'nav.weekSub': '周一至今',
    'nav.history': '历史',
    'nav.historySub': '每周对比',

    'side.openData': '打开数据目录',
    'side.settings': '统计设置',
    'side.hint1': '每 5 秒记录一次前台窗口',
    'side.hint2': '空闲超过 15 秒不计入「活跃」',
    'side.repo': '开源仓库 · GPL-3.0',
    'side.credit1': '指导作者：项目创作时为初中生',
    'side.credit2': '豆包工作任务 × DeepSeek-V4.1-Flash',
    'side.check': '检查更新',
    'side.checking': '正在检查…',
    'side.version': 'v{ver}',
    'side.lang': '界面语言',

    'metric.fg': '前台口径',
    'metric.act': '活跃输入',
    'action.refresh': '刷新',

    'day.today': '今天',
    'day.subNow': '{date} · 每 5 秒记一次，只算挂在前台的窗口',
    'day.subPast': '{date} · 历史快照',
    'day.past': '历史快照',

    'kpi.fg': '前台总时长',
    'kpi.act': '活跃输入时长',
    'kpi.share': '活跃占比',
    'kpi.shareHint': '碰了键鼠 / 触屏的时间比例',
    'kpi.uptime': '电脑醒着',
    'kpi.uptimeHint': '含挂机与锁屏',
    'kpi.weekFg': '本周前台总时长',
    'kpi.weekAct': '本周活跃输入',
    'kpi.dayAvg': '日均前台',
    'kpi.dayAvgHint': '按 {n} 天计算',
    'kpi.vsPrevWeek': '相对上周变化',
    'kpi.noPrev': '无上周数据',
    'kpi.changeMore': '多',
    'kpi.changeLess': '少',

    'chart.hours': '24 小时分布',
    'chart.hoursEmpty': '这个小时段还没有记录，挂着跑一会儿就有了。',
    'chart.perDay': '每天用时',
    'chart.weekly': '每周前台总时长',
    'chart.fg': '前台',
    'chart.act': '活跃输入',

    'legend.fg': '前台',
    'legend.act': '活跃输入',

    'recent.title': '最近 7 天',
    'recent.sub': '浅色前台 · 橙色活跃，点一天看当天详情',

    'apps.title': '应用占用',
    'apps.hint': '点一行看历史',
    'apps.hintWith': '{compare} · 点一行看历史',
    'apps.empty': '还没有数据。保持程序运行几分钟，这里就会出现你正在用的应用。',
    'apps.other': '其他',

    'donut.fg': '前台总计',
    'donut.act': '活跃总计',

    'cmp.yesterday': '较昨日同期',
    'cmp.lastWeek': '较上周同期',
    'cmp.vsDate': '较 {date}',

    'week.this': '本周',
    'week.thisTitle': '本周',
    'week.past': '已结束的一周',

    'hist.title': '历史',
    'hist.sub': '按周汇总，点一行看那一周的应用明细',
    'hist.weeks': '已记录',
    'hist.peak': '单周最高',
    'hist.latest': '最近一周',
    'hero.h': '小时',
    'hero.m': '分',
    'hero.min': '分钟',
    'hist.hint': '点上面的任意一周，就能看到那一周每个应用用了多久、比前一周涨跌多少。',
    'hist.delta': '较上周',
    'hist.empty': '还没有攒够数据。等记录满一周，这里会自动长出对比。',

    'drawer.close': '关闭',
    'drawer.exclude': '不统计这个应用',
    'drawer.include': '恢复统计',
    'drawer.excluded': '这个应用当前不计入汇总',
    'drawer.total': '近 14 天共 {dur} · 每天的涨跌按前一日算',
    'drawer.date': '日期',
    'drawer.fg': '前台',
    'drawer.act': '活跃',
    'drawer.delta': '较前一日',

    'banner.title': '上周报告：{from} — {to}',
    'banner.active': '活跃输入 {act} · 较上周 {trend}',
    'banner.fore': '前台 {fg}（含挂机）· 较上周 {trend}',
    'banner.body': '前台共 {fg}，活跃 {act}{trend}',
    'banner.up': '，较前一周上升 {pct}%',
    'banner.down': '，较前一周下降 {pct}%',

    'trend.up': '↑ {pct}%',
    'trend.down': '↓ {pct}%',
    'trend.none': '无记录',

    'tt.bar': '{h}:00 前台 {fg} / 活跃 {act}',
    'tt.recent': '{date} 前台 {fg} / 活跃 {act}',
    'tt.app': '{name}｜前台 {fg}｜活跃 {act}｜占 {share}%',

    'dur.sec': '{n} 秒',
    'dur.min': '{n} 分钟',
    'dur.hm': '{h} 小时 {m} 分',

    'upd.title': '检查更新',
    'upd.checking': '正在检查…',
    'upd.latest': '已经是最新版本 {ver}',
    'upd.available': '发现新版本 {ver}',
    'upd.current': '当前版本 {ver}',
    'upd.notes': '更新内容',
    'upd.install': '立即更新',
    'upd.manual': '手动下载',
    'upd.dlPct': '正在下载 {pct}%…',
    'upd.downloading': '正在下载…',
    'upd.extract': '正在解压并校验…',
    'upd.apply': '正在替换程序文件，马上自动重启…',
    'upd.restarting': '正在重启…',
    'upd.installFail': '自动更新失败：{msg}。可以点「手动下载」。',
    'upd.installNote': '原地覆盖程序文件，不会动你的记录（在 %APPDATA% 里），快捷方式也不用重做。',    'upd.download': '打开下载页',
    'upd.releases': '打开发布页',
    'upd.close': '关闭',
    'upd.fail': '检查失败：{msg}',
    'upd.noAsset': '发布页还没有 Windows 安装包，可以先去看一眼。',
    'upd.limited': '接口限流（HTTP {code}），过一会儿再试。',
    'upd.skip': '这个版本先不提醒',
    'upd.autoCheck': '启动时自动检查更新',
    'upd.channel': '来源：{channel}',
    'upd.strong': '强烈建议更新',

    'set.title': '设置',
    'set.done': '完成',
    'set.lang': '界面语言',
    'set.langNote': '切换后日期、星期、时长写法一起换，托盘菜单也跟着换。',
    'set.scope': '统计范围',
    'set.update': '更新',
    'set.auto': '启动时自动检查更新',
    'set.autoNote': '关掉之后，只有你手动点「检查更新」才会联网。',
    'set.data': '数据',
    'set.dataNote': '一天一个 JSON，删掉目录即清零；数据不上传。',
    'set.about': '关于',
    'set.repoLabel': '原项目地址',
    'set.repoNote': '两个仓库同一份代码、同一版本号，Star 各算各的。顺手就点，不点也一样免费、功能不缺。',
    'set.starGh': '⭐ GitHub Star',
    'set.starGitee': '⭐ Gitee Star',
    'set.starNote': '两个仓库的 Star 是分开算的。用得顺手的话，两边各点一次就是最大的支持，不点也一样免费、功能不缺。',
    'set.diff': '与原版的差异：保留 / 删除 / 新增',
    'set.diffNote': '逐版更新说明见 Releases，这里只列结构性差异。',
    'set.checkMode': '更新检查方式',
    'set.modeAuto': '自动检查（启动时）',
    'set.modeManual': '手动检查',
    'set.modeNote': '自动：启动时后台静默查一次，没网就不响。手动：点「检查更新」才联网。',
    'set.source': '更新源',
    'set.srcGitee': 'Gitee（建议中国大陆用户）',
    'set.srcGithub': 'GitHub（海外用户）',
    'set.sourceNote': '默认 Gitee（系统语言非中文且不在东八区时默认 GitHub）。选中的源连不上会自动换另一个。',
    'set.thanks': '赞赏',
    'set.thanksNote': '如果有帮助，可以请我喝杯奶茶。完全自愿，不打赏也一样免费、功能不缺。',
    'set.sub': '原始流水一条不少，这里只是决定哪些进程不进汇总。',
    'set.sys': '排除系统组件',
    'set.sysNote': '桌面壳、输入法框架、搜索与开始菜单这些进程，一直前台但不算在用软件。',
    'set.builtin': '排除 Windows 自带应用',
    'set.builtinNote': '资源管理器、Windows 终端、记事本这类自带应用，嫌占榜就勾上。',
    'set.manual': '手动排除',
    'set.manualNote': '在应用抽屉里点「不统计这个应用」就会加到这里，点 × 恢复统计。',
    'set.empty': '还没有手动排除的应用。',
    'set.off': '开关关掉时，这一组照常计入统计。',

    'tray.open': '打开面板',    'tray.autostart': '开机自动启动',
    'tray.data': '数据目录',
    'tray.lang': '界面语言',
    'tray.check': '检查更新…',
    'tray.about': '关于 · 开源仓库',
    'tray.quit': '退出',

    'notify.weeklyTitle': '上周屏幕时间报告已生成',
    'notify.weeklyActive': '活跃输入 {act} · 较上周 {trend}',
    'notify.weeklyForeground': '前台 {fg}（含挂机）· 较上周 {trend}',
    'notify.weeklyBody': '{from} 至 {to}：前台共 {fg}{trend}',
    'notify.updateTitle': '有新版本 {ver}',
    'notify.updateBody': '当前版本 {cur} · 点托盘菜单「检查更新…」查看',

    'about.title': '屏幕时间账本 · Screen Ledger',
    'about.author': '指导作者：项目创作时为初中生',
    'about.agent': '由 豆包工作任务 × DeepSeek-V4.1-Flash 开发',
    'about.agentNote': '（DeepSeek-V4.1-Flash 为豆包平台官方支持的第三方模型，非豆包自研）',
    'about.license': '开源协议：GPL-3.0  {repo}',
  };

  const EN = {
    'app.name': 'Screen Ledger',
    'app.tagline': 'Logs only. Never uploads.',
    'app.title': 'Screen Ledger',

    'nav.today': 'Today',
    'nav.todaySub': '24 hours',
    'nav.week': 'This week',
    'nav.weekSub': 'Mon to now',
    'nav.history': 'History',
    'nav.historySub': 'Week by week',

    'side.openData': 'Open data folder',
    'side.settings': 'Tracking scope',
    'side.hint1': 'Foreground window sampled every 5 s',
    'side.hint2': 'Counts active only if idle < 15 s',
    'side.repo': 'Source code · GPL-3.0',
    'side.credit1': 'Guided by a junior-high student',
    'side.credit2': 'Doubao Work Task × DeepSeek-V4.1-Flash',
    'side.check': 'Check for updates',
    'side.checking': 'Checking…',
    'side.version': 'v{ver}',
    'side.lang': 'Language',

    'metric.fg': 'Foreground',
    'metric.act': 'Active input',
    'action.refresh': 'Refresh',

    'day.today': 'Today',
    'day.subNow': '{date} · sampled every 5 s, foreground window only',
    'day.subPast': '{date} · archived snapshot',
    'day.past': 'Archived snapshot',

    'kpi.fg': 'Foreground time',
    'kpi.act': 'Active input',
    'kpi.share': 'Active share',
    'kpi.shareHint': 'Time with keyboard, mouse or touch',
    'kpi.uptime': 'Computer awake',
    'kpi.uptimeHint': 'Includes idle and lock screen',
    'kpi.weekFg': 'Foreground this week',
    'kpi.weekAct': 'Active input this week',
    'kpi.dayAvg': 'Daily average',
    'kpi.dayAvgHint': 'Over {n} days',
    'kpi.vsPrevWeek': 'Change vs last week',
    'kpi.noPrev': 'No data last week',
    'kpi.changeMore': 'up',
    'kpi.changeLess': 'down',

    'chart.hours': '24-hour breakdown',
    'chart.hoursEmpty': 'Nothing recorded this hour yet — leave it running a while.',
    'chart.perDay': 'Time per day',
    'chart.weekly': 'Foreground per week',
    'chart.fg': 'Foreground',
    'chart.act': 'Active',

    'legend.fg': 'Foreground',
    'legend.act': 'Active input',

    'recent.title': 'Last 7 days',
    'recent.sub': 'Pale = foreground, orange = active. Click a day for details',

    'apps.title': 'Apps',
    'apps.hint': 'Click a row for history',
    'apps.hintWith': '{compare} · click a row for history',
    'apps.empty': 'No data yet. Keep it running a few minutes and the apps you use show up here.',
    'apps.other': 'Other',

    'donut.fg': 'Foreground total',
    'donut.act': 'Active total',

    'cmp.yesterday': 'vs same time yesterday',
    'cmp.lastWeek': 'vs same time last week',
    'cmp.vsDate': 'vs {date}',

    'week.this': 'this week',
    'week.thisTitle': 'This week',
    'week.past': 'a finished week',

    'hist.title': 'History',
    'hist.sub': 'Week by week. Click a row for that week’s apps',
    'hist.weeks': 'Weeks',
    'hist.peak': 'Best week',
    'hist.latest': 'Latest week',
    'hero.h': 'h',
    'hero.m': 'm',
    'hero.min': 'min',
    'hist.hint': 'Click any week above to see per-app time and the change against the week before.',
    'hist.delta': 'vs last week',
    'hist.empty': 'Not enough data yet. Once a full week is recorded, comparisons appear here.',

    'drawer.close': 'Close',
    'drawer.exclude': 'Exclude this app',
    'drawer.include': 'Count it again',
    'drawer.excluded': 'This app is currently left out of the totals',
    'drawer.total': '{dur} over the last 14 days · daily change vs the day before',
    'drawer.date': 'Date',
    'drawer.fg': 'Foreground',
    'drawer.act': 'Active',
    'drawer.delta': 'vs prev day',

    'banner.title': 'Last week’s report: {from} — {to}',
    'banner.active': 'Active input {act} · {trend} vs last week',
    'banner.fore': 'Foreground {fg} (incl. idle) · {trend} vs last week',
    'banner.body': 'Foreground {fg}, active {act}{trend}',
    'banner.up': ', up {pct}% vs the week before',
    'banner.down': ', down {pct}% vs the week before',

    'trend.up': '↑ {pct}%',
    'trend.down': '↓ {pct}%',
    'trend.none': 'no record',

    'tt.bar': '{h}:00 foreground {fg} / active {act}',
    'tt.recent': '{date} foreground {fg} / active {act}',
    'tt.app': '{name} | foreground {fg} | active {act} | {share}%',

    'dur.sec': '{n}s',
    'dur.min': '{n} min',
    'dur.hm': '{h} h {m} m',

    'upd.title': 'Check for updates',
    'upd.checking': 'Checking…',
    'upd.latest': 'You are on the latest version {ver}',
    'upd.available': 'New version {ver} is available',
    'upd.current': 'Current version {ver}',
    'upd.notes': 'What’s new',
    'upd.install': 'Update now',
    'upd.manual': 'Download manually',
    'upd.dlPct': 'Downloading {pct}%…',
    'upd.downloading': 'Downloading…',
    'upd.extract': 'Extracting and checking…',
    'upd.apply': 'Replacing program files — restarting shortly…',
    'upd.restarting': 'Restarting…',
    'upd.installFail': 'Automatic update failed: {msg}. You can download it manually.',
    'upd.installNote': 'Overwrites program files in place; your records (in %APPDATA%) are untouched and shortcuts keep working.',    'upd.download': 'Open download page',
    'upd.releases': 'Open releases page',
    'upd.close': 'Close',
    'upd.fail': 'Check failed: {msg}',
    'upd.noAsset': 'No Windows build is published yet — have a look at the releases page.',
    'upd.limited': 'API rate limited (HTTP {code}) — try again later.',
    'upd.skip': 'Skip this version',
    'upd.autoCheck': 'Check for updates at launch',
    'upd.channel': 'via {channel}',
    'upd.strong': 'Strongly recommended',

    'set.title': 'Settings',
    'set.done': 'Done',
    'set.lang': 'Interface language',
    'set.langNote': 'Switching also changes dates, weekday names and duration wording, including the tray menu.',
    'set.scope': 'Tracking scope',
    'set.update': 'Updates',
    'set.auto': 'Check for updates at launch',
    'set.autoNote': 'When off, nothing goes online until you press Check now.',
    'set.data': 'Data',
    'set.dataNote': 'One JSON per day; delete the folder to start over. Nothing is uploaded.',
    'set.about': 'About',
    'set.repoLabel': 'Original project',
    'set.repoNote': 'Same code, same version in both repositories; stars count separately. Click whichever you like — nothing is locked behind it.',
    'set.starGh': '⭐ GitHub Star',
    'set.starGitee': '⭐ Gitee Star',
    'set.starNote': 'GitHub and Gitee count stars separately. If the app earns a place on your desktop, one click on each is the biggest help — and nothing is locked behind it either way.',
    'set.diff': 'Differences from the original: kept / removed / added',
    'set.diffNote': 'Version-by-version notes live in Releases; this file lists structural differences only.',
    'set.checkMode': 'How updates are checked',
    'set.modeAuto': 'Automatic (at launch)',
    'set.modeManual': 'Manual',
    'set.modeNote': 'Automatic: one quiet check at launch, silent when offline. Manual: nothing goes online until you press Check now.',
    'set.source': 'Update source',
    'set.srcGitee': 'Gitee (recommended in mainland China)',
    'set.srcGithub': 'GitHub (outside mainland China)',
    'set.sourceNote': 'Gitee by default (GitHub when the system language is not Chinese and the zone is outside UTC+8). Unreachable sources fall back to the other one.',
    'set.thanks': 'Support the project',
    'set.thanksNote': 'If this helped, you can buy me a cup of milk tea. Entirely optional — nothing is locked behind it.',
    'set.sub': 'Every sample is still recorded — these switches only decide what counts in the totals.',
    'set.sys': 'Exclude system components',
    'set.sysNote': 'Shell, input framework, search and Start menu stay in the foreground without being an app you are using.',
    'set.builtin': 'Exclude Windows built-in apps',
    'set.builtinNote': 'File Explorer, Windows Terminal and Notepad — tick this if they clutter the list.',
    'set.manual': 'Excluded one by one',
    'set.manualNote': 'Use “Exclude this app” in the app drawer; press × to count it again.',
    'set.empty': 'No manually excluded apps yet.',
    'set.off': 'With the switch off, this group counts as usual.',

    'tray.open': 'Open dashboard',
    'tray.autostart': 'Start with Windows',
    'tray.data': 'Data folder',
    'tray.lang': 'Language',
    'tray.check': 'Check for updates…',
    'tray.about': 'About · source code',
    'tray.quit': 'Quit',

    'notify.weeklyTitle': 'Last week’s screen-time report is ready',
    'notify.weeklyActive': 'Active input {act} · {trend} vs last week',
    'notify.weeklyForeground': 'Foreground {fg} (incl. idle) · {trend} vs last week',
    'notify.weeklyBody': '{from} to {to}: {fg} of foreground time{trend}',
    'notify.updateTitle': 'Version {ver} is out',
    'notify.updateBody': 'You are on {cur} · see “Check for updates…” in the tray menu',

    'about.title': 'Screen Ledger',
    'about.author': 'Guided by a junior-high student at project start',
    'about.agent': 'Built by Doubao Work Task × DeepSeek-V4.1-Flash',
    'about.agentNote': '(DeepSeek-V4.1-Flash is a third-party model officially supported by Doubao, not built by Doubao)',
    'about.license': 'License: GPL-3.0  {repo}',
  };

  const DICT = { zh: ZH, en: EN };
  const LANGS = ['zh', 'en'];

  function normalize(lang) {
    return String(lang || '').toLowerCase().startsWith('en') ? 'en' : 'zh';
  }

  /** 系统语言 → 界面语言。取不到时按中文处理（与 PDF 工具一致，国内用户优先）。 */
  function fromLocale(locale) {
    const s = String(locale || '').toLowerCase();
    if (!s) return 'zh';
    return s.startsWith('en') ? 'en' : 'zh';
  }

  function t(lang, key, vars) {
    const table = DICT[normalize(lang)] || ZH;
    let out = table[key] !== undefined ? table[key] : ZH[key] !== undefined ? ZH[key] : key;
    if (vars && typeof out === 'string') {
      out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
    }
    return out;
  }

  const api = { DICT, LANGS, normalize, fromLocale, t };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.I18N = api;
})();
