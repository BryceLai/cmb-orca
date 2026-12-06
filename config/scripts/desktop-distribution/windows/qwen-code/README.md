# Qwen Code Windows x64 离线安装包

| 项目             | 内容                                                                                                         |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| Qwen Code        | 0.29.5                                                                                                       |
| 适用平台         | Windows x64，使用系统自带的 Windows PowerShell 5.1                                                           |
| 随包 Node.js     | 22.23.5，已包含在官方独立 ZIP 中                                                                             |
| 原始制品         | [qwen-code-win-x64.zip](https://github.com/QwenLM/qwen-code/releases/download/v0.29.5/qwen-code-win-x64.zip) |
| 原始校验清单     | [SHA256SUMS](https://github.com/QwenLM/qwen-code/releases/download/v0.29.5/SHA256SUMS)                       |
| 原始制品 SHA-256 | `c6e8482471bd380ed22541a9ec07c846c47dd253385be94288aaeef1fca73fe7`                                           |

## 安装

1. 从 CMB 内网制品渠道领取 `CMB-QwenCode-0.29.5-win-x64-offline.zip`，核对渠道提供的 SHA-256 后解压。
2. 用当前用户打开 PowerShell，进入解压目录并按企业脚本执行策略运行：

   ```powershell
   .\Install-QwenCode.ps1
   ```

   安装器校验随附 ZIP，将运行时放到 `%LOCALAPPDATA%\CMB\QwenCode\0.29.5`，并把命令目录加入当前用户的 PATH。安装过程只使用包内文件。

3. 完全退出 Orca，重新打开。从新开的终端运行 `where.exe qwen` 和 `qwen --version`，确认路径和版本。随后从 Orca 的 Agent 启动菜单选择 Qwen Code，按需打开聊天或终端。如果终端仍使用此前的 PATH，退出 Windows 登录后重新登录。
4. 按团队说明配置内网模型。原有 Qwen 用户配置由 Qwen Code 继续读取。

## 组包

把本说明、`Install-QwenCode.ps1`、原始厂商 ZIP 和 `SHA256SUMS` 一起放在发布 ZIP 的根目录。保持原始 ZIP 字节不变，以保留厂商和随包依赖的许可证与声明。生成发布 ZIP 的 SHA-256，随制品通过 CMB 内网渠道交付。
