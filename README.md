<a id="top-zh"></a>

<p align="center">
  <b>简体中文</b> · <a href="#english">English</a>
</p>

<p align="center">
  <b>主仓库 GitHub</b> · <a href="https://github.com/neurotracee/screen-ledger">neurotracee/screen-ledger</a> <sub>创建于 2026/12/13（北京时间 21:09）</sub><br>
  <b>国内镜像 Gitee</b> · <a href="https://gitee.com/bio234/screen-ledger">bio234/screen-ledger</a> <sub>创建于 2026/12/14（北京时间 15:26）</sub><br>
  <b>官网</b> · <a href="https://neurotracee.github.io/screen-ledger/">neurotracee.github.io/screen-ledger</a><br>
  <sub>两个仓库同一份代码、同一版本号、同步发布。在 GitHub 看这一页的，下载慢就走 <a href="https://gitee.com/bio234/screen-ledger">Gitee 镜像</a>；在 Gitee 看这一页的，历代版本与完整 Release 记录在 <a href="https://github.com/neurotracee/screen-ledger/releases">GitHub Releases</a>。</sub>
</p>

<p align="center">
  <img src="docs/img/hero-zh.png" width="100%" alt="屏幕时间账本主视觉：左边是标题与一句定位，右边是带窗口外壳的本周面板，左下角是小字说明">
</p>

<p align="center">
  <sub>Windows 桌面 · 只统计前台窗口 · 中英双语 · 前台与活跃两套口径 · 不联网也能用</sub>
</p>

<h3 align="center">只记前台 · 双口径计时 · 全程离线</h3>

<p align="center">
  <b>核心口径：只算挂在前台的那个窗口。</b> 最小化的、缩到托盘的、被别的窗口盖住的，一律不计时——这跟手机上「屏幕使用时间」的算法是一回事，只是搬到了 Windows。<br>
  <b>两种数字并排看。</b> 前台时长告诉你「挂着多久」，活跃输入时长告诉你「真正在碰它多久」；两套百分比、两套排行，同一张表里切换。
</p>

<p align="center">
  <a href="LICENSE"><img alt="许可证 GPL-3.0" src="https://img.shields.io/badge/%E8%AE%B8%E5%8F%AF%E8%AF%81-GPL--3.0-2563EB?style=flat-square&labelColor=1E293B"></a>
  <a href="https://github.com/neurotracee/screen-ledger"><img alt="平台 Windows 10 / 11" src="https://img.shields.io/badge/%E5%B9%B3%E5%8F%B0-Windows%2010%20%7C%2011-2563EB?style=flat-square&labelColor=1E293B"></a>
  <a href="https://www.electronjs.org/"><img alt="Electron 33" src="https://img.shields.io/badge/Electron-33-2563EB?style=flat-square&logo=electron&logoColor=white&labelColor=1E293B"></a>
  <a href="package.json"><img alt="Node 18+" src="https://img.shields.io/badge/Node-18%2B-2563EB?style=flat-square&logo=nodedotjs&logoColor=white&labelColor=1E293B"></a>
  <a href="#隐私说明"><img alt="默认不联网 不上传" src="https://img.shields.io/badge/%E8%BF%90%E8%A1%8C-%E4%B8%8D%E8%81%94%E7%BD%91%E4%B9%9F%E8%83%BD%E7%94%A8%20%C2%B7%20%E4%B8%8D%E4%B8%8A%E4%BC%A0-16A34A?style=flat-square&labelColor=1E293B"></a>
</p>

---

Windows 没有手机那种「屏幕使用时间」面板，这个程序补上：开机后常驻托盘，每 5 秒记录一次前台窗口，按应用累计成日、周账目。

默认离线。只有「检查更新」会联网读一次 GitHub 的公开版本号，不需要账号，也不上传数据。记录保存在本机的 JSON 文件里，删掉数据目录即清零。

界面提供完整的中英两套文案，顶栏齿轮里的「界面语言」或托盘菜单都能随时切换，日期与时长写法随之调整，默认跟随系统语言。

应用榜显示系统识别的真实图标。长期驻留的系统壳程序与 Windows 内置应用默认不计入统计，可在设置里的「统计范围」调整，单个应用也能单独排除；原始采样照旧保留，开关恢复后统计随之回来。

每周一、每月 1 日、每季度结束后首日、每年 1 月 1 日会生成对应周期的报告，对比时采用「有效开机日均」，没有可对比的历史数据会明确写「无有效对比数据」，不会拿空白天数硬算。每天和每个周期还会汇总 CPU（中央处理器）、GPU（图形处理器）、内存占用百分比、估算功率与消耗电量（mAh，毫安时），以及上传 / 下载流量（默认按整机统计，首次提示后可在设置里改写口径并切换分应用）；点通知或横幅可回到报告或应用视图，并下钻到单个应用近两周的曲线。

---

## 界面

截图取自程序真实渲染，屏幕里的像素没有改动。图中数据为演示用的合成样本，不是作者的真实使用记录。

<br>
<h3 align="center">今天：一个大数字，一张 24 小时图，外加性能与流量</h3>
<p align="center">大数字就是当前口径的总时长，右边四行小字补上另一套口径、跟前一天的涨跌、活跃占比、电脑醒着多久。浅灰是前台，橙色是活跃输入；右上角换口径，整页重算。页面下方新增性能与流量卡片：CPU、GPU、内存、功率、电量、上传与下载，并可按应用展开明细。</p>
<p align="center">
  <img src="docs/screenshot-day.png" width="100%" alt="今天视图：顶部一个大数字显示前台时长，右侧显示活跃输入、较昨日涨跌、活跃占比与电脑醒着时长；下方是 24 小时分布柱状图、应用占用排行，以及 CPU、GPU、内存、功率、电量、上传与下载七项性能与流量卡片和按应用明细">
</p>
<br>

<h3 align="center">设置：通知开关、流量口径与统计范围</h3>
<p align="center">应用榜上每行左边是软件自己的图标（按 exe 从系统里取，缓存在本地）；设置里的「统计范围」能一键排除系统组件和 Windows 自带应用，也能在应用抽屉里对单个软件点「不统计这个应用」。原始流水一条不删，关掉开关数据原样回来。此次新增周报、月报、季报、年报与流量通知开关，以及整机 / 分应用流量口径切换（默认整机，首次提示后不再打扰）。</p>
<p align="center">
  <img src="docs/screenshot-settings.png" width="100%" alt="设置弹窗：界面语言与数据目录、更新源、统计范围、周报月报季报年报与流量通知开关、整机与分应用流量口径，以及关于与仓库入口">
</p>
<br>

<h3 align="center">本周：每天一条，涨跌写在脸上</h3>
<p align="center">周一至周日逐天对比，右侧两列是当天的小时数；顶部是本周总量与「较上周同期」的变化。</p>
<p align="center">
  <img src="docs/screenshot-week.png" width="100%" alt="本周视图：七天横向条对比、前台与活跃输入两列数值、本周总时长与较上周变化">
</p>
<br>

<h3 align="center">English：同一套面板，切一下就是英文</h3>
<p align="center">文案、日期、星期、时长写法（小时/分 ↔ h/m）、对比标签全都跟着换；数字口径和图表一个像素都不变。切换入口是顶栏齿轮里的「界面语言」。</p>
<p align="center">
  <img src="docs/screenshot-week-en.png" width="100%" alt="英文界面：本周视图，顶栏语言与界面文案全部为英文">
</p>
<br>

<h3 align="center">历史：一周一行，点开就钻进去</h3>
<p align="center">按周汇总最近 8 周，带环比百分比；点任意一行跳到那一周的应用排行。</p>
<p align="center">
  <img src="docs/screenshot-history.png" width="100%" alt="历史视图：平均每周一个大数字，下面按周列出前台、活跃输入与较上周涨跌">
</p>
<br>

<h3 align="center">报告：周 / 月 / 季 / 年一页看全</h3>
<p align="center">按周期切换周报、月报、季报、年报，可翻看上一期 / 下一期。顶部显示总时长、有效开机日均和较上期变化；缺机日会单独列出并注明「无记录 / 未开机」，没有可对比数据时如实写「无有效对比数据」。下方是应用占用排行和性能与流量卡片，百分比均按有效开机日均口径计算。</p>
<p align="center">
  <img src="docs/screenshot-reports.png" width="100%" alt="月报界面：顶部显示月报总时长、有效开机日均、较上月百分比变化与浏览器使用；中间是应用占用排行；底部是 CPU、GPU、内存、功率、电量、上传与下载流量七项指标与按应用明细">
</p>

---

## 下载与安装

<p align="center">
  <a href="https://github.com/neurotracee/screen-ledger/releases/latest"><img alt="下载免安装版" src="https://img.shields.io/badge/%E2%AC%87%20%E4%B8%8B%E8%BD%BD%E5%85%8D%E5%AE%89%E8%A3%85%E7%89%88-Windows%2010%20%2F%2011%20x64-5B6CFF?style=for-the-badge&labelColor=1E293B"></a>
</p>

打开上面这个按钮就是最新版的 Release 页，Windows 10 / 11 x64 只提供一个包：

- **`ScreenLedger-…-win-x64-portable.zip`** —— 解压后是一个叫「屏幕时间账本」的文件夹，**里面第一层就是 `ScreenLedger.exe`**，双击它就开始计时，不用安装、不用自己打包。
- **先解压到硬盘再运行**（例如 `D:\软件\`）。直接在压缩包预览窗口里双击 exe，Windows 会先把程序解到临时目录，开机自启和看门狗记下的是临时路径，重启后失效。
- 文件夹里附了一份 `使用说明.txt`，写了解压、开机自启和看门狗三条命令，照着抄即可。
- 压缩包内的文件名用 UTF-8 存储，macOS / Linux / 7-Zip / 英文版 Windows 解压都不会把「屏幕时间账本」显示成乱码。
- 想要桌面快捷方式：右键 `ScreenLedger.exe` →「发送到」→「桌面快捷方式」。exe 内置 16/24/32/48/64/128/256 六档高清图标，四角透明、内容按画布 92% 居中，和系统图标同宽，不会出现黑边或“小一圈”。
- 如果快捷方式/任务栏显示成白纸图标，是资源管理器图标缓存没刷新：任务管理器里重启「Windows 资源管理器」，或执行 `ie4uinit.exe -show`。
- 第一次运行 Windows 可能会弹「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」即可；这是没有代码签名的正常提示。

国内下载不动 GitHub 的话，用 Gitee 镜像，附件是同一个包：[gitee.com/bio234/screen-ledger/releases/latest](https://gitee.com/bio234/screen-ledger/releases/latest)。软件里的「检查更新」中文界面会先走 Gitee。

**Gitee 只放最新版附件**（那边单个附件上限 100 MiB，只够放一个包）。想看历代旧版和完整更新记录，去 [GitHub Releases](https://github.com/neurotracee/screen-ledger/releases)；Gitee 上保留 Release 文字，附件只留当前最新那一份。

## 代码签名状态 · Code signing status

**当前版本未做代码签名。** 首次运行若出现「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」即可——这是无签名程序的正常提示，不影响任何功能。

- Committers and reviewers：[neurotracee](https://github.com/neurotracee)
- Approvers：[neurotracee](https://github.com/neurotracee)

2026-12-14 曾向 SignPath Foundation（免费为开源项目提供签名）提交申请，未获批准，因此目前没有免费托管签名；商业证书需付费并完成实名核验，暂未办理。签名到位后，只对由 CI 从本仓库源码构建的产物签名，不接受手工上传的二进制。

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.（本程序默认不联网；只有你点「检查更新」或开着启动自动检查时，才读一次公开版本号。）

Nothing in this repository is code-signed today. If you see the SmartScreen prompt on first launch, choose **More info → Run anyway**; it does not affect any feature. A SignPath Foundation application (free signing for open source) was submitted on 2026-12-14 and was not approved; a paid certificate has not been purchased. Once signing exists, only CI-built artifacts from this repository will be signed.

细节见 [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md)。

**给开发者**：从源码跑或自己打包，需要 Node.js 18+（开发时用的是 v22）。

```powershell
git clone https://github.com/neurotracee/screen-ledger.git
cd screen-ledger
npm install
npm start               # 源码运行

npm run dist            # 打便携版，产物在 dist\ScreenLedger-win32-x64
```

跑起来之后，建议把下面两件事做完（不做也能用，只是重启后不自动开）：

1. **开机自启**：托盘右键 →「开机自动启动」，勾上即可（写的是 `HKCU\...\Run`，带 `--hidden`）。
2. **看门狗**：每 5 分钟检查一次，程序不在就静默拉起。

```bat
schtasks /Create /F /TN ScreenLedgerWatchdog /SC MINUTE /MO 5 /TR "\"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe\" -NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File \"D:\你的路径\screen-ledger\scripts\watchdog.ps1\""
```

> 任务计划里的 PowerShell 必须指向系统自带的 `C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`，不要指向临时目录或沙箱里的 `pwsh.exe`（路径失效会报 `0x80070002`）。`scripts\watchdog.ps1` 会自动识别源码运行与便携版，并把运行日志写到 `scripts\watchdog.log`；便携版不附带脚本，直接按包内 `使用说明.txt` 把任务指向 `ScreenLedger.exe` 即可。

## 这个项目是谁做的

- **指导作者：项目创作时为初中生。** 需求、口径定义、验收测试全部由本人完成——包括「托盘里的不算」「碰了键鼠才算活跃」这两条关键口径。
- **开发：豆包工作任务 × DeepSeek-V4.1-Flash。** 在指导作者的指令与反复验收下实现代码。
- **模型说明**：这条任务链上实际驱动的是 **DeepSeek-V4.1-Flash**——**豆包平台官方支持的第三方模型，不是豆包自研模型**。写清楚这一点，是因为「豆包做的」容易被误读成「豆包自家模型做的」。
- **开源协议：GNU GPL-3.0（GPL-3.0-only）。** 详见 [LICENSE](LICENSE)，另附 [ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md)。
- **来源说明**：本项目为**独立实现**，没有复制任何第三方项目的代码。思路参考了 [ActivityWatch](https://github.com/ActivityWatch/activitywatch)（AFK 判定与时间线的做法）与 Backglance（日/周统计的呈现方式），见 [NOTICE.md](NOTICE.md)。
- **维护方式**：个人业余时间维护，代码全部公开，欢迎任何人 fork 自行改进，不必询问。具体节奏与反馈渠道见文末「[维护节奏与反馈](#维护节奏与反馈)」。

## 关于署名（二次开发或商用前请先看这一段）

本项目**允许商用，也允许二次开发**，不需要付钱、不需要申请、不需要等作者批准
（作者大约一两个月查看一次项目，回复可能很慢）。

但下面**三条是硬要求**，属于 [ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md) 中
依据 GPL-3.0 第 7 条 (b) 项声明的附加条款，删掉任何一条都不合规：

### ① 保留作者署名

继续注明这两句，原文保留，不要替换成别人的名字：

```
指导作者：项目创作时为初中生
由 豆包工作任务 × DeepSeek-V4.1-Flash 开发

说明：DeepSeek-V4.1-Flash 是豆包平台官方支持的第三方模型，不是豆包自研模型。
```

依据 GPL-3.0 第 5 条（保留版权声明）；第 7 条 (b) 项明确允许版权方要求保留作者署名。

### ② 在程序里标注原项目地址

```
https://github.com/neurotracee/screen-ledger
```

**必须让使用者看得见**——托盘右键菜单、面板页脚、关于页，任选一处即可。
只写在 `LICENSE` 文件或源码注释里**不算数**，因为使用者正常操作时看不到。

本项目的做法（可以直接照搬）：

| 位置 | 内容 |
| --- | --- |
| 面板左下角页脚 | 仓库地址一行，点了用系统浏览器打开 |
| 托盘右键菜单 | 「关于 / 开源仓库」入口 |

### ③ 改过的版本必须说明改过

只要你不是拿原版原样分发，就在程序里显著注明：

> 本程序基于 https://github.com/neurotracee/screen-ledger 修改，非原作者发布。

这一条是为了不让人误以为改动后的版本出自原作者——尤其是你的版本有 bug、
口径算错了、或者开始收费的时候。

### 除此之外，GPL-3.0 本身还要求

- **一并开放源代码**：分发 exe 时提供可构建出该产物的完整源码（第 4–6 条）。
- **保留修改记录**：改了哪些文件、什么时候改的，随分发一起说明（第 5 条 (a)）。
- **不要加更严的限制**：不能改成「禁止商用」「禁止修改」，那与 GPL-3.0 冲突，写了也不生效。

## 它读什么、不读什么

| 读 | 不读 |
| --- | --- |
| 前台窗口所属的**进程名**（如 `chrome.exe`） | 窗口里的内容、截图、剪贴板 |
| 前台窗口所属程序的**exe 路径**（只为取应用图标，有就用、没有就显示首字母） | 你敲了哪些键、点了哪里 |
| 窗口类名（只用于排除桌面、锁屏这类系统壳） | 键鼠的具体事件与轨迹 |
| 系统的**空闲秒数**（`GetLastInputInfo` 的累计值） | 任何账号、身份、位置信息 |
| 各进程的 **CPU / 内存占用**、GPU 引擎利用率（`PerformanceCounter` / 进程计数器） | 进程内存里的内容、文件内容 |
| 电池充放电速率与电压（`CallNtPowerInformation` / WMI）、整机网卡**收发字节计数** | 具体访问了哪些网址、数据包内容、剪贴板 |
| 采样时间戳 |  |

实现方式是每 5 秒调用一次 Win32 的 `GetForegroundWindow` / `GetWindowThreadProcessId` / `GetLastInputInfo`，把「进程名 + 空闲秒数」写一行 JSON；`sidecar/metrics.ps1` 每 30 秒读取系统计数器与网卡字节计数，只保存数值。两个采样脚本的全部源码都在仓库里，不需要只信这段描述。

## 它是怎么记的

- **前台时长**：窗口在前台就累加，不看你在不在动。挂着看视频、挂着发呆都算。
- **活跃输入时长**：只有**最近 15 秒内碰过鼠标 / 触控板 / 触屏 / 键盘**才累加。阈值写在 `config.json` 的 `idleThreshold`，可以自己改。
- **排除清单**：`electron`（自己的窗口）、`LockApp`、`LogonUI`、`ShellExperienceHost`，以及窗口类 `Progman` / `WorkerW` / `Windows.UI.Core.CoreWindow`——桌面、锁屏、开始菜单都不算你在用电脑。
- **统计范围可以改**：默认会跳过一批「一直前台但不算在用软件」的系统组件（ShellHost、TextInputHost、搜索、开始菜单等），以及资源管理器、终端、记事本这类 Windows 自带应用；两个开关都能在「统计设置」里关掉。手动排除名单用进程名匹配，只影响汇总，原始流水照旧保留。
- **报告周期**：周一提醒上一周（ISO 周编号，如 `2026-W49`）、每月 1 日提醒上个月、每季度结束后的首日提醒上一季度、每年 1 月 1 日提醒上一年；同一周期只提醒一次，分别记在 `config.json` 的 `lastWeeklyReport` / `lastMonthlyReport` / `lastQuarterReport` / `lastYearReport`。
- **补发与缺机日**：关机错过提醒时，下次启动会补发；只详展最近一期，更早的期数合并省略。报告会列出统计范围内无记录 / 未开机的日期，并在计算日均时刨除这些天；如果上一周期没有记录，对比位置显示「无有效对比数据」。
- **性能与流量采样**：`sidecar/metrics.ps1` 每 30 秒采集一次系统与各应用的 CPU / GPU / 内存占用、电池功率与 mAh（估算）、整机上传 / 下载字节数，汇总到 `metrics\days\YYYY-MM-DD.json`；原始样本 `metrics\raw\YYYY-MM-DD.jsonl` 保留 30 天。
- **流量口径**：默认按整机统计（上传、下载均只记字节数，不读内容），可在设置里切换「分应用流量」；无管理员权限的普通环境暂不能读取分应用字节数，界面会如实显示不可用，不会编造数据。首次出现流量报告时会提示可在设置切换，修改或确认后不再重复提示。
- **聚合方式**：屏幕时间原始流水 `raw\YYYY-MM-DD.jsonl` 是唯一事实来源，`days\YYYY-MM-DD.json` 由它重建——所以程序重启、崩溃恢复都不会重复累加。性能与流量原始流水同理可由 `metrics\raw\` 重建。

## 双语界面

- **两套完整文案，不是机翻占位**：简体中文 / English 各一份，界面里没有「只翻译了一半」的地方。
- **切换入口**：顶栏右侧齿轮 →「设置」→「界面语言」；或托盘右键 →「界面语言」→ 跟随系统 / 简体中文 / English。
- **默认跟随系统**：`config.json` 的 `lang` 存 `auto`（跟随系统）/ `zh` / `en`，看不懂系统语言时按中文处理。
- **跟着换的不只是按钮**：日期（`12月13日 周日` ↔ `Sun, Dec 13`）、时长（`5 小时 53 分` ↔ `5 h 53 m`）、对比标签（`较昨日同期` ↔ `vs same time yesterday`）、应用名（微信 ↔ WeChat）、托盘菜单、系统通知、周 / 月 / 季 / 年报告横幅，全都换。
- **英文术语首次出现给中文释义**：这是同一位作者的写作习惯，文档里也一样。

## 检查更新（唯一会联网的地方）

入口在设置里的「更新」一组，托盘菜单里也有一项。判定逻辑照搬同作者的 [PDF 隐私打码工具](https://github.com/neurotracee/pdf-privacy-masker) 的 `pdfmask_update.py`，换成 Node / Electron 实现，约定一条没少：

- **只读公开版本号**：`api.github.com/repos/neurotracee/screen-ledger/releases`，不登录、不带 token、不上传任何本地内容。
- **版本号四段比较**：`0.1.0` 自动补成 `0.1.0.0`，历史的三段写法照样能比。
- **翻页取列表**：每页 20 条、最多 5 页。只取一页会在版本多了以后永远看不到最新版（PDF 工具真踩过这个坑）。
- **按通道给轮次**：首选通道 3 轮、备用 2 轮；每轮先走系统代理（Electron `net`）、失败再直连（Node `https`），轮间暂停 0.5–1.2 秒，单通道预算 24 秒。
- **限流不算断网**：HTTP 403 / 429 不重试，直接告诉你「接口限流」，同时给发布页链接。
- **不放宽证书校验**：不做 `CERT_NONE` 这类降级，验证失败就如实报错——否则链路上有人做中间人，返回的 JSON 就能把下载地址换掉。
- **下载地址白名单**：只认 `github.com`、`objects.githubusercontent.com`、`release-assets.githubusercontent.com`、`codeload.github.com`、`gitee.com`、`giteeusercontent.com`（含子域），其余一律不跳转。
- **双通道就近取**：镜像到 Gitee 后把 `update.js` 里的 `GITEE_REPO` 填上即可；中文界面优先查 Gitee，下载也优先指回 Gitee——国内 GitHub 资产 CDN 基本下不动。
- **失败也有话说**：没发过版本、没有本平台安装包、限流、连不上，四种情况分别提示，不会把界面卡在「正在检查…」。
- **原地自动更新**：查到新版本点「立即更新」，程序把完整便携包下载到临时目录、解压并核对版本号，退出后覆盖当前安装目录里的旧文件（只覆盖新包里有的文件，不删目录里的其他东西，不碰 `%APPDATA%\screen-ledger\data`），再自动重启。安装路径与 exe 名都没变，桌面快捷方式、开机自启仍指向同一个 exe，不需要重建；想自己下载也有「手动下载」。
- **能关**：弹窗里有「启动时自动检查更新」（`config.json` 的 `autoCheck`）；点「这个版本先不提醒」会记下版本号（`updDismissed`），同一个版本不再打扰。

<p align="center">
  <img src="docs/screenshot-update.png" width="100%" alt="检查更新弹窗：发现新版本、当前版本、来源、更新内容清单，底部是「立即更新」「手动下载」与「这个版本先不提醒」">
</p>
<p align="center"><sub>查到新版本时的样子（演示数据，版本号是假的）。「启动时自动检查更新」可以随时关掉。</sub></p>

## 开机自启与保活

三层，互相兜底：

1. **开机自启**：启动时把一项写进注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`（键名 `com.neurotracee.screenledger`），命令带 `--hidden`，登录后只出现在托盘，不弹窗、不抢焦点。托盘右键「开机自动启动」勾选框可以随时撤掉。
2. **进程内保活**：单实例锁（不会开两份重复记时）、关窗只隐藏、采集进程退出 5 秒后自动重启、渲染进程崩溃或失去响应时自动重载。
3. **进程外看门狗**：`scripts/watchdog.ps1` 由任务计划程序 `ScreenLedgerWatchdog` 每 5 分钟跑一次，发现主程序不在就静默拉起；任务必须用系统自带的 Windows PowerShell，脚本会驻留等待主程序退出，并把日志写到 `scripts\watchdog.log`。不想要就 `schtasks /Delete /TN ScreenLedgerWatchdog /F`。

> 排障：如果主程序从开机自启或看门狗启动后立刻退出（退出码 9），检查用户环境变量 `NODE_OPTIONS` 是否带了 Electron 33 不认的参数（例如 `--use-system-ca`）；看门狗会清空子进程的 `NODE_OPTIONS` 作防御，全局变量本身也建议移除。

> 说明：这是「尽量别断」的方案，不是防卸载级的守护。真要有人拿任务管理器结束进程并顺手删掉计划任务，它也会停——本工具是给自己记账的，不做对抗。

## 数据在哪

```
%APPDATA%\screen-ledger\data\
├─ raw\2026-12-13.jsonl            # 每 5 秒一行的屏幕时间原始流水
├─ days\2026-12-13.json            # 按天聚合的屏幕时间
├─ metrics\
│  ├─ raw\2026-12-13.jsonl         # 每 30 秒一行的性能与流量原始样本（保留 30 天）
│  └─ days\2026-12-13.json         # 按天聚合的 CPU / GPU / 内存 / 功率 / mAh / 流量
├─ reports\2026-W50.json           # 周 / 月 / 季 / 年报告归档
└─ config.json                     # 空闲阈值、界面语言、通知开关、流量口径、已提醒周期
```

想清空重来，直接删掉 `data` 目录即可；想换位置，启动前设环境变量 `SCREENLEDGER_DATA`（开发时用它指向演示数据）。

## 已知限制

- **5 秒粒度**：屏幕时间采样间隔 5 秒，短于 5 秒的窗口切换可能被合并，长时间统计的误差在 5 秒量级；性能与流量采样间隔 30 秒，峰值会被平均掉。
- **功率与电量是估算值**：有电池时优先读系统放电速率，否则按 CPU / GPU 负载模型估算；没有电池的台式机会显示「不可用」，不会伪造数据。
- **分应用流量依赖系统权限**：Windows 普通权限下拿不到逐进程网络字节数，默认整机流量可正常采集；切到分应用口径时如当前环境不可用会明确标注，不会编造数字。
- **「电脑醒着」是近似的**：用采样覆盖时长代表，睡眠或关机就断。要精确到几点开机、几点关机，得接 Windows 事件日志（6005 / 6006），目前没做。
- **只统计前台**：同一时刻只有一个应用计时。分屏同时用两个程序时，只有拿到焦点的那个算。
- **进程名不是产品名**：`chrome.exe` 可能是网页版微信，也可能是在线文档，本工具分不出来，只按进程归堆。
- **图标取不到就退回字母**：极少数商店版应用（WindowsApps 里的受保护包）拿不到 exe 图标，这时显示首字母色块，不影响计时与统计。
- **通知靠快捷方式认身份**：Windows 通知头显示「屏幕时间账本」和应用图标，靠的是自启目录里一个带 AppUserModelID 的快捷方式（`scripts/make-shortcut.ps1` 生成），删掉它通知会退回包名。

## 依赖与许可

| 依赖 | 版本 | 许可 |
| --- | --- | --- |
| [Electron](https://www.electronjs.org/) | 33.x | MIT |
| [Node.js](https://nodejs.org/) | 18+（开发用 22） | MIT |
| PowerShell（跑采集脚本） | Windows PowerShell 5.1 / PowerShell 7.x | MIT |

采集只用 Windows 自带的 Win32 API 与 `Add-Type`，没有引入任何原生模块，也没有 Python / ONNX 依赖，所以 `npm install` 之后就能跑，不需要编译环境。

## 隐私说明

- **默认不联网**：平时没有任何网络请求，没有统计埋点、没有广告 SDK、不需要登录。只有两件事会访问 GitHub：你点「检查更新」，或开着「启动时自动检查更新」；两次都只读公开版本号，不带账号，也不上传本机数据。
- **更新由程序自己下载并原地替换**：只从白名单域名取完整便携包，解压后核对包内版本号与目录结构，再覆盖当前安装目录的程序文件；不执行包里的任何脚本，不碰 `%APPDATA%\screen-ledger\data` 里的记录；查到的发布页链接同样只允许白名单域名。
- **不读内容**：只取进程名、窗口类名与空闲秒数，不截屏、不读剪贴板、不记录键击内容。
- **不上传**：数据不出本机，全部写在 `%APPDATA%\screen-ledger\data`。
- **可彻底删除**：删掉该目录即清零；注册表里只有那一条自启项。
- **不起服务**：界面用本地文件直接加载，不开端口、不起 HTTP 服务。

## 许可

GNU General Public License v3.0（GPL-3.0-only），全文见 [LICENSE](LICENSE)。
另附依据该协议第 7 条 (b) 项制定的附加条款，见 [ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md)
——核心是一句话：**二次开发或商用，必须在程序里留着作者署名和原项目地址**。

```
Copyright (C) 2026 屏幕时间账本项目作者

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU General Public License as published by
the Free Software Foundation, version 3 of the License.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
GNU General Public License for more details.
```

## 文档

| 想看什么 | 去哪 |
| --- | --- |
| 第三方来源与「没有抄代码」的说明 | [NOTICE.md](NOTICE.md) |
| 附加条款原文（署名三条） | [ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md) |
| 给 AI 助手看的项目入口 | [llms.txt](llms.txt) |
| 界面截图原图 | `docs/` |
| 采集脚本 | `sidecar/tracker.ps1` |
| 看门狗 | `scripts/watchdog.ps1` |

> 同一位作者的其他项目：[PDF 隐私打码工具](https://github.com/neurotracee/pdf-privacy-masker)（本地离线打码，AGPL-3.0）、[AutoSwipe · 自动滑屏器](https://github.com/neurotracee/auto-swipe)（安卓无障碍自动上滑，AGPL-3.0）。

## 维护节奏与反馈

这个项目由个人在业余时间维护，取舍很直白：**算错时间、漏记、崩了不重启**这类问题优先处理；界面润色、锦上添花的功能可以慢慢来。代码全部公开，任何人不经询问就可以 fork 自行改进，不必等作者回复。

- **报缺陷**：到 [Issues](https://github.com/neurotracee/screen-ledger/issues) 写清版本、Windows 版本、怎么复现，最好附上 `days\` 里对应的那一行 JSON。
- **提改进 / 提代码**：开 Issue 或 PR 都行；PR 请说明改的是口径还是界面，口径改动需要有对应的数据样例。
- **回复可能不快**：看到了会处理，没回不代表没看见，也不代表被否掉。

## 相比参考项目，这一版多了什么
## 和原版的关系

这个程序不是任何仓库的 fork。思路参考了 [ActivityWatch](https://github.com/ActivityWatch/activitywatch)（AFK 判定、时间线记法）和 Backglance（日/周呈现方式），代码全部重写，形态也从「服务端 + 浏览器面板」换成了一个桌面程序。

保留了它们的本地优先与「碰了才算活跃」的取舍，去掉了服务端、浏览器面板和数据库，新增了双口径并排、周 / 月 / 季 / 年报告、按应用的性能占用与整机流量、双语界面、检查更新、真实应用图标和统计范围。

- 逐项清单（保留 / 删除 / 新增）：[MODIFICATIONS.md](MODIFICATIONS.md)
- 每一版具体改了什么：[Releases](https://github.com/neurotracee/screen-ledger/releases)

---

<a id="english"></a>

# Screen Ledger

**English** | [中文](#top-zh)

<p align="center">
  <b>Primary repo (GitHub)</b> · <a href="https://github.com/neurotracee/screen-ledger">neurotracee/screen-ledger</a> <sub>created 2026/12/13 (21:09 UTC+8)</sub><br>
  <b>China mirror (Gitee)</b> · <a href="https://gitee.com/bio234/screen-ledger">bio234/screen-ledger</a> <sub>created 2026/12/14 (15:26 UTC+8)</sub><br>
  <b>Website</b> · <a href="https://neurotracee.github.io/screen-ledger/">neurotracee.github.io/screen-ledger</a><br>
  <sub>Both remotes hold the same code, the same version number, released together. Reading this on GitHub and downloads are slow? Use the <a href="https://gitee.com/bio234/screen-ledger">Gitee mirror</a>. Reading this on Gitee and want the full history? Every past build lives in <a href="https://github.com/neurotracee/screen-ledger/releases">GitHub Releases</a>.</sub>
</p>

<p align="center">
  <img src="docs/img/hero-en.png" width="100%" alt="Screen Ledger hero: English headline, the English UI inside a window shell, small print note bottom-left">
</p>

<p align="center">
  <a href="LICENSE"><img alt="License GPL-3.0" src="https://img.shields.io/badge/License-GPL--3.0-2563EB?style=flat-square&labelColor=1E293B"></a>
  <a href="https://github.com/neurotracee/screen-ledger"><img alt="Platform Windows 10 / 11" src="https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-2563EB?style=flat-square&labelColor=1E293B"></a>
</p>

Windows has never had a phone-style "screen time" panel. This program adds one: it stays in the tray from boot, records the foreground window every five seconds, and accumulates the time per application into daily and weekly totals.

Only the window actually in front is counted — minimized, tray-only or covered windows are never timed. Two numbers sit side by side: foreground time, and active input, which accrues only while the keyboard, mouse or touchscreen was used within the last 15 seconds.

Offline by default. Only the update check reads GitHub's public version numbers, once; no account, no upload. Records are plain JSON on this machine — delete the data folder and they are gone.

Both interfaces are fully translated. Switch from Settings → Interface language or the tray menu; dates and duration wording follow. Defaults to the system language.

The ranking shows the icons Windows itself reports. Shell processes that stay in front and Windows built-in apps are left out of the totals by default; change that in Tracking scope, or exclude a single app. Raw samples are kept, so the numbers come back when the switches do.

Every Monday it writes the previous week's report (Monday to Sunday) as two lines: active input first, then foreground time including idle, each with its change against the week before. The notification or banner opens the matching view, and from there you can drill into any app's last two weeks.

## Screenshots

Real renders taken from the running app; the data shown is a synthetic 12-day demo set, not the author's own usage.

<h3 align="center">Today: two metrics, one 24-hour chart</h3>
<p align="center">
  <img src="docs/screenshot-day-en.png" width="100%" alt="Today view: one large foreground figure with four small facts beside it (active input, change vs yesterday, active share, computer awake), then 24-hour bars, app ranking and the last 7 days">
</p>

<h3 align="center">Tracking scope: you pick what gets booked</h3>
<p align="center">Every row starts with the app's own icon, resolved from the executable and cached locally. The tracking-scope settings exclude system components and Windows built-in apps in one click, and any app can be excluded from its drawer.</p>
<p align="center">
  <img src="docs/screenshot-settings-en.png" width="100%" alt="Settings dialog: language and data folder, update check mode and source, tracking scope (system components, Windows built-in apps, manual exclusions), repository and star links at the bottom">
</p>

<h3 align="center">This week: one bar per day, change written on it</h3>
<p align="center">Wording, dates, weekday names and duration formats switch together with the language; the numbers and the charts do not change.</p>
<p align="center">
  <img src="docs/screenshot-week-en.png" width="100%" alt="This week view, English UI: seven daily bars with foreground and active-input columns, weekly total and change vs last week">
</p>

<h3 align="center">History: one row per week, drill into any of them</h3>
<p align="center">
  <img src="docs/screenshot-history-en.png" width="100%" alt="History view: average per week as one large figure, then weekly rows with foreground, active input and change vs the week before">
</p>

<h3 align="center">Weekly report: it shows up on Monday</h3>
<p align="center">Line one is active input, line two is foreground time including idle; both carry the change versus the previous week. Clicking the banner opens the panel. One reminder per week.</p>
<p align="center">
  <img src="docs/screenshot-reports-en.png" width="100%" alt="English monthly report: total time, recorded-day average, change vs last month, browser usage, app ranking, and performance and traffic cards">
</p>

<h3 align="center">Update check: public version numbers only</h3>
<p align="center">The same retry, rate-limit and domain allow-list rules as the author's PDF tool. “Update now” downloads the portable package from an allow-listed host, verifies it, then overwrites the current install folder in place and restarts — same exe path, shortcuts and your data stay intact.</p>
<p align="center">
  <img src="docs/screenshot-update-en.png" width="100%" alt="Update dialog: new version found, current version, source, changelog and download button">
</p>

## Bilingual interface

Chinese and English each have a full string table — no half-translated corners. Switch from Settings → Interface language (the gear in the top bar), or tray menu → Language → Follow system / 简体中文 / English. The choice is stored as `lang` in `config.json` (`auto` / `zh` / `en`), and `auto` falls back to Chinese when the system language cannot be read.

What changes with the language: dates (`12月13日 周日` ↔ `Sun, Dec 13`), durations (`5 小时 53 分` ↔ `5 h 53 m`), comparison labels (`较昨日同期` ↔ `vs same time yesterday`), app names (微信 ↔ WeChat), the tray menu, system notifications and the weekly banner.

## Update check (the only network access)

Available from Settings → Updates and the tray menu. The logic is ported from the same author's [PDF Privacy Masker](https://github.com/neurotracee/pdf-privacy-masker) (`pdfmask_update.py`), rewritten for Node/Electron:

- Reads public release metadata only (`api.github.com/repos/neurotracee/screen-ledger/releases`); no login, no token, nothing local is uploaded.
- Compares four-segment versions (`0.1.0` becomes `0.1.0.0`), so older three-segment tags still compare correctly.
- Pages through the release list (20 per page, up to 5 pages) — one page silently hides the newest versions once a repo has many releases.
- Three rounds on the preferred channel, two on the fallback; each round tries the system proxy (Electron `net`) then a direct connection (Node `https`), with a short pause between rounds and a 24 s budget per channel.
- HTTP 403/429 is treated as rate limiting, not as "offline": no retry, an explicit message, plus a link to the releases page.
- No relaxed certificate checking — no `CERT_NONE` fallback. Download URLs must stay inside an allow-list (`github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com`, `codeload.github.com`, `gitee.com`, `giteeusercontent.com`, subdomains included).
- Optional Gitee mirror: fill `GITEE_REPO` in `update.js` and Chinese builds prefer Gitee for both lookup and download, because GitHub's asset CDN is often unreachable from mainland China.
- Four honest failure states: nothing published, no Windows build, rate limited, unreachable. The UI never hangs on "checking…".
- In-place automatic update: “Update now” downloads the full portable package to a temp folder, extracts it and checks the version, then overwrites old files in the current install folder (copy-over only — nothing else deleted, `%APPDATA%\screen-ledger\data` untouched) and restarts. The install path and exe name never change, so desktop shortcuts and autostart keep pointing at the updated exe. A manual download button is there too.
- Can be turned off: "check at launch" lives in the dialog (`autoCheck`), and "skip this version" records `updDismissed` so the same version stops nagging.

## Download & install

<p align="center">
  <a href="https://github.com/neurotracee/screen-ledger/releases/latest"><img alt="Download portable build" src="https://img.shields.io/badge/%E2%AC%87%20Download%20portable-Windows%2010%20%2F%2011%20x64-5B6CFF?style=for-the-badge&labelColor=1E293B"></a>
</p>

The button above opens the current release page. Windows 10 / 11 x64 gets one package:

- **`ScreenLedger-…-win-x64-portable.zip`** — unzip and you get a folder named 「屏幕时间账本」 whose **first level is `ScreenLedger.exe`**: double-click it and tracking starts. No installer, no build step.
- **Unzip to a real folder first** (e.g. `D:\Apps\`). Double-clicking the exe from inside the zip preview makes Windows extract to a temp folder, so autostart and the watchdog would record a temp path that dies on reboot.
- A `使用说明.txt` inside covers unzipping, autostart and the watchdog in three copy-paste commands.
- Archive entry names are stored as UTF-8, so the Chinese folder name does not turn into mojibake on macOS, Linux, 7-Zip or an English Windows install.
- Want a desktop shortcut? Right-click `ScreenLedger.exe` → **Send to → Desktop (create shortcut)**. The exe carries 16/24/32/48/64/128/256 px icons with transparent corners and content centred at 92% of the canvas, so it matches system icons in size — no black frame, no "smaller than its neighbours" look.
- If a shortcut or the taskbar shows a blank-page icon, that is the Explorer icon cache: restart "Windows Explorer" in Task Manager, or run `ie4uinit.exe -show`.
- The first launch may show "Windows protected your PC" — choose **More info → Run anyway**; that is the normal prompt for an unsigned build.

If GitHub downloads are slow, the Gitee mirror carries the identical package: [gitee.com/bio234/screen-ledger/releases/latest](https://gitee.com/bio234/screen-ledger/releases/latest).

**The Gitee mirror keeps the latest attachment only** — its per-file upload limit is 100 MiB, which fits one package. For older versions and the full release history, use [GitHub Releases](https://github.com/neurotracee/screen-ledger/releases); the Gitee side keeps the release notes but only the current file.

## Code signing status

**The current build is unsigned.** If SmartScreen shows "Windows protected your PC" on first launch, choose **More info → Run anyway** — the normal prompt for an unsigned binary, with no effect on any feature.

- Committers and reviewers: [neurotracee](https://github.com/neurotracee)
- Approvers: [neurotracee](https://github.com/neurotracee)

A [SignPath Foundation](https://signpath.org/) application (free signing for open source) was submitted on 2026-12-14 and was **not approved**; a paid certificate has not been purchased yet. If signing ever lands, only artifacts built by CI from this repository will be signed — never a hand-uploaded binary.

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it. The only outbound request is the update check — you trigger it, or you leave "check at launch" enabled — and it reads public release numbers only.

See [CODE_SIGNING_POLICY.md](CODE_SIGNING_POLICY.md) for the build pipeline and what unsigned means here.

**For developers**: running from source or building needs Node.js 18+ (developed on v22).

```powershell
git clone https://github.com/neurotracee/screen-ledger.git
cd screen-ledger
npm install
npm start               # run from source
```

Building the portable bundle yourself:

```powershell
npm run dist            # output in dist\ScreenLedger-win32-x64
```

Autostart is a tray-menu checkbox; the watchdog is one `schtasks` line — both described in the Chinese section. `scripts/watchdog.ps1` auto-detects a source checkout or a portable folder, must run under the built-in Windows PowerShell (not a temporary `pwsh.exe` path), waits for the app to exit, and logs to `scripts\watchdog.log`. The portable package has no `scripts` folder; follow `使用说明.txt` and point the task directly at `ScreenLedger.exe`.

## Who made this

- **Guiding author: a middle-school student at the time of writing.** Requirements, metric definitions and acceptance testing are all theirs — including the two rules that matter most: tray/minimized windows never count, and "active" means the keyboard or pointer was actually touched.
- **Development: Doubao Work × DeepSeek-V4.1-Flash.** Code implemented under the author's instructions and repeated acceptance checks.
- **About the model:** the work was driven by **DeepSeek-V4.1-Flash**, a **third-party model officially supported on the Doubao platform — not an in-house Doubao model.**
- **License:** GNU GPL-3.0 (GPL-3.0-only), see [LICENSE](LICENSE) and [ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md).
- **Provenance:** an independent implementation; no third-party code was copied. ActivityWatch (MPL-2.0) and Backglance (GPL-3.0) inspired the approach only — see [NOTICE.md](NOTICE.md).

## Attribution — read this before you fork or ship it

Commercial use and forks are allowed without asking. Three requirements are mandatory, declared under GPL-3.0 section 7(b):

1. **Keep the author notice**, verbatim: `指导作者：项目创作时为初中生` / `由 豆包工作任务 × DeepSeek-V4.1-Flash 开发`.
2. **Show the original URL in the program** — tray menu or panel footer: `https://github.com/neurotracee/screen-ledger`.
3. **Say it if you changed it:** `本程序基于 https://github.com/neurotracee/screen-ledger 修改，非原作者发布。`

## What it reads, and what it does not

Reads: the process name of the foreground window, the executable path of that process (only to resolve the app icon), the window class (only to skip the desktop, lock screen and shell surfaces), the system idle seconds, and a timestamp.

Does not read: screen contents, screenshots, clipboard, keystrokes, pointer positions, accounts, identity or location. Nothing leaves the machine.

## How it counts

Foreground time accrues whenever a window holds focus. Active time accrues only while idle seconds stay under the threshold (15 s by default, `idleThreshold` in `config.json`). Excluded: this app itself, `LockApp`, `LogonUI`, `ShellExperienceHost`, and the window classes `Progman` / `WorkerW` / `Windows.UI.Core.CoreWindow`. Two extra switches in the Tracking scope dialog skip system shell processes and Windows built-in apps; per-app exclusions match on the process name. Scope only affects aggregation — the raw samples stay untouched. Raw 5-second samples in `raw\YYYY-MM-DD.jsonl` are the single source of truth; daily aggregates are rebuilt from them, so restarts never double-count.

## Where the data lives

`%APPDATA%\screen-ledger\data\` — `raw\`, `days\`, `reports\`, `config.json`. Delete the folder to start over. Plain JSON, no database.

## Known limitations

5-second granularity; "computer awake" time is approximated by sample coverage (sleep and shutdown break it); only one app counts at a time; process names are not product names; a few protected Store apps expose no icon, so they fall back to a letter block; the notification identity depends on a shortcut with an AppUserModelID (generated by `scripts/make-shortcut.ps1`) — delete it and the header falls back to the package name.

## Privacy

No network access in normal use: no telemetry, no ads, no account. The only outbound request is the update check — you press the button, or leave "check at launch" on — and it reads public version numbers only. Automatic update downloads the portable package from allow-listed hosts only, verifies it, overwrites program files in place and restarts; it never touches your data folder (`%APPDATA%\screen-ledger\data`) and never runs scripts from the package. Data stays local; deleting the data folder erases everything.

## License

GNU General Public License v3.0 (GPL-3.0-only). See [LICENSE](LICENSE) and [ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md).

## Relation to the original projects

This is not a fork of any repository. The idea borrows from [ActivityWatch](https://github.com/ActivityWatch/activitywatch) (AFK detection, event-style accounting) and Backglance (day/week presentation), but the code is written from scratch and the shape changed from "watcher + server + browser UI" to a single desktop app.

What carried over: local-first storage and the "touched means active" rule. What went away: the server, the browser dashboard and the database. What is new: the two metrics side by side, the Monday report, the bilingual layer, the update check, real app icons and the tracking scope.

- Item-by-item list (kept / removed / added): [MODIFICATIONS.md](MODIFICATIONS.md)
- What changed in each release: [Releases](https://github.com/neurotracee/screen-ledger/releases)


## Maintenance & feedback

Maintained in spare time. Bugs about wrong numbers, missed time or failing restarts come first; polish can wait. Fork freely, no permission needed. Issues: <https://github.com/neurotracee/screen-ledger/issues>. Replies may be slow — unanswered does not mean rejected.






