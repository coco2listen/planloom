# 23: MCP 传输探针验证

Type: task
Status: open
Blocked by: None

## Question

AFK：写一个最小 stdio MCP 探针 server，唯一工具请求本机 `http://127.0.0.1:<port>/` 上的一个临时 HTTP 服务，分别在 Claude Code 与 Codex 中调用，记录 Codex 是否限制 stdio MCP 进程的本机网络访问，以及两边实际协商的协议版本。若 stdio 受限，再验证只绑定 127.0.0.1 的 Streamable HTTP 方案。结论交给技术选型确认 ticket。来源：MCP 与 Skill 运行环境检索 ticket 的未验证项。
