# MCP 用 TypeScript + stdio，Skill 与 MCP 通过独立安装器快捷安装

AI 通过 MCP 与 Skill 参与规划对话（只能经 REST 调用 Spring Boot）。决定：MCP 与 CLI 用 TypeScript，位于 `local/`；MCP 用 `@modelcontextprotocol/server` v2、stdio 传输，`serveStdio` 保持默认 `legacy: 'serve'`。[MCP 传输探针验证](../../.scratch/planloom-clarify/issues/23-mcp-transport-probe.md) 实测 Codex（`read-only` 沙箱）不限制 stdio MCP 进程访问 `127.0.0.1`，因此不需要 HTTP 兜底；Claude Code 协商 `2026-07-28`，Codex 协商 `2025-06-18`，默认的 `legacy` 模式两者都能用。细节见 [技术选型确认](../../.scratch/planloom-clarify/issues/13-tech-selection.md) Q8、Q9、Q18、Q22、Q29–Q31。

Skill 源目录是 `skills/<name>/`，frontmatter 只依赖 `name` 与 `description`（Codex 只读这两项）。用户级安装为符号链接：`~/.agents/skills/<name>`（Codex）与 `~/.claude/skills/<name>`（Claude Code）；MCP 用户级注册，运行安装目录中的预构建程序，不依赖 `npx`，不使用项目级 `.mcp.json`，配置中不写入 Bearer Token。

安装由唯一实现 `local/` 下的独立 bin `planloom-integrations` 完成，输出 JSON：`.command` 脚本直接调用，`/settings` 的「AI 集成」区域由 Spring Boot 以子进程调用，不维护两份实现。MCP 注册优先用客户端官方 CLI（`claude mcp add --scope user`、`codex mcp add`），不直接改写用户的 JSON 或 TOML。

## Consequences

- 安装器约束：只接受 Claude Code 与 Codex 两种客户端、MCP 与 Skill 两类操作；子进程用固定可执行路径与参数数组、不经 shell；安装前检查已有配置，同名 MCP 或 Skill 路径指向其他程序时拒绝覆盖，无法可靠判定时按冲突处理；安装后重新读取客户端配置核验；重复执行幂等；不读取或输出令牌。
- `claude`、`codex`、`node` 的路径由 `安装 Planloom.command` 与 `安装 AI 集成.command` 探测并记录：保存 `command -v` 返回的稳定入口路径（不解析 Homebrew 符号链接的带版本号目标），必须是存在且可执行的绝对路径。路径失效时 Web 提示重新运行 `安装 AI 集成.command`，区分「程序未安装」「路径已失效」「执行失败」，不猜测目录、不静默切换。
- Skill 与 MCP 的评估、回归与最终验收使用真实 Codex 客户端。常规用例继续用 `codex exec --json`，安装后正常审批主链使用下述交互入口。依据客户端 JSONL 轨迹与服务端数据判定。测试隔离用 `PLANLOOM_HOME`、临时 `HOME` 与 `CODEX_HOME`。
- Claude Code 的安装支持保留，但兼容性标记为 **Unverified**，`/settings` 与安装器输出不得显示为「已验收」。
- 真实环境安装验收会修改用户真实配置，执行前须单独取得用户确认；未获确认则标记 Unverified。
- Skill 首次使用须检查 Planloom 服务状态，不可用时明确提示，不自动启动。
- **Unverified**：`codex mcp add/get` 在临时环境下的读写位置与冲突检测；`--ignore-user-config` 时用户级 Skill 是否仍被加载；双击 `.command` 时的实际 `PATH`；从 launchd 启动的正式安装版经 Web 入口为 Codex 安装 MCP 与 Skill。

## 2026-11-21 修订 · 安装后的正常审批验收

Codex CLI 0.169.0 的 `codex exec` 在实测中以 `approval_policy=never` 拒绝需要交互审批的 MCP 写入。经确认，仅安装后的正常审批主链改用同一真实客户端的 `codex app-server --stdio`。验收从仓库外的隔离会话目录加载已安装的 MCP 与两个主 Skill，使用 `workspace-write` 和 `on-request`。测试驱动逐项响应真实的 MCP 工具审批请求，仅批准该场景已明确授权的一次 `create_goal` 和一次 `replace_draft`，其余审批请求拒绝。验收保留用户级配置中的审批设置，使用正常审批流程，核对原生 JSONL 的请求、响应与工具结果，并通过 Web API 读回写入。见 [S4 整体验收票据](../../.scratch/planloom-s4-mcp-skills/issues/22-verify-s4-and-reconcile.md)。

## Considered Options

- Streamable HTTP 传输：探针证明 stdio 在 Codex 沙箱下可访问本机服务，HTTP 传输要额外管理端口与认证，没有收益。
- 用户手工编辑 JSON/TOML 或复制注册命令：用户明确要求快捷安装。
- 直接改写客户端配置文件：易覆盖用户已有配置，且格式随客户端版本变化；用官方 CLI 更稳。
- 扩充 `planloom` CLI 子命令承载安装：已确认 CLI 只保留三个子命令。
