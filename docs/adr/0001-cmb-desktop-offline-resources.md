# CMB Windows 桌面版按需交付离线资源

CMB Windows x64 桌面版保留 Android 投屏，免安装 ZIP 随附 `scrcpy` 服务端，Android SDK 和 `adb` 由开发机提供。Pi、Qwen Code、Kimi 和 DeepSeek Harness 由用户自行取得、安装和配置。Orca 识别已安装的命令。本地听写模型和辅助模型也通过独立资源交付，由用户导入 Orca，便于按需领取和更新。

首版以应用不主动访问公网为验收条件，验收范围仅覆盖 Orca 自身发起的请求。Orca 在启动、首次使用和执行后台任务时使用本机资源或已明确配置的内网服务。Orca 插件和浏览器扩展通过随包交付或本地导入，公网市场、后台更新和下载回退在内网版关闭。Git 和 Agent 模型继续连接各自配置的内网服务。
