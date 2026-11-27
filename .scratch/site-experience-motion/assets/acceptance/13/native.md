# 候选安装包和真实系统

最终候选为 `44e2912e`，JAR SHA-256 为 `37e76768d652aad6ed6ad1eaec1c661961d1f9cc3658b794172b9dcc6faedc51`。验收机器为 Mac17,9，Apple M5 Pro，macOS 27.2.1 (26B131)，内置显示器 120 Hz。真实浏览器为 Google Chrome 158.0.8127.89，Codex CLI 0.172.0，Claude Code 2.1.325，Inspector 2.16.0。用户会话原本使用系统深色。隔离运行的 Chrome 独立创建测试 profile。安装脚本、launchd 服务、规划空间、项目和客户端配置位于本次临时目录。真实规划空间、原客户端配置和应用状态保持在验证目录之外。 [环境](../../performance/acceptance-13/environment-after.txt) · [原生执行脚本](release-chain.mjs)

| 覆盖 | 结果 | 实际步骤与可核对证据 |
| --- | --- | --- |
| SE05、LO01、LO02 | 通过 | 用候选安装目录的原 `安装 Planloom.command` 执行终端安装和重装。占用隔离端口时以 1 退出并报 `PORT_IN_USE`，释放后安装、重装均退出 0。现有配置字节保持，发行文件和清单符合 JAR 哈希。复制正式 plist 至临时唯一标签，使用已安装 CLI 启停生产 profile。进程身份在 CLI、实际 launchd、Web health 及运行状态吻合。临时 SQLite 路径、日志目录及 `MANAGED/MANUAL` 均吻合。 [执行投影](native-44e2912e/release-chain.json) · [打包哈希](native-44e2912e/release-jar.sha256) |
| SH02、SE01、SE03 | 通过 | 在实际 Chrome 打开设置。系统深色偏好实际为 true，站点画布与导航使用固定浅色令牌，根溢出 0。两个独立 Chrome 原生进程经 macOS 系统切换，页面 `document.hasFocus()` 实际 true→false→true，返回后项目输入框仍是原焦点。Tab 后键盘焦点可见。 [Web 画面](native-44e2912e/native-chrome-web-install.png) · [系统切换与主题](native-44e2912e/release-chain.json) |
| WE01、SE04、LO03 | 通过，Claude 原生批准待验证 | 从 launchd 启动的生产 profile，由真实 Chrome 选隔离项目并按「全部安装」。Codex 和 Claude Code 均返回 HTTP 200，各写 MCP/Skill。Codex 原生 CLI 在信任前查不到 MCP，在临时客户端标记项目受信任后查到启用，Web 从 `WRITTEN_UNTRUSTED` 转为 `INSTALLED`，原审批策略字节保持。Claude 的真实 CLI 读取项目条目并返回 `Pending approval (run \`claude\` to approve)`，隔离客户端返回 `loggedIn:false`。完成 Claude 测试需隔离登录、按原生提示批准或拒绝并复核 Skill 加载与 Web 读回。 [安装和信任](native-44e2912e/release-chain.json) |
| LO02、LO03 | 待验证，另有系统入口替代证据 | Finder 实际定位、选中并以 Command-O 打开隔离包装脚本，通过原生终端记录继承 PATH。包装仅提供临时 HOME、项目和客户端环境，实际调用候选的原 `安装 AI 集成.command`，结果 0，四项安装均写入。原脚本直双击、Finder 未继承的程序路径提示以及系统安全对话框需要独立的可登录 macOS 用户资料。 [系统入口投影](native-44e2912e/release-chain.json) |
| LO04 | 通过，真实新建目标授权 | 候选安装后的 Codex 原生技能清单返回两项，候选 Skill 正文以 `native-injection` 进入真实会话，两个会话都执行 `get_health`。新建目标原生审批拒绝后新库保持 0 条，明确允许后同一个工具调用 `APPLIED` 且 HTTP 读回 1 条。另跑真实 Codex 安装后旅程，验证已有目标说明更新、原阶段身份、草稿写入与 Chromium 打开审阅。 [原生授权](native-44e2912e/release-chain.json) · [真实 Codex 后续旅程](codex-44e2912e.log) |
| LO05、LO06 | 通过，另有客户端缺口 | 真实 Codex 写入次日草稿，Web 实际显示草稿与发布控件。Inspector 走安装后的真实 stdio，51 项工具，健康 PID 与同一候选进程一致。分开的真实 Inspector/Chromium 旅程覆盖复习轮次、草稿重订、MCP 发布拒绝 403、Web 实际发布 201 及正式计划读回。Claude 隔离会话的实际授权和写入仍待登录。 [Codex 后续旅程](codex-44e2912e.log) · [Inspector 最终回归](inspector-44e2912e.log) |
| SH05、DY08、RU03、SC05 | 待验证 | 宿主 VoiceOver 可通过原生应用启动，实际系统 Tab 将焦点从输入框移到设置控件，结束后确认恢复到未运行。实际字幕输出为空，未取得语音证据。需用 VoiceOver 字幕面板或人工监听本地实时区域，验证确认、错误、缓存与计时不重复播报。现有锁定 Chromium 的 AX 树、礼貌区域及焦点快照只覆盖语义。 [原生观察](native-44e2912e/release-chain.json) · [跨页语义证据](../../implementation/12/coverage.md) |
| SH02、DY07、SC01–SC05、ST02 | 待验证 | 主机只有内置桌面显示和触控板。没有实体触屏产品输入。锁定 Chromium 触点模拟覆盖窄导航、日期浮层、矩阵、日计划和图表。作息拖动期间切换第二原生 Chrome 的探针拿到指针捕获，但该页未出现实际焦点丢失，松手值变化不能裁决失焦取消。体感验收需实体设备，以及在真实窗口失焦的同时保留活动拖动的操作。锁定 Chromium 的实际 `releasePointerCapture`、键盘接管与即时取消已通过。 [实机探针](native-44e2912e/release-chain.json) · [独立操作](../14/interaction-advisor.md) |

两轮中间候选的原生执行投影及相同宿主的缺口仍保留。 [26a3b34a 实机结果](native-frozen/release-chain.json) · [46d1b45d 实机结果](native-busy/release-chain.json)

## 窗口失焦与 VoiceOver 字幕复测

从主工作树运行可选探针。使用指定发行包、临时 launchd、隔离 Chrome 与临时规划空间。此模式跳过客户端和 Finder 操作。实际失焦之前在隔离作息页关闭 Playwright 默认的 CDP 焦点模拟，分别记录 macOS 前台 PID、受信任的 `window.blur`、失焦时仍持有指针及松手和键盘读回。按 Apple 快捷键试开字幕面板，只在已有屏幕录制权限且能确认窗口属于本次 VoiceOver 进程时保存该窗口。浏览器仅在隔离设置页拦截健康请求，等待缓存状态。结果分别记 Web 状态、字幕匹配、面板恢复及 VoiceOver 是否退出。实体触点与其他实时区域仍需对应实机输入或人工听读。 [Apple VoiceOver 通用命令](https://support.apple.com/guide/voiceover/general-commands-cpvokys01/10/mac/27)

第一次运行中，macOS 前台切换与受信任的 `window.blur` 均观测到。滚轮在切换前取得指针捕获，返回后继续移动并松手，输入仍为 `09:30`，键盘向下可改成 `09:31`。失焦回调观测时捕获已经清除，无法从这次记录单独区分浏览器释捕获和页面失焦回调。VoiceOver 原生启动与 Tab 焦点通过，未识别到字幕窗口，缓存触发由于临时规划空间仍在欢迎引导阶段而超时。探针退出 0，隔离 launchd 停止，VoiceOver 恢复未运行状态。字幕开关状态未取得可确认读回。后续复测使用已完成引导的隔离夹具，并记录失焦及鼠标松手前收到的释捕获。 [首次可选探针](native-accessibility-ABll0B/release-chain.json)

```sh
accept="$PWD/.scratch/site-experience-motion/assets/acceptance/13"
repo=/Users/silas/workspace/planloom-site-experience-integration
release="$repo/dist/Planloom-0.0.1-step15.rehearsal"
evidence=$(mktemp -d "$accept/native-accessibility-XXXXXX")
cp "$accept/native-accessibility.jxa" "$evidence/"
PLANLOOM_NATIVE_ACCESSIBILITY_ONLY=1 node "$accept/release-chain.mjs" \
  "$repo" "$release" "$evidence" /usr/bin/true /usr/bin/true /usr/bin/true
```
