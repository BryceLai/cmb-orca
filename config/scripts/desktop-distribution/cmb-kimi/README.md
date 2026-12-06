# Kimi Code Windows x64 离线安装

1. 从 CMB 内网制品渠道领取 ZIP 和同名 `.sha256` 文件。用 `Get-FileHash -Algorithm SHA256 <ZIP 路径>` 核对 ZIP 摘要后解压。
2. 在普通用户 PowerShell 中切换到解压目录，运行 `.\Install-Kimi.ps1`。脚本先校验包内两个安装文件，再在需要时使用随包的 Git for Windows 安装 Git Bash。Kimi CLI 装到 `%LOCALAPPDATA%\CMB\KimiCode\bin`，该目录会加入当前用户 PATH。版本、来源和每个文件的 SHA-256 见同目录的 `manifest.json`。
3. 打开新的 PowerShell，执行 `Get-Command kimi` 和 `kimi --version`。完全退出 Orca，从开始菜单或资源管理器重新打开，在「设置 → Agents」检查检测结果，再试开 Kimi 聊天和终端。如果新窗口仍继承旧 PATH，可注销并重新登录 Windows。
4. 已有 Kimi 安装仍按原 PATH 顺序或 Orca 的「命令」配置优先使用。若要切换到随包版本，在「设置 → Agents → Kimi」将命令设为新安装的 `kimi.exe` 的完整路径。继续使用既有的 Kimi 配置和内网模型地址。

如果 PowerShell 拒绝运行脚本，请先检查 `Get-ExecutionPolicy -List`。受公司策略管理的机器使用内网渠道提供的签名脚本。若是未设置执行策略的验收机，可在当前 PowerShell 窗口运行 `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned`。校验 ZIP 摘要后，如解压的脚本带有下载标记，可对该脚本运行 `Unblock-File -LiteralPath .\Install-Kimi.ps1`。

在干净的 Windows x64 用户环境断开公网，按上述步骤实测。另用带既有 Kimi 配置的用户测试升级，并记录 Orca 进程在启动、打开 Agent 设置以及后台检查窗口中的出站请求。
