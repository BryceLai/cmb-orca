# CMB 内网桌面版维护手册

内网桌面版从 Orca [v1.4.290](https://github.com/stablyai/orca/releases/tag/v1.4.290) 开始维护。上游标签指向 `5c2e28d1e17ae3f61c89ba78c667e685485e3dab`，本仓库的 `codex/base-v1.4.290` 保存这份原始基线。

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

3. 解决冲突后，按新版本的锁文件和工具链重新准备依赖。完成编辑后运行一次 `timeout 900 pnpm check:changed --base=fork/cmb/main`。升级分支完成打包和目标内网验收后，推送分支，提交以 `cmb/main` 为目标的 PR。升级 PR 保留合并历史，让上游发布提交成为 `cmb/main` 的祖先。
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

1. **预热目标构建环境。** 在可联网或拥有内网镜像的同平台构建机上，用发布提交的根锁文件执行 `pnpm install --frozen-lockfile`。目标命令跨架构时，按开发文档使用 `pnpm install:release`。再执行 `pnpm -C mobile install --frozen-lockfile`，因为桌面打包会构建并校验 mobile Web 静态资源。这一步只用 Web 构建依赖。
2. **收集实际构建资产。** 在预热环境执行目标打包命令，确保已准备 pnpm store、Electron 和 electron-builder 缓存、平台原生二进制、打包工具、所需 Docker 镜像，以及实际会下载的其他资产。记录当时的缓存和镜像版本。手机 App、手机签名和原生移动 SDK 可省。
3. **在受限网络重跑。** 将上述资产导入同平台的干净构建环境。普通安装用 `pnpm install --offline --frozen-lockfile`，跨架构安装用 `pnpm install --offline --frozen-lockfile --cpu=current,x64,arm64`，mobile 工作区用 `pnpm -C mobile install --offline --frozen-lockfile`。随后执行目标打包命令。`--offline` 约束 pnpm 取包，生命周期脚本和打包器仍可能访问网络，需在断公网或仅允许内网制品源的环境验证完整构建。遇到缺项时补齐对应平台的缓存或镜像，再从干净环境重跑。
4. **签名、验收、发包。** 从 `dist/` 取对应平台的产物，按内网分发规则完成签名后生成 SHA-256。在目标机器验收安装、启动、内网 Git、Agent / 内网模型和终端，在干净用户目录测试首次安装，再用有数据的测试配置验证升级。保留上一版签名安装包和安装前的数据备份，回退时先确认旧版本能读取当前配置，必要时恢复对应备份。

在 PowerShell 可用 `Get-FileHash -Algorithm SHA256 <安装包>` 校验摘要，macOS 可用 `shasum -a 256 <安装包>`，Linux 可用 `sha256sum <安装包>`。官方发布工作流使用上游账号及发布资源。内网签名、更新源和制品发布由内网渠道负责。
