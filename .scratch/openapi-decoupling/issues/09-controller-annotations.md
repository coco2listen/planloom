# 09: Controller 统一使用 `@Operation` 注解样式

**What to build:** 所有 Controller 按约定样式改写：类上声明 `/api` 前缀；方法依次为 `@Operation(summary, description)`、只写路径的专用映射注解、需要时的 `@ResponseStatus`；每个参数单独一行，参数上的校验与绑定注解保持不变；方法签名后空一行再写方法体。`summary` 与 `description` 取自契约文档对应 operation 的同名字段，没有 `description` 的只写 `summary`。只引入并锁定 `swagger-annotations`，不引入 springdoc。HTTP 行为不变，包括请求与响应的媒体类型。

**Blocked by:** 08

**Status:** resolved

- [x] 所有 Controller 方法符合样式，不再出现 `@RequestMapping(method = ...)` 与 `produces`/`consumes`
- [x] 每个方法的 `@Operation` 文案与契约文档一致
- [x] Contract Test 全部通过，基线无差异

## Comments

2026-11-20 验收通过。

- 5 个 Controller 的 58 个接口迁移为类级 `/api` 前缀和仅声明路径的专用映射。用真实 Spring 容器对照迁移前后的 58 条注册记录，HTTP 方法、路径、媒体类型、固定状态和 MCP 权限一致。
- 对编译后的 58 个 `@Operation` 逐字符核对。契约中的 `summary` 为中文，`description` 为英文，依照本工单的文案一致要求保留原文。打包仅增加 `swagger-annotations:2.2.53`。
- 仅迁移注解时，HTTP 回放发现 Jackson 会额外接受厂商 JSON。通过 Spring MVC 在注册 `/api/` 路由时补回原有媒体类型约束，重新打包后 43 个 HTTP 场景的状态码、响应媒体类型和响应业务码逐条与基线一致。
- 共享 Eclipse 格式化配置关闭 `join_wrapped_lines`，以保留单独成行的参数。6 个变更 Java 文件经 Spotless 格式化。
- JDK 25 下 `mvn verify` 通过，13 项测试全部通过，其中 12 项为 Contract Test。既有测试和快照无改动。全量 Spotless 与 p3c 按工单 02 的配置报告存量问题，工单 11 启用门禁。

2026-11-20 审查复核。代码结构规范中的 `@Operation` 文案要求明确为逐字引用对应 operation 的中文 `summary` 与英文 `description`，与本工单已核对的 58 个方法一致。
