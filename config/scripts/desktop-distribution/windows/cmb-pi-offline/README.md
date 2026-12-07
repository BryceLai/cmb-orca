# Pi Windows x64 离线安装包

## 内网安装

1. 从 CMB 内网软件渠道领取 `CMB-Pi-1.8.0-r3-windows-x64.zip` 和对应的 `.sha256` 校验文件。
2. 用 `Get-FileHash -Algorithm SHA256 .\CMB-Pi-1.8.0-r3-windows-x64.zip` 校验摘要，然后解压到本地目录。
3. 在解压目录用 64 位 Windows PowerShell 运行 `.\Install-Pi.ps1`。安装在当前用户的 `%LOCALAPPDATA%\CMB\Pi` 下，并将当前用户 `PATH` 中旧版 CMB Pi 和随附 Bash 的路径换成新版，保留其他路径的顺序。全程使用包内文件，无需管理员权限、Node.js 或 npm。
4. 完全退出 Orca，再从资源管理器重新打开。用新开的 PowerShell 运行 `(Get-Command pi).Source` 和 `pi --version`（应为 `1.8.0`）。若旧终端仍继承原来的 PATH，关闭它再打开。若新进程仍拿到旧 PATH，注销 Windows 后重新登录。若系统已装其他 Pi，先确认解析到本次安装的 `pi.exe`。
5. 在 Orca 的「设置 → Agent」确认检测到 Pi，再分别从聊天和终端启动。内网模型沿用 Pi 的本地模型配置。

卸载时先退出 Orca，从当前用户 PATH 删除这个版本的 `pi` 和 `git\bin` 两项，再删除对应的版本目录。Pi 的模型配置和会话保存在独立的用户目录中。

`r3` 是安装包修订号，修复 Portable Git 解压，Pi 本身仍为 `1.8.0`。

## 准备内网制品

`manifest.json` 固定了 Pi 独立发行版、Portable Git 和 Pi MIT 许可证的文件名、来源和 SHA-256。Pi 独立版含 Bun 运行时及随包资源，Portable Git 提供 Pi 原生 Windows 所需的 Bash。

在联网的制品准备机按清单下载三个文件，将许可证保存为 `Pi-LICENSE.txt`。在 PowerShell 中运行 `./Build-PiOfflinePackage.ps1 -InputDirectory <下载目录> -OutputDirectory <现有输出目录>`，输出校验过的离线 ZIP 和 ZIP 的 SHA-256 文件。保持厂商制品在 Git 工作区的忽略目录或内网制品库中。

内网分发时保留 Pi MIT 许可证和 Portable Git 原包中自带的许可与声明。按 Portable Git 所含 GPL 组件的分发条款准备对应源码和构建脚本，并走企业软件分发流程。对应组件的版本清单见 Portable Git 解包后的 `etc/package-versions.txt`，源码入口见 [Git for Windows 技术说明](https://gitforwindows.org/technical-overview.html)。

发布前，在干净的 Windows x64 用户环境中切断公网，使用最终 ZIP 完成安装、检测、聊天及终端启动。用终端中的 Pi 执行 `!printf 'Bash OK\\n'`，再用内网模型完成一个聊天回合。记录 ZIP 摘要、实际解析到的 `pi.exe`、Orca 及其启动流程的网络记录。
