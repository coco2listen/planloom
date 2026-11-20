# 03: `@McpTool` 声明调用方权限

**What to build:** 后端服务启动时不再从 classpath 读取契约文件，而是从 Controller 方法上的 `@McpTool("工具名")` 注解建立 Web/MCP 权限表：带注解的接口允许 MCP 令牌调用，不带注解的默认只允许 Web 调用；如存在只允许 MCP 的接口，在注解上用属性表达。工具名取自契约文档对应 operation 的 `x-mcp-tool`。安全过滤器的来源校验、CSRF、令牌校验与拒绝时返回的 `Problem` 保持不变。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 已实现接口的权限与迁移前逐一一致（以契约中每个已实现 operation 的 `security` 为对照）
- [x] Contract Test 覆盖：MCP 令牌调用未开放接口返回 403 `Problem`，调用开放接口正常通过；现有用例未覆盖的只补一条
- [x] 安全配置不再读取契约文件


## Comments

2026-11-20

- 逐一对照现有 5 个 Controller 的 58 个 operation 与设计文档的 `security`、`x-mcp-tool`。50 个仅 Web，7 个允许 Web 与 MCP（含健康检查），`replace_draft` 仅允许 MCP。
- 在原有 `SetupContractTest` 快照增加一组渠道用例。有效 MCP 令牌读取 `/api/planning-space` 得到 403 `CHANNEL_FORBIDDEN`，内容类型为 `application/problem+json;charset=UTF-8`。同一令牌读取 `/api/settings/business-day` 得到 200 `SUCCESS`。迁移前实测确认两项快照，迁移后 Java 25 下 `mvn -f server/pom.xml verify` 通过 11 项测试。
- 安全过滤器启动时从 Spring MVC 注册的 Controller 方法建立权限表。旧版 JAR 移除 `BOOT-INF/classes/openapi.yaml` 后启动失败，错误为 `class path resource [openapi.yaml] cannot be opened because it does not exist`。改造后的 JAR 副本移除同一资源后，`setup_http.py` 的默认与 `--clock` HTTP 快照均通过。工单 08 处理 Maven 生成与测试仍需使用的契约资源复制。
- 用两个 JAR 分别从 Web 与 MCP 在初始化前比较 58 个已实现路由，以及代表性的健康检查 `HEAD`、普通 `HEAD`、隐式 `OPTIONS` 和未知路径。HTTP 状态码、响应媒体类型、响应业务码及 `Allow` 方法集合一致。`Allow` 的方法顺序由 Spring MVC 决定。
- 109 个仅写在设计文档中的 operation 未在 Spring MVC 注册，按实际未实现路径处理。代表性请求为有效 MCP 令牌读取 `/api/settings/runtime`，迁移前先命中文档权限返回 403，迁移后进入现有初始化或路由校验。初始化前实测返回 409 `NOT_INITIALIZED`，已初始化的未知路径由 MVC 处理。
