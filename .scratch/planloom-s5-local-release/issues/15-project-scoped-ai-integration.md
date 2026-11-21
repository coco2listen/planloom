# 15: 项目级 AI 集成安装

Status: resolved
Blocked by: 01

## What to build

用户在设置的「AI 集成」区输入一个目录的绝对路径，服务端校验通过后，点「一键安装全部」把 Planloom 的 MCP 和 Skill 安装到这个目录。它们只在该目录生效，用户级 AI 客户端配置保持不变。产品只记录一个安装目录。换目录就重新安装，旧目录中的文件保留，并提示用户自行处理。`安装 AI 集成.command` 改为先询问目录（默认使用已记录的目录），再调用同一安装器。

规则以 [ADR 0009 的 2026-11-21 项目级安装修订](../../../docs/adr/0009-skill-and-mcp-distribution.md)为准：

- **Codex**：MCP 由安装器直接读写 `<目录>/.codex/config.toml`，只增改 `mcp_servers.planloom` 一个表，用原子替换写入（Codex 0.169.0 的 `codex mcp add` 没有项目级选项）。Skill 链接到 `<目录>/.agents/skills/<name>`。
- **Claude Code**：MCP 用 `claude mcp add --scope project` 写入 `<目录>/.mcp.json`，Skill 链接到 `<目录>/.claude/skills/<name>`。兼容性保持 `UNVERIFIED`。
- **目录信任**：产品不写用户级配置。状态区分「已写入，目录尚未受信任」与「已安装」，页面提示用户在该目录首次打开 Codex 时选择信任。
- **路径校验**：必须是绝对路径，且是已存在、可写的目录，以 `realpath` 后的实际位置为准；不能是应用目录、规划空间或系统目录。路径只经参数数组传递。
- **保持不变的约束**：S4 的冲突不覆盖、串行锁、写后重读、不输出令牌。
- **设计依据**：用户已决定不修改 `planloom.fig`，AI 集成卡在现有组件和页面布局规则内增加目录输入、校验结果和状态说明。

## 验收条件

- [x] 实现前先更新契约 `getIntegrationStatus`、`installIntegrations`（增加目录参数及相应问题码），并在 `api-coverage` 中记录本次以 ADR 修订代替画板作为依据。
- [x] 先在隔离的 `HOME`、`CODEX_HOME` 中实测 Codex 0.169.0：是否从 `<目录>/.agents/skills` 加载项目级 Skill，以及 Skill 加载是否依赖目录信任。需要真实 Codex 会话时，每轮一次会话、只发一条用户消息。最多三轮：得出结论就停；没得出结论就查明原因再跑下一轮；第三轮仍无结论就记为 Unverified，并在报告中写明问题所在。结果记入 Comments 和 ADR 0009 的 Unverified 列表。
- [x] 隔离环境中，以共用安装器的结构化输出快照覆盖以下情况：路径校验的各种拒绝原因（相对路径、不存在、不可写、符号链接解析后落入禁止位置、含空格和特殊字符的合法路径）、首次安装、重复安装幂等、项目内已有其他 TOML 内容时逐字节保留、同名 `planloom` 条目或 Skill 指向别处时报告冲突且不覆盖、未受信任与已受信任两种状态、换目录后旧目录文件保留。
- [x] 用户级 `config.toml` 和 `~/.agents/skills` 在整个测试过程中逐字节不变。
- [x] `安装 AI 集成.command` 的目录询问和默认值有命令输出快照。
- [x] Web：目录输入、校验失败、安装结果、未受信任提示，在 Playwright 中有页面快照，双视口溢出为 `0`。视觉基线审阅实际截图后接受。
- [x] 删除或改写与用户级安装相关的旧测试和期望，并在 Comments 中逐项说明。S4 中用户级安装的验收结论在 S5 对账中标为已被本修订取代。

## 验收追踪

- 用户故事 24、25、27。
- [S5 spec](../spec.md)「项目级 AI 集成安装」 · [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md) · [S4 20 号票](../../planloom-s4-mcp-skills/issues/20-shared-installer-and-command.md) · [S4 21 号票](../../planloom-s4-mcp-skills/issues/21-web-ai-integration.md)。


## Comments

- 2026-11-21 · 契约先行：`39fe3a3f` 定稿目录参数、四个 `INTEGRATION_DIRECTORY_*` 问题码与状态模型，附 [API 设计覆盖](../../planloom-clarify/assets/api-coverage/s5-15-project-ai-integration.md)。沿用设置分类布局，`planloom.fig` 保持原样。
- Verified · 真实 Codex 0.169.0，第一轮结论明确后停止。macOS arm64，隔离 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`，`app-server --stdio` 一次会话，`skills/list` 以 `forceReload: true` 同时检查三个独立目录，发出零条用户消息。设为 `trusted`、`untrusted` 和未设信任的项目均发现并启用 `goal-planning`、`plan-tomorrow`，其 `SKILL.md` 路径指向各项目链接的实际源。Codex 也扫描了 `plan-tomorrow` 下的已有嵌套参考，单独报告其无 YAML frontmatter。原始响应在 `/private/tmp/planloom-s5/15-run/probe.jsonl`。测试未启动模型回合。
- Verified · 同版本真实 Codex 项目配置读回。使用隔离环境中的 `安装 AI 集成.command` 写入所选项目，`codex mcp get --json planloom` 首次因未受信任退出 1。测试驱动模拟用户信任目录后，客户端用同一命令读到 `planloom`。再次执行脚本时直接回车采用记录目录，两项返回 `ALREADY_INSTALLED`。隔离的用户配置在每次安装前后逐字节相同。证据 `/private/tmp/planloom-s5/15-run/cli.json`。
- Verified · 共用安装器 Expect Test 覆盖路径格式、目录不存在、目标不可写、系统及产品禁用位置、配置目录的外部符号链接、含中文和特殊字符的路径。覆盖首次写入、换目录与旧文件保留、重复安装、TOML 同名冲突、注释及 CRLF 原字节保留、内联表增量插入、Skill 冲突、信任转换、两个应用经目录别名争用同一把锁、客户端输出不透传敏感配置。快捷入口的输入提示和默认值使用同一套命令输出快照验收。
- Verified · Chromium 经真实打包 JAR 验收 API 渠道和配置状态、非法目录与逐项安装结果。项目截图覆盖校验失败、安装读回及信任说明，人工复查后接受 1440×900 与 1366×768 的版本基线。页面期望快照的两项横向溢出均为 `0`。绝对路径在图像中遮盖临时部分，其值在文字期望中另作核对。
- 旧 Expect Test 调整：共用安装器的用户级 `codex mcp add/get`、用户级同名注册冲突、用户目录中的 Skill 链接、跨应用用户配置锁、禁用注册及已失效路径用例改为项目文件投影；替换 Codex CLI 原始输出测试，由真实 JAR 的隔离 Claude CLI 失败测试保留错误输出清理覆盖。移除真实 Claude Code 用户配置写入测试，以隔离的项目级参数、输出与状态夹具验证安装器分支。Web 的用户级冲突和安装响应期望改为项目状态；设置读取的既有测试在 AI 集成区改核双视口溢出，数据库降级时验证目录检查仍可用且未校验前禁用安装；移除用户级集成卡的画板和旧溢出快照，改为项目级实际页面基线。S4 的 `installed-journey` 驱动已改为写入隔离工作目录，并用测试驱动预置信任；原业务期望保留。
- 实现决定：项目选择记录在应用目录的 `integration-directory.json`。以项目目录实际设备号和 inode 为键串行化多个应用实例。项目内固定配置路径拒绝符号链接、硬链接与非普通配置文件，避免写向受保护位置。Claude CLI 的用户配置和主目录均使用独立临时位置，兼容性保持 Unverified。
- Verified · 测试前后只对实际 `config.toml` 和用户级 Skill 目录（含 Claude Code 路径）作只读摘要比对。摘要一致，未使用这些配置运行测试。隔离 PTY 的系统 PATH 下，快捷脚本记录 Node 24 实际版本和已失效入口的 `PATH_INVALID`，有效入口以回车选择默认目录且 Codex 项目级注册重复安装返回 `ALREADY_INSTALLED`。PTY 证据位于 `/private/tmp/planloom-s5/15-run/terminal.log`。
- Unverified · 正式安装版从 launchd 经 Web 到真实 Codex 的审批和运行，Claude Code 项目级兼容性，以及 Finder 双击的实际环境。项目级 Skill 发现和命令行的项目 MCP 读回已分别验证。
- 2026-11-21 · 评审修复决定：本机和项目安装锁采用 `lockf`，把外部文件操作移出 SQLite 事务。按契约对无项目的 `directory` 与 `recordedDirectory` 显式输出 `null`，用命名字段 HTTP 快照验证。
- 2026-11-21 · 评审修复决定：ADR 0009 的 2026-11-21 项目级变体由代码约束。浏览器截图保留为实测附件。目录校验、安装结果、信任提示和两个视口零溢出继续使用 Expect Test，避免把浏览器自身截图当作正式画板。
