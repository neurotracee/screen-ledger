# Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

## 说明

Windows 版 `ScreenLedger.exe` 的代码签名由 SignPath Foundation 提供的证书签发，签名在 SignPath.io 的 HSM（硬件安全模块）中完成，私钥不会离开对方的环境。证书的持有者是 SignPath Foundation，它用自己的名义为这个项目的自动构建产物背书——签名等于声明「这个 exe 是由下面这个仓库的源码，经 CI 自动构建出来的」。

This program is built and signed automatically from the source code in this repository. No manually uploaded binaries are signed.

## 团队角色

- Committers and reviewers（可提交与审阅代码）：[@neurotracee](https://github.com/neurotracee)
- Approvers（批准每次签名请求）：[@neurotracee](https://github.com/neurotracee)

单人项目，所有改动都经过同一个维护者；每次签名请求需要手工批准，不会自动放行。

## 隐私说明

This program will not transfer any information to other networked systems unless specifically requested by the user or the person installing or operating it.

具体地说：程序默认不联网，只在本机记录前台窗口；唯一的外发请求是「检查更新」——你点一次，或者你打开「启动时自动检查更新」，才会去读 GitHub / Gitee 的公开版本号，不发送任何使用数据、不读屏幕内容。数据保存在 `%APPDATA%\screen-ledger\data`，删目录即清零。

## 构建与签名流程

1. GitHub Actions 在 `windows-latest` 上从源码构建：`npm ci` → `electron-packager` → `scripts/prepare-portable.ps1` 生成便携目录与 zip。
2. 未签名的 zip 作为构建产物上传到 Actions。
3. GitHub Actions 调用 SignPath 的签名接口提交签名请求，维护者在 SignPath 后台手工批准。
4. 签名后的产物从 SignPath 取回，作为 Release 附件发布。

工作流文件见 [`.github/workflows/build.yml`](.github/workflows/build.yml)，签名产物配置见 [`.signpath/artifact-configuration.xml`](.signpath/artifact-configuration.xml)。

## 许可证

GPL-3.0（附加署名条款见 [ADDITIONAL-TERMS.md](ADDITIONAL-TERMS.md)），不使用任何商业双许可，包内不含闭源组件（Electron / Chromium / Node 属于 GPL v3 第 1 条意义上的 System Libraries（系统库））。