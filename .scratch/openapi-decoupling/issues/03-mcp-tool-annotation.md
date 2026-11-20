# 03: `@McpTool` 声明调用方权限

**What to build:** 后端服务启动时不再从 classpath 读取契约文件，而是从 Controller 方法上的 `@McpTool("工具名")` 注解建立 Web/MCP 权限表：带注解的接口允许 MCP 令牌调用，不带注解的默认只允许 Web 调用；如存在只允许 MCP 的接口，在注解上用属性表达。工具名取自契约文档对应 operation 的 `x-mcp-tool`。安全过滤器的来源校验、CSRF、令牌校验与拒绝时返回的 `Problem` 保持不变。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 已实现接口的权限与迁移前逐一一致（以契约中每个已实现 operation 的 `security` 为对照）
- [ ] Contract Test 覆盖：MCP 令牌调用未开放接口返回 403 `Problem`，调用开放接口正常通过；现有用例未覆盖的只补一条
- [ ] 安全配置不再读取契约文件
