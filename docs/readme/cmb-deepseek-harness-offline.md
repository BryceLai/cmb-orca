# DeepSeek Harness Windows x64 离线安装

从内网软件分发渠道领取 `cmb-deepseek-harness-0.20.2-win-x64-offline.zip`。其中的安装程序沿用 [dsh-TUI v0.20.2 发布页](https://github.com/ccch1mneyyy/dsh-TUI/releases/tag/v0.20.2)的 `dsh-tui-setup-win-x64.exe`，上游构建提交为 `55b33aea793f34e3cab48a5579f3e7595031e72e`。

| 内含组件                       | 版本       | 来源                                                                                 |
| ------------------------------ | ---------- | ------------------------------------------------------------------------------------ |
| 聊天命令 `dsh` 及 ACP 运行依赖 | 0.2.2-rc.5 | [官方 DeepSeek Harness](https://www.npmjs.com/package/@deepseek-ai/dsh/v/0.2.2-rc.5) |
| 终端命令 `dsh-tui` 及运行依赖  | 0.20.2     | [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI/releases/tag/v0.20.2)               |
| Node.js（Windows x64）         | 24.16.0    | [Node.js](https://nodejs.org/dist/v24.16.0/)                                         |
| pnpm                           | 11.21.0    | [pnpm](https://www.npmjs.com/package/pnpm/v/11.21.0)                                 |

1. 解压 ZIP。在 PowerShell 运行 `Get-FileHash -Algorithm SHA256 .\dsh-tui-setup-win-x64.exe`。摘要应为 `9b7d48bc2bcdbd457768ab9f841528501e13a70f37f58654c25d0d48c6cecc76`，与 [上游 SHA256SUMS](https://github.com/ccch1mneyyy/dsh-TUI/releases/download/v0.20.2/SHA256SUMS)一致。
2. 退出 Orca。以当前 Windows 用户运行解压出的安装程序。安装器会准备两条命令和 TUI 配置，把命令目录加入当前用户 PATH。干净环境下默认命令目录为 `%APPDATA%\npm`，安装无需管理员权限。
3. 从 Windows 开始菜单打开一个新 PowerShell 窗口，运行 `Get-Command dsh, dsh-tui`、`dsh --version` 和 `dsh-tui --version`。如果命令路径指向其他安装，按安装器提示检查 PATH 顺序。
4. 重新打开 Orca。在「设置 → Agents」确认 DeepSeek Harness 已被识别。在本地项目分别启动聊天和终端，聊天使用 `dsh --profile acp`，终端使用 `dsh-tui`。模型沿用 DeepSeek Harness 里的内网配置。

维护人员验收时使用没有 DSH、Node.js、pnpm 或相关用户缓存的 Windows x64 账户，断开公网后按以上步骤操作。记录命令位置和版本，验证聊天和终端各完成一次启动，并记录 Orca 进程在缺失、首次使用和后台检查期间有无访问公网。

内网分发时随包保留本说明和安装程序摘要，记录实际分发 ZIP 的 SHA-256。
