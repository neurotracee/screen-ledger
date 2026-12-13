# NOTICE · 来源与第三方说明

这份文件回答两个问题：**代码从哪来**、**用到的东西各自是什么许可**。

---

## 一、这个项目的代码从哪来

**独立实现。** 数据采集（`sidecar/tracker.ps1`）、聚合与周报（`main.js`）、界面（`renderer/`）都是为本项目新写的，
没有从任何仓库复制代码文件、没有整段搬运函数，也没有 fork 后改名。

判断依据（可自行核对，不需要只信这段文字）：

- 采集侧用的是 PowerShell 调 Win32 API（`GetForegroundWindow` / `GetWindowThreadProcessId` / `GetLastInputInfo`），
  是 Windows 上最直接的一种写法；同类工具多用 Rust、C# 或 Python + `pywin32`，代码形态完全不同。
- 数据落盘是「按天一个 JSONL 追加 + 按天一个 JSON 聚合」的结构，没有引入数据库，也没有用 ActivityWatch 的 bucket/event 模型。
- 界面是纯 HTML/CSS/JS 手写，没有用 Vue/React，没有 Tauri，没有 aw-webui 的任何组件或样式。
- 周报的 ISO 周编号、`--weekly-now`、`--screenshot` 这些开关都是本项目自加的调试入口。

## 二、思路参考（仅借鉴做法，不含代码）

| 项目 | 许可 | 借鉴了什么 |
| --- | --- | --- |
| [ActivityWatch](https://github.com/ActivityWatch/activitywatch) | MPL-2.0 | 「前台窗口 + AFK 两条桶并行记」的思路，以及「空闲超过阈值就不算活跃」的判定方向 |
| Backglance（原 Hindsight） | GPL-3.0 | 日 / 周统计的呈现方式：大数字 KPI + 24 小时分布 + 应用排行 + 「较上期」卡片 |

两者均为各自作者的作品，与本项目无隶属、无赞助、无代码派生关系。本项目采用 GPL-3.0，
与上述项目的许可兼容性无关——**选它是因为作者愿意让改动回流，不是因为被迫**。

> 说明：开发过程中确实把 ActivityWatch 仓库浅克隆到本机做过源码阅读（`aw-tauri/aw-webui` 的 AFK 查询封装），
> 但最终**没有采用**那条技术路线（Tauri + Rust 构建过重），也没有把它的代码带进本仓库。

## 三、运行时依赖

| 依赖 | 版本 | 许可 | 用途 |
| --- | --- | --- | --- |
| [Electron](https://www.electronjs.org/) | 33.x | MIT | 应用外壳、托盘、通知、窗口 |
| [Node.js](https://nodejs.org/) | 18+（开发用 22） | MIT | 主进程运行时 |
| Windows PowerShell 5.1 / [PowerShell 7](https://github.com/PowerShell/PowerShell) | 系统自带 / 7.x | MIT | 运行采集脚本 |
| Win32 API（`user32.dll`） | 系统组件 | 随 Windows | 取前台窗口、窗口类名、空闲秒数 |

没有引入任何原生 Node 模块（`node-gyp` 编译）、没有 Python、没有 ONNX 或 OCR 模型，
因此 `npm install` 之后即可运行，不需要 Visual Studio Build Tools。

## 四、数据与隐私

- 程序不发起任何网络请求；`grep` 一遍源码就能确认没有 `fetch` / `http` 调用。
- 落盘内容只有三项：进程名、空闲秒数、时间戳。窗口类名只用于「这是不是桌面/锁屏」的判断，读完即弃、不写文件；窗口标题全文既不读也不存。
- 数据写在 `%APPDATA%\screen-ledger\data`，删目录即清零。

## 五、协议

- 主协议：GNU GPL-3.0（`GPL-3.0-only`），全文见 [LICENSE](LICENSE)。
- 附加条款（署名三条）：[ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md)，依据 GPL-3.0 第 7 条 (b) 项。
- 版权：`Copyright (C) 2026 屏幕时间账本项目作者`。
