# CMB 内网桌面版维护手册

内网桌面版从 Orca [v1.4.290](https://github.com/stablyai/orca/releases/tag/v1.4.290) 开始维护。上游标签指向 `5c2e28d1e17ae3f61c89ba78c667e685485e3dab`，本仓库的 `codex/base-v1.4.290` 保存这份原始基线。

本分支只交付内网桌面应用。iOS、Android、mobile Web 和独立 Remote Orca Server 已退出分发。桌面移除了 Orca Relay、手机配对、远程 Server 和 SSH 主机入口，也不会重新连接旧配置中的外部主机。旧配对和 SSH 主机记录保存在原用户数据里。

桌面保留本地项目、终端、Agent、MCP，以及它们调用的本机 CLI。Git 仍可通过系统 Git 使用公司的 SSH 仓库地址。工作区、项目、Bot、自动化和技能安装使用本机。Windows 上可以继续在本机项目中使用 WSL 终端和项目运行环境。Orca 托管的 WSL 主机与临时 VM 配方已退出桌面版，桌面不会重连旧主机。已有主机与工作区记录仍保存在用户数据中，使用这些项目时需在旧版本迁回本机，或重新添加本机可访问的项目目录。

## Orca Cloud 与 AI 厂商账户

首版构建默认关闭 Orca 账号及云分享，保留本机 Skills、Bot、Agent 及工作区。要验证后续自建服务，在构建或者启动开发实例前设置 `ORCA_CMB_CLOUD_ENABLED=1`，并重新构建 Electron 和 CLI。对接时还需配置内网认证地址和客户端 ID、实现 Orca 会话接口，并为自建域名更新分享服务地址及允许列表。首版部署请勿下发要求 Orca 云登录的 `requireSignIn` 或 `allowedOrgIds` 策略。

内网桌面版已移除内置 AI 厂商的账号管理、登录和订阅额度轮询。本地 Agent 仍可使用自身的内网配置，未来接入内网厂商时可复用 `QuotaSnapshot` 数据契约。

后续接入内网厂商额度查询时，在 Electron 主进程里对接厂商的只读接口，将结果转换成 [QuotaSnapshot](../../src/shared/agent-usage/rate-limits/rate-limit-types.ts)。它支持额度窗口、重置时间、按模型分组的额度、余额和查询状态。接入时由内网适配提供读取入口。旧厂商的 `rateLimits:*` IPC、账号管理 RPC 和 `orca account` 命令已移除。旧用户数据仍可用于本地 Agent 启动和历史会话读取。

## 支持的 Agent

内网桌面版支持 Pi（`pi`）、Qwen Code（`qwen-code`）、Kimi（`kimi`）和 DeepSeek Harness（`dsh`）。设置、终端启动、原生聊天和 CLI 共同使用 [支持名单](../../src/shared/agent-launch/catalog/shipped-agent-roster.ts)。旧版默认 Agent 退出名单后会回到自动选择，已有会话文件和终端配置继续保留。

内网版按支持名单发现 Agent MCP 配置并扫描 Agent 会话。全局会话搜索目前支持 Pi、Kimi 和 DeepSeek Harness 的会话格式。项目通用的 `.mcp.json` 仍可在设置中查看，旧用户文件和会话保留。内网包不再带 Claude Agent SDK、远程 Server 模板，以及 Claude、Codex、OpenCode 的 WSL 辅助程序。WSL 本地终端所需的通用钩子和浏览器网络中继仍随包提供。

DeepSeek Harness 的独立制品、校验值及安装验收步骤见 [Windows x64 离线安装说明](cmb-deepseek-harness-offline.md)。

## 分支与配置

| 分支                | 用途                                                             |
| ------------------- | ---------------------------------------------------------------- |
| Fork 的 `main`      | 跟踪上游 `stablyai/orca:main`。                                  |
| `cmb/main`          | 内网桌面版交付分支。功能改动和版本升级通过以它为目标的 PR 合入。 |
| `codex/sync-main-*` | 从 `cmb/main` 创建，试合并上游主线，提前发现冲突。               |
| `codex/upgrade-*`   | 从 `cmb/main` 创建，合并确切的上游正式版标签。                   |

以下命令假设 `origin` 指向上游，`fork` 指向承载 `cmb/main` 的 Fork。先用 `git remote -v` 核对。若直接克隆了 Fork，默认的 `origin` 会指向 Fork，可以执行以下命令对齐名称。

```sh
git remote rename origin fork
git remote add origin https://github.com/stablyai/orca.git
git fetch origin main
git fetch fork cmb/main
git switch --track fork/cmb/main
```

优先复用 Orca、Agent 和项目已有的配置入口。把模型地址、内网 Git、私有制品库和发布签名等环境配置从通用代码变更中剥离。GitHub Fork 是公开仓库，私有适配源码放在内网私有 Git，凭据、真实内网地址和签名材料由内网配置或凭据系统管理。修改应用时，一个 PR 处理一项适配，便于升级时逐项检查。

## 同步上游主线

在干净的工作树上更新远端引用，使用普通推送快进 Fork 的 `main`。如果 Git 拒绝快进，先查 Fork 主线是否有独立提交。

```sh
git fetch origin main
git fetch fork main cmb/main
git push fork refs/remotes/origin/main:refs/heads/main
```

需要提前检查兼容性时，另建预演分支。分支名可用上游提交短 SHA，下面用 `preview` 举例。

```sh
git switch -c codex/sync-main-preview fork/cmb/main
git merge --no-ff origin/main
timeout 900 pnpm check:changed --base=fork/cmb/main
```

遇到冲突时，先读上游变更和内网适配提交，再逐文件解决。要放弃这次仍在进行的合并，可以执行 `git merge --abort`。预演结果用于记录冲突和验证范围，正式升级从下面的 Release 流程开始。macOS 需要在 PATH 中提供 GNU `timeout`，Windows 可在配有该命令的 Git Bash 中执行检查。

## 升级到正式 Release

1. 在[上游 Releases](https://github.com/stablyai/orca/releases)选择正式版本，记录标签和发布页对应的完整 commit SHA。上游 Release 可能含有主线尚未收录的修复或回退，升级时按标签取代码。
2. 从最新的 `fork/cmb/main` 创建升级分支，合入该标签解析出的提交。以下变量使用当前基线演示，实际升级时将 `release` 和 `expected_commit` 一起替换。

```sh
release=v1.4.290
expected_commit=5c2e28d1e17ae3f61c89ba78c667e685485e3dab

git fetch origin "refs/tags/$release:refs/tags/$release" &&
git fetch fork cmb/main &&
test "$(git rev-parse "refs/tags/$release^{commit}")" = "$expected_commit" &&
git switch -c "codex/upgrade-$release" fork/cmb/main &&
git merge --no-ff "$expected_commit"
```

3. 解决冲突后，先复查桌面设置、添加主机菜单、CLI 和发布工作流仍符合本分支的裁剪范围，再按新版本的锁文件和工具链重新准备依赖。完成编辑后运行一次 `timeout 900 pnpm check:changed --base=fork/cmb/main`。升级分支完成打包和目标内网验收后，推送分支，提交以 `cmb/main` 为目标的 PR。升级 PR 保留合并历史，让上游发布提交成为 `cmb/main` 的祖先。
4. 在合入后的提交上构建或确认最终制品确实来自同一个提交。验收后打独立的内网标签，例如 `cmb-v1.4.290.1`，并记录上游标签和 SHA、内网标签和 SHA、平台及架构、构建工具版本、制品文件名、签名状态和 SHA-256。将安装包与记录一起发布到内网制品库。

## 离线打包

### 直接导入上游安装包

适用于原样使用上游桌面版。在可联网环境从已选定的 Release 下载目标平台和架构的安装包，核对上游提供的摘要或平台签名，生成 SHA-256 交付记录，再将原包和记录一并导入内网。目标机器仍需准备实际使用的 Agent、模型访问和内网项目工具。

### 从内网分支构建

按目标操作系统和架构准备构建机。当前基线使用 Node 24、`package.json` 指定的 pnpm 12.18.0 和 `config/.bun-version` 指定的 Bun 1.4.4。升级时以新提交中的声明为准。平台工具链和跨架构准备见[开发环境说明](../development.md)。

| 目标          | 构建命令               | 平台准备                                                                                                    |
| ------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- |
| Windows x64   | `pnpm build:win`       | Python 3、Visual Studio C++ Build Tools 和 Windows SDK。原生组件按构建步骤准备 Rust。                       |
| Windows arm64 | `pnpm build:win:arm64` | 另备 ARM64 C++ 工具及目标平台的原生包。                                                                     |
| macOS         | `pnpm build:mac`       | Xcode/Swift。默认打包覆盖 x64 和 arm64，先准备两个架构的包。                                                |
| Linux         | `pnpm build:linux`     | C/C++ 工具链、Python 3、Electron 系统库及构建 Wayland 剪贴板助手用的 Docker。按发行版准备打包工具和运行库。 |

1. **预热目标构建环境。** 在可联网或拥有内网镜像的同平台构建机上，用发布提交的根锁文件执行 `pnpm install --frozen-lockfile`。目标命令跨架构时，按开发文档使用 `pnpm install:release`。桌面分支只安装根工作区。
2. **收集实际构建资产。** 在预热环境执行目标打包命令，确保已准备 pnpm store、Electron 和 electron-builder 缓存、平台原生二进制、打包工具、所需 Docker 镜像，以及实际会下载的其他资产。记录当时的缓存和镜像版本。手机 App、手机签名和原生移动 SDK 可省。
3. **在受限网络重跑。** 将上述资产导入同平台的干净构建环境。普通安装用 `pnpm install --offline --frozen-lockfile`，跨架构安装用 `pnpm install --offline --frozen-lockfile --cpu=current,x64,arm64`。随后执行目标打包命令。`--offline` 约束 pnpm 取包，生命周期脚本和打包器仍可能访问网络，需在断公网或仅允许内网制品源的环境验证完整构建。遇到缺项时补齐对应平台的缓存或镜像，再从干净环境重跑。
4. **签名、验收、发包。** 从 `dist/` 取对应平台的产物，按内网分发规则完成签名后生成 SHA-256。在目标机器验收安装、启动、内网 Git、Agent / 内网模型和终端，在干净用户目录测试首次安装，再用有数据的测试配置验证升级。保留上一版签名安装包和安装前的数据备份，回退时先确认旧版本能读取当前配置，必要时恢复对应备份。

在 PowerShell 可用 `Get-FileHash -Algorithm SHA256 <安装包>` 校验摘要，macOS 可用 `shasum -a 256 <安装包>`，Linux 可用 `sha256sum <安装包>`。官方发布工作流使用上游账号及发布资源。内网构建关闭上游更新检查和版本切换。由内网渠道分发并安装验证过的制品。

### Windows x64 免安装 ZIP

交付物是完整的 `win-unpacked` 目录压缩包。解压到有写入权限的本地目录后，从该目录运行 `Orca.exe`。需要保留 `resources` 和相邻 DLL 等文件。应用数据仍使用 Windows 用户配置目录，迁移应用数据要单独处理。上面的 `pnpm build:win` 走常规 NSIS 安装器；免安装 ZIP 走 electron-builder 的目录目标。

首版运行时资源的交付范围见 [CMB Windows 桌面版按需交付离线资源](../adr/0001-cmb-desktop-offline-resources.md)，术语见 [CMB 内网桌面交付术语表](cmb-desktop-glossary.md)。下面的验证记录按各自所列提交与场景为准。

构建机使用 Windows x64 和 x64 Node。准备 PowerShell 7.4+、Git、Python 3、Visual Studio C++ Build Tools（MSVC 和 Windows SDK）、Rust/Cargo 的 `x86_64-pc-windows-msvc` 工具链，以及 Windows 自带的 `tar.exe`。工具链、依赖缓存及打包器的下载资产应按同一 Windows 版本和架构准备。

| 缓存或预装项                                                                                  | 用途                                                                                                                     |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| pnpm store 和已装好的固定版本 pnpm                                                            | 还原根工作区，保留补丁与安装脚本所需依赖。                                                                               |
| Cargo registry（索引和 crate 内容）和 MSVC Rust 工具链                                        | 构建 CLI launcher、Agent hook 及随包编译的原生辅助程序。                                                                 |
| Electron Windows x64 ZIP、Electron 下载缓存、Node/Electron 头文件及 electron-builder 下载缓存 | 将已校验的 Electron ZIP 显式交给打包器。原生编译还用到与 Node/Electron 版本匹配的头文件，Windows 还需对应的 `node.lib`。 |
| Windows SDK、Python、Git 和已缓存的编译器/打包二进制                                          | 支持原生模块安装与打包。缓存放在构建账户能访问的位置，记录预热时的目录和实际版本。                                       |

在联网预热时将与当前 `electron` 包版本对应的官方 `electron-v<版本>-win32-x64.zip` 放入构建资产目录，并将 `CMB_BUILD_ASSETS` 指向该目录。保存运行时安装用的 Electron 下载缓存和显式交给打包器的 ZIP。预热和离线轮可用相同的 `ELECTRON_CACHE` 和 `ELECTRON_BUILDER_CACHE` 路径；在其他机器上恢复缓存时，用目标构建账户可访问的目录。随后从待交付提交执行以下步骤。离线验证用相同提交的新工作树，保留上表的共享缓存和工具链，在内网镜像或阻断构建进程公网访问后重跑。离线轮给安装命令加上 `--offline`，并设置 `$env:CARGO_NET_OFFLINE = 'true'` 和 `$env:npm_config_offline = 'true'`。如果缺缓存，记录失败的命令、找不到的资产及其版本，补齐后再次从新工作树验证。

联网预热时也按 [scrcpy 固定版本与摘要](../../src/shared/emulator/scrcpy-server-release.json) 准备服务端资产。将 [scrcpy v2.4 Release](https://github.com/Genymobile/scrcpy/releases/tag/v2.4) 的服务端原件存为 `scrcpy-server-v2.4`，将[同一标签的许可证](https://raw.githubusercontent.com/Genymobile/scrcpy/v2.4/LICENSE)存为 `scrcpy-LICENSE.txt`，均放进 `CMB_BUILD_ASSETS`。升级时按清单中的版本替换两个下载地址和服务端文件名。打包会核对二者的 SHA-256，并在 `resources/scrcpy/` 中保留 JAR 和许可证。Android SDK、`adb` 和设备驱动沿用开发机安装。设置 `CMB_WINDOWS_OFFLINE=1` 明确选择 CMB Windows x64 打包。此模式要求 `CMB_BUILD_ASSETS` 提供固定摘要的 scrcpy 资产，并在包内 `package.json` 写入 `cmbOfflineAndroid: true`，供投屏、听写和交付校验识别。Windows runner 也须同时导出这两个变量。

```powershell
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$env:ORCA_BACKGROUND_LAUNCH = '1'
$env:CMB_WINDOWS_OFFLINE = '1'
$env:ORCA_TELEMETRY_DISABLED = '1'
$env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
$env:TrackFileAccess = 'false'
$env:NODE_OPTIONS = '--max-old-space-size=4096'

pnpm install --frozen-lockfile

$electronVersion = node -p "require('./package.json').devDependencies.electron"
$archive = "electron-v$electronVersion-win32-x64.zip"
$runtimeZip = Join-Path $env:CMB_BUILD_ASSETS $archive
$expected = node -p "require('electron/checksums.json')['$archive']"
if ((Get-FileHash $runtimeZip -Algorithm SHA256).Hash -ne $expected) {
    throw 'Electron ZIP SHA-256 mismatch'
}

pnpm build:release
pnpm ensure:electron-runtime
pnpm exec electron-builder --config config/electron-builder.config.cjs --win --x64 --dir --publish never "--config.electronDist=$runtimeZip"
if (-not (Test-Path dist/win-unpacked/Orca.exe)) { throw 'Missing Orca.exe' }
tar.exe -a -cf dist/cmb-orca-win-x64-portable.zip -C dist/win-unpacked .
$zip = Get-Item dist/cmb-orca-win-x64-portable.zip
node config/scripts/desktop-distribution/windows/cmb-scrcpy-resources.cjs $zip.FullName
[ordered]@{
    source = (git rev-parse HEAD)
    sizeBytes = $zip.Length
    sha256 = (Get-FileHash $zip.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    electronZip = $archive
    electronSha256 = (Get-FileHash $runtimeZip -Algorithm SHA256).Hash.ToLowerInvariant()
} | ConvertTo-Json | Set-Content dist/build-verification.json
```

上述命令适用于构建验证包。正式内网发布按企业规则签署解压目录中的指定可执行文件和组件，再压缩并计算最终 ZIP 的 SHA-256。目标机仍需验证从 ZIP 解压启动、终端、内网 Git 和所选 Agent。启用强制签名或应用白名单的内网机器使用企业认可的签名与分发渠道。

#### Orca 启动与后台请求

| 请求归属              | 原触发条件与目的地                                                                    | CMB 桌面版                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 主进程桌面更新        | 启动后检查、定时检查和更新提示，访问 GitHub Releases 与 `orca.dev`                    | 沿用 CMB 桌面更新开关                                                                                          |
| 主进程托管 WSL 策略   | Windows 打包版且托管 WSL 启动门开启时，启动后及定时刷新 GitHub Releases 策略          | 跳过刷新。普通本机 WSL 终端沿用本机发行版和 Shell 设置                                                         |
| 主进程 Agent 状态规则 | 打包版启动、刷新设置变更和定时检查，访问 GitHub Releases                              | 可读取随包规则、本地覆盖和符合版本条件的本地缓存                                                               |
| Orca 管理的 Agent CLI | 桌面启动后或启动聊天时检查已安装 CLI，使用各 Agent 的发布源及 GitHub 上的模型版本清单 | 停止后台版本检查与 Orca 管理副本的自动更新                                                                     |
| PostHog 遥测          | 首个窗口启动后初始化，使用 `us.i.posthog.com`                                         | 关闭发送。旧配置中的同意状态无法恢复发送                                                                       |
| Electron Crashpad     | 启动时启用崩溃捕获                                                                    | 本地保留转储，上传关闭                                                                                         |
| 主进程 Linear 登录    | 启动约 30 秒后或系统唤醒时，使用旧配置中的登录信息向 `api.linear.app` 刷新到期凭据    | 跳过定时和唤醒刷新                                                                                             |
| GitHub PR 与 CI       | 激活工作区、刷新 PR 卡片和检查状态时，Orca 可经 `gh` 查询 GitHub                      | 调用前拒绝公网 GitHub 和未指定主机的请求。显式配置内网 GitHub 主机后可以继续查询，并关闭子进程的版本检查和遥测 |
| 项目头像和网站图标    | 导入 GitHub 项目时，桌面可能下载仓库头像。旧配置也可能引用 Google 网站图标服务        | 关闭公网图标加载。保留本地图片和显式内网 GitHub 主机的头像                                                     |

使用临时用户目录分别验证首次启动和升级场景。升级样本应启用旧版自动更新、Agent CLI 检查、Agent 状态规则刷新和遥测，并记录启动及至少一分钟的后台网络事件。观察 Orca 主进程、Chromium 网络进程及 Orca 启动的后台命令的目的地，记录被拦截的尝试。通过项目的已配置内网 Git 远端执行一次 Fetch，核对远端引用更新。Windows 上另用已有 WSL 发行版打开普通本机终端，执行一条命令并确认退出状态。

在隔离 Windows runner 上，通过安全日志的进程创建事件（4688）记录 Orca 启动的进程，再按进程 ID 对照防火墙拦截事件（5157）。先用会被拦截的子进程探针确认两种事件能关联。验收旧 GitHub.com 仓库时触发一次 Orca 的 PR 刷新，同时记录对公网的尝试。配置好的内部 Git 远端继续走独立的 Git 通道。

CMB Windows x64 离线包关闭固定 OpenAI 听写。旧配置选中了固定 OpenAI 模型时，进入语音设置会提示导入本地模型。仍可显式配置内网 OpenAI 兼容听写服务。

#### 组装 Windows x64 内网交付目录

桌面免安装包、四个 Agent 安装资源、本地听写资源分别分发。使用下表准备五个独立资源 ZIP。当前制品名、实际版本、来源、使用说明和外层 ZIP 的 SHA-256 见[离线制品清单](../../config/scripts/desktop-distribution/windows/cmb-release-resources.json)。Pi 制品 `1.8.0-r3` 修复 Portable Git 解压，并保留用户 PATH 升级处理。Pi 运行时仍为 `1.8.0`。更新某一项时，按对应说明组包并更新该项的版本、来源、文件名和最终 ZIP 摘要。保留各包的许可证与声明。厂商文件、已组装 ZIP 和交付目录通过内网制品渠道管理。

| 制品             | 制备和使用                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pi               | 用固定版本的 Pi 独立版、Portable Git 和许可文件运行 `Build-PiOfflinePackage.ps1`。解包运行 `Install-Pi.ps1`，重新打开 Orca 后确认路径和版本。[Pi 组包与安装](../../config/scripts/desktop-distribution/windows/cmb-pi-offline/README.md)                                                                                                                   |
| Qwen Code        | 按说明将官方独立 ZIP、`SHA256SUMS`、安装器和说明放到外层 ZIP 根目录。解包运行 `Install-QwenCode.ps1`。[Qwen Code 组包与安装](../../config/scripts/desktop-distribution/windows/qwen-code/README.md)                                                                                                                                                        |
| Kimi             | 按[制备清单](../../config/scripts/desktop-distribution/cmb-kimi/manifest.json)准备厂商文件和许可文本，用 Python 3.11+ 运行 `python3 config/scripts/desktop-distribution/cmb-kimi/build-bundle.py <原厂文件目录> <内网交付暂存目录>`。解包运行 `Install-Kimi.ps1`。[Kimi 安装](../../config/scripts/desktop-distribution/cmb-kimi/README.md)                |
| DeepSeek Harness | 将上游 `dsh-tui-setup-win-x64.exe`、上游摘要和中文安装说明放到 ZIP 根目录。解包后先核对安装程序摘要，再运行安装器。分别核对聊天用的 `dsh` 和终端用的 `dsh-tui`。[DeepSeek Harness 来源与安装](cmb-deepseek-harness-offline.md)                                                                                                                             |
| 本地听写         | 从清单固定修订获取 `SenseVoiceSmall-Q8_0.gguf` 和 `silero-vad-v6.2-F32.gguf`。使用[识别模型清单](../../src/main/speech/speech-model-gguf-downloads.ts)和[辅助模型清单](../../src/main/speech/model-download-catalog.ts)校验摘要。将两个文件、各自许可证和使用说明放在 ZIP 根目录。在「设置 → 语音 → 导入本地模型」直接选择整个 ZIP，待模型就绪后开启听写。 |

用 Node.js 24 和当前工作树依赖运行下列命令。五个独立 ZIP 可放在同一输入目录。桌面输入可使用 Windows runner 的 `cmb-orca-win-x64-offline.zip`，或上述本机构建 ZIP。传入与该 ZIP 对应的构建回执及实际桌面版本。输出目录使用工作树外的新路径，其父目录应已存在。

```powershell
node config/scripts/desktop-distribution/windows/stage-cmb-release.cjs `
    --desktop-zip dist/cmb-orca-win-x64-portable.zip --build-receipt dist/build-verification.json `
    --desktop-version 1.4.290 --resources D:/cmb-resources `
    --output D:/cmb-release/windows-x64
```

可附加 `--build-evidence <构建记录URL>`。命令校验桌面 ZIP 的字节数、SHA-256、根目录 AMD64 `Orca.exe`、`resources/app.asar` 内的 CMB 离线标记及桌面版本，以及包内 scrcpy，校验五份资源 ZIP 的 SHA-256，再产出可单独分发的六份 ZIP、各自的 `.sha256`、原始 `build-verification.json` 和汇总的 `release-receipt.json`。桌面 ZIP 在输出目录统一命名为 `cmb-orca-win-x64-portable.zip`，ZIP 字节保持原样。校验失败时不会写出交付目录。正式分发以实际 ZIP 为准。签名或重压缩后生成对应构建回执，并按新摘要记录最终包验证结果。

#### Windows x64 运行验收凭据

以同一份 `release-receipt.json` 关联离线构建、模拟 CLI 回归和 Windows 实机操作。每条凭据记录桌面构建提交、所用 ZIP 的 SHA-256、Windows 版本及架构、用户配置场景、实际结果和日志或截图链接。尚未执行的项目标记为待验证，并写明缺少的条件。

| 场景           | 记录内容                                                                                                                                                                                                                    |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 离线构建       | 保留构建回执、工具链版本、离线安装日志和断网探针结果，核对桌面 ZIP、AMD64 原生入口及随包 scrcpy。                                                                                                                           |
| 干净用户与升级 | 从最终 ZIP 解包启动。用本机终端执行命令，按已配置的内网 Git 远端执行 Fetch。另用旧版样本验证设置、自定义资源、插件和扩展迁移。                                                                                              |
| Agent          | 模拟 CLI 单独记录入口回归。真实验收在断公网的干净用户环境按包内说明安装四个 Agent。重开 Orca，记录各命令实际路径和版本，再启动聊天和终端。DSH 分别记录 `dsh` 和 `dsh-tui`。                                                 |
| Skills         | 在原生 Windows「设置 → Orca CLI」和「设置 → Computer Use」实际安装随包技能。核对安装文件及 Agent 发现结果，确认 Browser Use 复用 Orca CLI Skill。把一个团队 Skill 放在用户或项目的 Agent Skills 目录并从 Orca 查找。        |
| 本地听写       | 导入正式资源 ZIP，确认两个模型就绪，开启听写并记录一次实际录音的转写结果。用损坏或缺文件的测试 ZIP 验证拒绝导入且旧模型仍可使用。                                                                                           |
| Android 投屏   | 用已准备好 `adb` 的 Android 设备和无 Orca 投屏缓存的用户打开画面。记录随包 scrcpy 版本及投屏结果。另用一份测试解包目录移走 JAR，验证出现恢复完整 ZIP 的提示。                                                               |
| 插件及扩展     | 验证随包或本地目录插件可用、本地浏览器扩展可导入。记录旧用户配置中的插件与扩展能否继续使用。                                                                                                                                |
| 公网请求       | 在干净和升级环境覆盖启动、各功能首次使用和至少一分钟后台窗口。记录按进程归属的连接目标及防火墙拦截事件。先用已知会被拦截的探针确认审计有效。Orca 发起的任何公网连接尝试均判失败，Agent 进程自身请求及用户主动操作分别记录。 |

#### 2026-12-07 Windows x64 交付验收

- 桌面 ZIP 使用源码 `a28ffa91a69b5db0d28c6893a5031e31fabcc418` 构建。Windows x64 runner 在阻断公网出站的环境下从新检出目录重建，并从最终 ZIP 解包启动。核对 AMD64 入口及随包 scrcpy 2.4 服务端和许可证。ZIP 摘要见制品内的 `build-verification.json`。[构建和验收运行](https://github.com/BryceLai/cmb-orca/actions/runs/47689849513)
- Windows runner 在断公网时实际安装 Qwen Code 0.29.5 并验证用户 PATH。四种 Agent 的桌面入口使用模拟 CLI 验证。设置页实际安装了 Orca CLI 和 Computer Use 内置 Skills。后台观察 65 秒，Windows 防火墙审计记录 12 次探针拦截和 0 次由受监控的 `Orca.exe` 发起的公网连接尝试。当轮按可执行文件路径筛选事件，`gh` 等后台子进程的事件未被统计。[截图和运行凭据](https://github.com/BryceLai/cmb-orca/actions/runs/47689849513/artifacts/16004867820)
- macOS 验证了使用 SenseVoice 和 Silero VAD 资源 ZIP 导入后实际转写录音，拒绝损坏资源后保留已安装模型。本地验证还覆盖插件安装、浏览器扩展加载和 Git 回环地址 Fetch。五份独立资源的版本和摘要见[独立制品清单](../../config/scripts/desktop-distribution/windows/cmb-release-resources.json)。
- 本轮按当前可用环境验收。Android 真机画面、企业签名、目标内网 Git 和 Agent 模型联调留待迁移验收。

#### 2026-12-07 审查修订版

- Windows x64 包由 `ac5c8d2d34cd72142184940f2f0de291eb2c4f1a` 断网重建，校验包内 scrcpy 和 Windows x64 程序入口。重新组装桌面、Pi r3 及其他四份独立资源，六份 ZIP 的 SHA-256 均已核对。DevAgent 随当前 CMB 基线保留，由用户自行安装。[构建回执与产物](https://github.com/BryceLai/cmb-orca/actions/runs/47728097496)
- Windows runner 使用断网环境验证了 Pi 1.8.0、Qwen Code 0.29.5、Kimi 2.9.0、DSH 0.2.2-rc.5 和 DSH TUI 0.20.2 的真实安装、用户 PATH 和命令版本。该轮结果记录的是安装与命令发现。[安装记录](https://github.com/BryceLai/cmb-orca/actions/runs/47727034814/artifacts/16020003943)
- 源码 `ac5c8d2d34c` 的桌面 ZIP 通过原生 Windows 的真实 Agent 识别、两个内置 Skills 实装、项目 Skill 发现、模型 ZIP 导入及录音转写，以及本地插件和浏览器扩展导入。扩大审计后发现一次被防火墙阻断的 GitHub HTTPS 连接，触发了公网项目图标修订。[运行验收与网络事件](https://github.com/BryceLai/cmb-orca/actions/runs/47732108517/artifacts/16022676942)
- 公网图标修订版从源码 `fe5717d8dc93a27855737c3ae11917235af1a7ee` 断网重建。Windows x64 复测通过四个 Agent 的真实安装和发现、两个内置 Skills 的设置页安装、项目 Skill 发现、模型 ZIP 导入、录音转写、本地插件和扩展导入。错误模型 ZIP 被拒绝，已有模型保留。干净与升级配置各观察 65 秒，关联 163 条进程记录，记录 12 次探针拦截，Orca 及其后台子进程公网连接尝试为 0 次。[构建回执](https://github.com/BryceLai/cmb-orca/actions/runs/47734139966/artifacts/16022729507) · [Windows 复测凭据](https://github.com/BryceLai/cmb-orca/actions/runs/47734139966/artifacts/16024475628)

#### 2026-12-06 内网版 Windows x64 构建验证

- 构建源为 `cmb/main` 的 `3f1692f1b6af00ab6f495e7d8480930fad1cb163`。使用 GitHub Actions `windows-2022` x64，Node 24.22.3、pnpm 12.18.0、Electron 45.4.1 和 electron-builder 26.15.3。联网预热覆盖锁文件依赖、Rust 原生编译、Node 头文件与 `win-x64/node.lib`、Electron ZIP 和打包器缓存。[构建日志](https://github.com/BryceLai/cmb-orca/actions/runs/47658974606)
- 离线轮从同一提交的新工作树开始。Windows 防火墙默认阻断出站，仅放行 CI 控制进程和 DNS。Node 到 npm 公网的连接探针在阻断前成功、阻断后失败。`pnpm install --offline --frozen-lockfile` 复用 1,210 个包，下载 0 个。随后完成 `pnpm build:release`、`pnpm ensure:electron-runtime` 和 electron-builder 目录打包，包内 ConPTY 和终端 daemon 入口检查通过。该轮预热资产齐全。[离线构建步骤](https://github.com/BryceLai/cmb-orca/actions/runs/47658974606/job/146111875885)
- `cmb-orca-win-x64-offline.zip` 为 268,900,846 字节，SHA-256 为 `cd89695df61d5c08b773b0b5c7ff4294e0f570595a9369c9596bf3ef3667a7d9`。构建使用的 `electron-v45.4.1-win32-x64.zip` 通过 npm 包内摘要校验，SHA-256 为 `2ba6223afa9121f42831fefe92c434334907540165294fc56697449d12e7cfe9`。[ZIP 与构建校验记录](https://github.com/BryceLai/cmb-orca/actions/runs/47658974606/artifacts/15991393630)
- 在 Windows x64 校验最终 ZIP 的 SHA-256 后解压，确认 `Orca.exe`、随包 CLI 和 Agent hook 的 PE 架构均为 AMD64，并从解压目录启动桌面。设置页、Agent 命令检测和运行时清单只识别 Pi、Qwen Code、Kimi、DeepSeek Harness（DSH）。随包 CLI 拒绝 41 个退役 Agent 的启动命令，四个保留 Agent 均可作为 Skills 安装试运行的目标。聊天和终端预览均用 Pi 演示。[解压验收截图与 Agent 清单](https://github.com/BryceLai/cmb-orca/actions/runs/47658974606/artifacts/15991692710)
- 入口验收使用模拟的 Agent CLI。正式制品仍需完成企业签名，并在目标内网终端验证启动、终端、Git 和真实 Agent / 模型联调。

#### v1.4.290 裁剪前的构建记录

- 构建源为 `cmb/main` 的 `2bc6d3065cd41bc7c422a0c324db30f8accbeb00`，运行于 GitHub Actions 的 `windows-2022` x64。首轮使用 Node 24.22.3、pnpm 12.18.0、Python 3.12.10、Visual Studio 2022 17.14 和 Rust 1.100.1。预热日志显示 Node 头文件和 `win-x64/node.lib` 写入了 node-gyp 缓存。[构建记录](https://github.com/BryceLai/cmb-orca/actions/runs/47379379968)
- 联网预热轮已产出目录式 ZIP，大小 278,693,599 字节。下载后通过 ZIP 完整性校验，`Orca.exe`、CLI 和 Agent hook 均为 AMD64。联机版 ZIP 的 SHA-256 为 `9b38c2e2e0d3f0050b7744fe96ac2ab39140cbcd468ab0ff560af1666eb8a4e1`。
- 首次受限网络重跑完成了根工作区和 mobile Web 的离线安装、源码构建以及 Electron 原生模块准备。electron-builder 26.15.3 进入封包后向 GitHub 发起 HTTPS，请求被防火墙以 `EACCES` 阻断。该轮没有离线包。补救步骤是准备 Electron 45.4.1 的 Windows x64 ZIP，用锁定 npm 包内的摘要校验，再通过 `--config.electronDist` 指定本地文件。
- [复测](https://github.com/BryceLai/cmb-orca/actions/runs/47382441187) 使用同一源码提交的新工作树，保留 pnpm、Cargo、Electron 和打包器缓存。防火墙默认阻断出站，只保留 CI 控制进程和 DNS 所需放行。Node 的 npm 公网连接探针在阻断前成功、阻断后失败。两套 pnpm 安装日志均显示下载 0 个包，Cargo 在离线模式下完成 Windows 原生编译。electron-builder 使用指定的本地 Electron ZIP，打包内置的 ConPTY 和 daemon 入口检查通过。
- 复测产物为 `cmb-orca-win-x64-offline.zip`，SHA-256 为 `959c17b23f84ab70af4669082038564a9d3170e87d01e69f7a1d0d7f915ca150`。该轮没有发现其他阻断构建的缓存缺项。验证覆盖 Windows runner 的离线构建和包内检查，企业签名、目标内网桌面启动及模型联调仍需在目标环境完成。
