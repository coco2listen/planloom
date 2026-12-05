# MCP 用 TypeScript + stdio，Skill 与 MCP 通过独立安装器快捷安装

> 独立安装器、自动探测及发行相关条款已由 [#87 T03](https://github.com/coco2listen/planloom/issues/91) 取代。当前操作见 [README](../../README.md)。

AI 通过 MCP 与 Skill 参与规划对话（只能经 REST 调用 Spring Boot）。决定：MCP 与 CLI 用 TypeScript，位于 `local/`；MCP 用 `@modelcontextprotocol/server` v2、stdio 传输，`serveStdio` 保持默认 `legacy: 'serve'`。[MCP 传输探针验证](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/23-mcp-transport-probe.md) 实测 Codex（`read-only` 沙箱）不限制 stdio MCP 进程访问 `127.0.0.1`，因此不需要 HTTP 兜底；Claude Code 协商 `2026-07-28`，Codex 协商 `2025-06-18`，默认的 `legacy` 模式两者都能用。细节见 [技术选型确认](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/13-tech-selection.md) Q8、Q9、Q18、Q22、Q29–Q31。

Skill 源目录是 `skills/<name>/`，frontmatter 只依赖 `name` 与 `description`（Codex 只读这两项）。（安装位置已由下文「2026-11-21 修订 · 改为项目级安装」取代）用户级安装为符号链接：`~/.agents/skills/<name>`（Codex）与 `~/.claude/skills/<name>`（Claude Code）；MCP 用户级注册，运行安装目录中的预构建程序，不依赖 `npx`，不使用项目级 `.mcp.json`，配置中不写入 Bearer Token。

安装由唯一实现 `local/` 下的独立 bin `planloom-integrations` 完成，输出 JSON：`.command` 脚本直接调用，`/settings` 的「AI 集成」区域由 Spring Boot 以子进程调用，不维护两份实现。MCP 注册优先用客户端官方 CLI（`claude mcp add --scope user`、`codex mcp add`），不直接改写用户的 JSON 或 TOML。Codex 的项目级 MCP 例外见下文修订。

## Consequences

- 安装器约束：只接受 Claude Code 与 Codex 两种客户端、MCP 与 Skill 两类操作；子进程用固定可执行路径与参数数组、不经 shell；安装前检查已有配置，同名 MCP 或 Skill 路径指向其他程序时拒绝覆盖，无法可靠判定时按冲突处理；安装后重新读取客户端配置核验；重复执行幂等；不读取或输出令牌。
- `claude`、`codex`、`node` 的路径由 `安装 Planloom.command` 与 `安装 AI 集成.command` 探测并记录：保存 `command -v` 返回的稳定入口路径（不解析 Homebrew 符号链接的带版本号目标），必须是存在且可执行的绝对路径。路径失效时 Web 提示重新运行 `安装 AI 集成.command`，区分「程序未安装」「路径已失效」「执行失败」，不猜测目录、不静默切换。
- 原 Skill 与 MCP 验收曾使用真实 Codex 客户端。原常规用例使用 `codex exec --json`，安装后正常审批记录见下文。当时依据客户端 JSONL 轨迹与服务端数据判定，隔离环境使用 `PLANLOOM_HOME`、临时 `HOME` 与 `CODEX_HOME`。
- Claude Code 的安装支持保留，但兼容性标记为 **Unverified**，`/settings` 与安装器输出不得显示为「已验收」。
- 真实环境安装验收会修改用户真实配置，执行前须单独取得用户确认；未获确认则标记 Unverified。
- Skill 首次使用须检查 Planloom 服务状态，不可用时明确提示，不自动启动。
- **Unverified**：`codex mcp add/get` 在临时环境下的读写位置与冲突检测；`--ignore-user-config` 时用户级 Skill 是否仍被加载；双击 `.command` 时的实际 `PATH`；从 launchd 启动的正式安装版经 Web 入口为 Codex 安装 MCP 与 Skill。

## 2026-11-21 修订 · 安装后的正常审批验收

该段保留当时的验收事实。[草稿退役](https://github.com/coco2listen/planloom/issues/50)后，明日安排使用正式保存工具契约。

Codex CLI 0.169.0 的 `codex exec` 在实测中以 `approval_policy=never` 拒绝需要交互审批的 MCP 写入。经确认，仅安装后的正常审批主链改用同一真实客户端的 `codex app-server --stdio`。验收从仓库外的隔离会话目录加载已安装的 MCP 与两个主 Skill，使用 `workspace-write` 和 `on-request`。测试驱动逐项响应真实的 MCP 工具审批请求，仅批准该场景已明确授权的一次 `create_goal` 和一次 `replace_draft`，其余审批请求拒绝。验收保留用户级配置中的审批设置，使用正常审批流程，核对原生 JSONL 的请求、响应与工具结果，并通过 Web API 读回写入。见 [S4 整体验收票据](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-s4-mcp-skills/issues/22-verify-s4-and-reconcile.md)。

## 2026-11-21 修订 · 改为项目级安装

用户决定：产品只支持项目级安装，不再提供用户级安装。用户在 `/settings` 的「AI 集成」区输入一个目录的绝对路径，服务端校验后，「一键安装全部」把 MCP 与 Skill 安装到该目录。

- **单一目录**：应用目录只记录一个安装目录。换目录就重新安装，旧目录中的文件保留，页面提示用户自行处理。产品不再读写用户级的 MCP 注册与 Skill 链接，S4 时期留下的用户级条目也不迁移、不清理。
- **安装位置**：Codex 的 MCP 写入 `<目录>/.codex/config.toml`，Skill 链接到 `<目录>/.agents/skills/<name>`。Claude Code 的 MCP 用官方 `claude mcp add --scope project` 写入 `<目录>/.mcp.json`，Skill 链接到 `<目录>/.claude/skills/<name>`。原决定中「不使用项目级 `.mcp.json`」失效。
- **Codex 的 MCP 例外**：Codex CLI 0.169.0 的 `codex mcp add` 没有项目级选项，在项目目录中执行仍输出 `Added global MCP server '<name>'.` 并写入用户级配置。因此安装器直接读写 `<目录>/.codex/config.toml`，只增改 `mcp_servers.planloom` 一个表，其他内容保持逐字节不变，写入用同目录原子替换。冲突检测、串行锁、写后重读等约束保持不变。
- **目录信任**：实测 Codex 0.169.0 只在用户级配置中把项目标为 `trust_level = "trusted"` 时，才读取项目级 `.codex/config.toml`。安装器只读项目的信任状态。`-c projects."<目录>".trust_level="trusted"` 覆盖对 `codex mcp list` 不生效。产品不写用户级配置，信任交给 Codex 首次打开该目录时自行询问。状态区分「已写入，目录尚未受信任」与「已安装」。
- **路径输入的安全约束**：原约束「只接受枚举、不接受路径或命令」放宽为只多接受一个目录路径。该路径必须是绝对路径，且是已存在、可写的目录，以 `realpath` 后的实际位置为准；不能是应用目录、规划空间或系统目录。安装器只写入上面列出的固定相对位置。路径只经参数数组传给安装器，不经 shell。
- **`安装 AI 集成.command`**：改为先询问目录，默认使用已记录的目录，再调用同一安装器。
- **设计依据**：用户决定这次不修改 `planloom.fig`，由代码直接约束。AI 集成卡沿用现有组件与页面布局规则，在卡内增加目录输入、校验结果与状态说明。设置设计记录（clarify 39 第 37 行）中的「安装到用户级配置」相关文案，以本修订为准。这一区域的视觉基线改由审阅实际截图后接受，不再与画板对图。
- **Verified · Skill 发现**：隔离 `HOME`、`CODEX_HOME` 下，真实 Codex 0.169.0 的 `app-server --stdio` 在一次会话中用 `skills/list` 重新扫描三个独立项目。目录信任分别为 `trusted`、`untrusted` 和未设置。三者均从项目内的 `.agents/skills` 发现两个主 Skill，`enabled = true`。未发送用户消息。MCP 提示等待目录信任，Skill 状态按链接的写入和读回结果显示。见 [S5 15 号票证据](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-s5-local-release/issues/15-project-scoped-ai-integration.md#comments)。
- **Unverified**：Claude Code 项目级安装的兼容性、从 launchd 启动的正式安装版经 Web 入口的真实 Codex 联验，以及 Finder 双击 AI 集成脚本的实际环境。历史用户级 `codex mcp add/get` 的验证范围已被项目级安装修订取代。

## 2026-11-25 修订 · 项目级重新安装的版本基准

「重新安装」以本机当前已安装的 Planloom 发行包为准。设置页应能辨认当前安装源版本。应用升级后重新安装时，安装器根据发行清单核对项目文件和 MCP 入口。新会话使用当前项目配置，可通过 `get_health` 核对连接。旧版本曾核对 Skill 正文、引用文件与会话加载情况，#55 的发行核对按下文范围执行。

清理限于当前项目中可辨认的 Planloom 受管废弃项。同名用户目录或其他无法确定归属的文件按冲突提示，保留原内容。

## Codex 新建目标审批

项目安装器在 Planloom 的 MCP 注册内为 `create_goal` 写入 `approval_mode = "prompt"`。Codex 的交互式人工审批核对实际调用参数，规划仍按阶段 09、10 确认和授权。安装器只迁移能凭既有安装回执核实归属且未被改动的旧注册。其他项目配置和用户级审批配置保持原样。

使用 `on-request` 和人工审批的隔离 `app-server` 复验允许、拒绝和服务端读回。采用自动审批、跳过审批或自行配置 MCP 时，审批行为取决于该客户端的设置。该配置不改变服务端权限或 Web 审核流程。

## #55 修订 · 发行内容与运行时核对

本次交付的 Skill 为 Goal Planning、Routine Setup 和 Plan Tomorrow。发行包包含服务、Web、MCP、安装器及三项 Skill。设置页和 `安装 AI 集成.command` 使用同一项目级安装器，根据 `local/dist/integration-release.json` 核对发行文件与 MCP 入口。升级后重新安装项目集成，并在新会话核对 MCP 连接。

本次 Skill 按规格直接交付。此前的验收流程保留为历史。发行验证覆盖安装文件、安装配置和 Web、服务、MCP 运行时行为。 [规格 #55](https://github.com/coco2listen/planloom/issues/55)

## Considered Options

- Streamable HTTP 传输：探针证明 stdio 在 Codex 沙箱下可访问本机服务，HTTP 传输要额外管理端口与认证，没有收益。
- 用户手工编辑 JSON/TOML 或复制注册命令：用户明确要求快捷安装。
- 直接改写客户端配置文件：易覆盖用户已有配置，且格式随客户端版本变化；用官方 CLI 更稳。
- 扩充 `planloom` CLI 子命令承载安装：已确认 CLI 只保留三个子命令。
