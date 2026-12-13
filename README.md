# 屏幕时间账本 · Screen Ledger

Windows 一直没有手机那种「屏幕使用时间」面板。这个项目补上它：开机就在后台守着，只记录**当前挂在前台的那个窗口**，给你一张自己的时间账，数据全部留在本机。

![今日面板](docs/screenshot-day.png)

## 两种口径，一张表看完

| 口径 | 怎么算 | 回答什么问题 |
| --- | --- | --- |
| **前台时长** | 窗口处于前台就计时，不管你有没有动手 | 这个应用今天占了我多少时间 |
| **活跃输入时长** | 只有最近 15 秒内碰过鼠标 / 触控板 / 触屏 / 键盘才计时 | 真正在用它的时候有多久 |

切到右上角的「活跃输入」，应用排行榜会立刻按活跃口径重算占比——同一批应用，两套百分比。

## 做了什么

- **只算前台**：最小化的、缩到托盘的、被别的窗口盖住的，一律不计时；自己的窗口、锁屏、桌面也不算
- **24 小时分布**：每小时的柱子外圈是前台、内圈是活跃，一眼看出挂机和真用各占多少
- **周报**：每周一自动弹提醒，给出上周一至上周日的明确日期、总时长，以及**相较前一周的涨跌百分比**
- **应用明细**：点任意一行，看这个应用近 14 天每天用了多久、比前一天涨跌多少
- **历史周表**：按周汇总，点一周就跳到那一周的应用排行
- **开机自启 + 常驻**：登录 Windows 后静默进托盘（不弹窗、不抢焦点），关窗口不退出
- **保活**：渲染进程崩了自动重载；主程序被误关或被任务管理器结束后，看门狗计划任务最迟 5 分钟内静默拉起
- **纯本地**：不需要账号、不联网、不上传，数据是一个个 JSON 文件，随时可以自己删

![本周面板](docs/screenshot-week.png)

## 跑起来

需要 Node.js 18+（开发时用的是 v22）。

```powershell
npm install
npm start
```

打包成免安装 exe（可选）：

```powershell
npm install --save-dev electron-builder
npx electron-builder --win portable
```

> 打包后请把 `scripts/watchdog.ps1` 里的 `node_modules\electron\dist\electron.exe` 改成你的 exe 路径，否则看门狗找不到程序。

## 开机自启与保活是怎么做的

三层，互相兜底：

1. **开机自启**：主程序启动时会把一项写进注册表 `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`（键名 `com.neurotracee.screenledger`），命令带 `--hidden`，所以登录后只出现在托盘，不弹窗。托盘右键菜单里有「开机自动启动」勾选项，取消勾选就撤掉这一项。
2. **进程内保活**：单实例锁（不会开两份重复记时）、关窗只隐藏、采集进程退出 5 秒后自动重启、渲染进程崩溃自动重载。
3. **进程外看门狗**：`scripts/watchdog.ps1` 由任务计划程序 `ScreenLedgerWatchdog` 每 5 分钟跑一次，发现主程序不在就静默拉起。注册命令：

```powershell
schtasks /Create /F /TN ScreenLedgerWatchdog /SC MINUTE /MO 5 ^
  /TR "pwsh -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File \"C:\path\to\screen-ledger\scripts\watchdog.ps1\""
```

不想要看门狗：`schtasks /Delete /TN ScreenLedgerWatchdog /F`。

## 数据在哪

```
%APPDATA%\screen-ledger\data\
├─ raw\2026-12-13.jsonl    # 每 5 秒一行的原始流水
├─ days\2026-12-13.json    # 按天聚合后的结果
├─ reports\2026-W50.json   # 每周一自动生成的周报
└─ config.json             # 空闲阈值、是否开机自启、上次提醒的周
```

想清空重来，直接删掉 `data` 目录即可。

## 几个说明

- **统计的是「前台窗口」，不是「亮屏」**。电脑开着但你去吃饭了，前台时长仍会涨，活跃时长不会——这正是两个数字要并排看的原因。
- **开关机时长是近似的**：用采样覆盖时长代表「电脑醒着」的时间，睡眠或关机就断。要精确到几点开机、几点关机，下一步可以接 Windows 事件日志（6005 / 6006）。
- **每 5 秒采样一次**，所以极短的窗口切换（不到 5 秒）可能被合并，长时间使用的误差在 5 秒量级。

![历史周表](docs/screenshot-history.png)

## 开发与致谢

- **实现**：由 **豆包工作任务（Doubao Work）** 主导完成——后台采集、聚合口径、界面、周报与保活逻辑。
- **驱动模型**：这条任务链上实际驱动的是**豆包平台官方支持的第三方模型 DeepSeek V4.1 Flash**（不是豆包自研模型），署名按此如实标注。
- **思路参考**：ActivityWatch（MPL-2.0，AFK 判定与时间线思路）、Backglance（GPL-3.0，日/周统计的呈现方式）。本项目为独立实现，**没有复制上述项目的代码**；选择 GPL-3.0 是对同类开源项目的尊重，也让下游改动继续回流社区。

## License

GNU General Public License v3.0（GPL-3.0），全文见 [LICENSE](LICENSE)。

Copyright (C) 2026 Screen Ledger contributors

---

## English

**Screen Ledger** is a local-only screen time tracker for Windows. It records which window is in the foreground and how long it stays there, and keeps two separate metrics: total foreground time and "active input" time (only counted when the keyboard/mouse/touchscreen was touched within the last 15 seconds). Hidden, minimized or background windows are never counted.

You get an hourly 24-hour chart, a per-app ranking with share and week-over-week change, a Monday morning report covering the previous Monday–Sunday, and per-app 14-day history. It starts silently with Windows (tray only), keeps a single instance alive, reloads itself if the renderer crashes, and a scheduled watchdog task relaunches it within five minutes if it gets killed. Everything stays on your machine as plain JSON.

Built by **Doubao Work** (main implementation). The model driving that task chain is **DeepSeek V4.1 Flash**, a third-party model officially supported on the Doubao platform (not an in-house Doubao model). Inspired by ActivityWatch and Backglance, but an independent implementation with no copied code. Licensed under GPL-3.0.
