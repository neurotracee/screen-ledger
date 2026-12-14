# 代码签名状态 · Code signing status

**当前发布的 `ScreenLedger.exe` 没有代码签名（unsigned）。** 用户首次运行会看到 Windows SmartScreen 的「Windows 已保护你的电脑」，点「更多信息 → 仍要运行」即可继续。`使用说明.txt` 和 README 里都写了这一步。

## 为什么没有签名

1. 2026-12-14 向 [SignPath Foundation](https://signpath.org/)（免费为开源项目提供签名）提交了申请，**未获批准**，因此没有免费的托管签名可用。
2. 商业证书需要付费，并以个人或组织身份完成实名核验，目前尚未办理。

## 不签名意味着什么

- **不影响程序功能**：计时、统计、开机自启、导出报告都和签名无关。
- **首次运行有提示**：SmartScreen 会对「下载量少 + 无签名」的 exe 弹窗告警，这是提示而不是拦截。
- **无法自证未被篡改**：没有数字签名，用户无法从文件属性判断 exe 是否被第三方改过。所以本项目用「代码公开 + 产物由脚本从源码构建」代替签名背书：
  - CI 构建：`.github/workflows/build.yml`（`npm ci` → `npm run dist` → 便携目录与 zip）
  - 本地等价命令：`node scripts/pack-manual.js` → `pwsh scripts/prepare-portable.ps1`
  - 发布前自检：`pwsh scripts/verify-package.ps1`（体积上限、压缩包文件名编码、图标各尺寸透明度等）

## 如果将来拿到证书

签名只对 **从本仓库源码构建** 的产物进行，不接受手工上传的二进制替换已发布文件。候选：Certum Open Source Code Signing（个人开发者 + 公开开源项目，云签名约 €49/年），或其他 CA 的个人 / 组织代码签名证书。届时本节与 README 同步更新。

## 隐私说明

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

具体地说：程序默认不联网，只在本机记录前台窗口；唯一的外发请求是「检查更新」——你点一次，或者你打开「启动时自动检查更新」，才会去读 GitHub / Gitee 的公开版本号，不发送任何使用数据、不读屏幕内容。数据保存在 `%APPDATA%\screen-ledger\data`，删目录即清零。

## 许可证

GPL-3.0（附加署名条款见 [ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md)），不使用任何商业双许可，包内不含闭源组件（Electron / Chromium / Node 属于 GPL v3 第 1 条意义上的 System Libraries（系统库））。