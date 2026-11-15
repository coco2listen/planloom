# 11: MCP 与 Skill 运行环境检索

Type: research
Status: resolved
Blocked by: None

## Question

按一手资料检索：MCP TypeScript SDK v2（@modelcontextprotocol/server）的当前状态与用法；Claude Code 与 Codex 各自支持的 MCP 传输方式（stdio、Streamable HTTP）与配置方式；Codex 是否支持与 Claude Code 相同的 SKILL.md 格式，若不支持差异在哪里；MCP Inspector 与 mcp-builder 评估脚本的运行要求。

## Answer

详情见分支 `research/mcp-skill-runtime` 上的 `.scratch/planloom-clarify/research/mcp-skill-runtime.md`（提交 `27c31f7`）。要点：

- 推荐 stdio 传输，`@modelcontextprotocol/server` 2.4.0 的 `serveStdio`，命令用预构建入口，不用 `npx -y`（Codex 启动超时默认 10 秒）。
- Claude Code 与 Codex 都支持 stdio 和 Streamable HTTP；注册方式分别为 `.mcp.json` / `claude mcp add` 与 `codex mcp add` / `~/.codex/config.toml`。
- Codex 支持 SKILL.md，只解析 `name`、`description`、`metadata.short-description`，其他字段忽略。推荐 Skill 源目录放 `.agents/skills/`，`.claude/skills/` 用符号链接（与仓库现状一致）；map 原定的 `skills/<name>/` 两个客户端都不读，路径改由技术选型确认 ticket 决定。
- Skill 无法跨客户端声明依赖 MCP，Skill 第一步应先调只读工具确认 MCP 与 Spring Boot 可达。
- `mcp-builder` 评估脚本需固定 `mcp>=1.8,<2`，默认模型已退役，运行时用 `-m` 指定。
- 未验证、风险最高：Codex 是否沙箱化 stdio MCP 进程的网络，导致无法访问 `127.0.0.1` 上的 Spring Boot。已新开 MCP 传输探针验证 ticket。
