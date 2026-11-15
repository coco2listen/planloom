# 23: MCP 传输探针验证

Type: task
Status: resolved
Blocked by: None

## Question

AFK：写一个最小 stdio MCP 探针 server，唯一工具请求本机 `http://127.0.0.1:<port>/` 上的一个临时 HTTP 服务，分别在 Claude Code 与 Codex 中调用，记录 Codex 是否限制 stdio MCP 进程的本机网络访问，以及两边实际协商的协议版本。若 stdio 受限，再验证只绑定 127.0.0.1 的 Streamable HTTP 方案。结论交给技术选型确认 ticket。来源：MCP 与 Skill 运行环境检索 ticket 的未验证项。

## Answer

结论：stdio 方案可行，不需要 Streamable HTTP 兜底。Codex 0.169.0 没有限制 stdio MCP 进程访问 `127.0.0.1`；两个客户端协商的协议版本不同，`serveStdio` 必须保持默认 `legacy: 'serve'`。

探针见 [assets/mcp-probe/](../assets/mcp-probe/)（`index.mjs`、`listener.mjs`、`package.json`，`@modelcontextprotocol/server` 2.4.0）。唯一工具 `probe_local_http` 请求 `http://127.0.0.1:18765/`，由临时 `listener.mjs` 应答。协议版本从 stdio 字节流嗅探，原始日志为 [claude.log](../assets/mcp-probe/claude.log) 与 [codex.log](../assets/mcp-probe/codex.log)。

Verified：

1. Claude Code 2.1.311（`claude -p`，`--mcp-config` + `--strict-mcp-config`）：工具返回 `OK 200 probe-ok`，临时服务收到 `GET /`。客户端不发 `initialize`，而是发 `server/discover`，每条请求的 `_meta` 带 `io.modelcontextprotocol/protocolVersion: "2026-07-28"`。
2. Codex 0.169.0（`codex exec`，沙箱 `read-only`、approval `never`，经 `-c mcp_servers.probe.*` 注册）：工具返回 `OK 200 probe-ok`，临时服务收到 `GET /`。客户端发 `initialize`，`protocolVersion: "2025-06-18"`，server 回复协商结果 `2025-06-18`。
3. 同一个 `serveStdio` 默认配置（`legacy: 'serve'`）同时服务了两种开场，无需分别处理。若设为 `'reject'`，Codex 的 `initialize` 会被拒绝。

Not Verified：

- Codex 桌面 App 与 `workspace-write` / `danger-full-access` 之外的其他沙箱与审批组合：只测了 `exec` 的 `read-only`。MCP 子进程看起来在沙箱外启动，但 Codex 文档没有承诺，升级 Codex 后应重跑探针。
- 未测 Streamable HTTP：stdio 无受限，按 ticket 条件不必验证。
- 未验证 `.mcp.json` 中 `${CLAUDE_PROJECT_DIR}` 展开与 Codex `cwd` 相对路径解析（research ticket 未验证项 3），探针用绝对路径注册。

给技术选型确认 ticket：MCP 传输定为 stdio；`serveStdio` 不得设 `legacy: 'reject'`；注册用预构建入口的绝对路径；探针可作为升级客户端后的回归检查。
