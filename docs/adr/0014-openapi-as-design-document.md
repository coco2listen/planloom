# OpenAPI 契约用于设计评审，接口代码由各端手写

2026-11-20。本决定取代 [ADR 0006](0006-openapi-contract-and-toolchain.md)。

## 背景

前端和后端仍需要在开发前确认彼此依赖的 HTTP 接口。此前的工具链让修改一个字段也需要先修改契约并重新生成代码。集中生成的 Java 模型脱离业务模块，前端请求代码和校验规则受生成器约束，安全过滤器和接口测试也依赖设计文件。

## 决定

- [OpenAPI 契约](../contracts/openapi.yaml) 保留为设计文档，在实现前评审确认。后端按业务模块手写 API 模型，前端按 feature 手写请求函数、类型、TanStack Query hooks 与 Zod 校验。后续 MCP 进程也对照设计文档手写。
- 编译、构建、运行和测试均独立于 OpenAPI 文件。编辑设计文档时可手动运行 Redocly；项目不设契约一致性、破坏性变更或 `x-mcp-tool` 映射自动门禁。Lombok、TanStack Router 路由树生成和 shadcn CLI 添加组件继续使用。
- Controller 方法的 `@McpTool` 声明 MCP 调用权限及工具名。服务启动时从 Spring MVC 的 Handler Mapping 读取权限声明。未标注的方法默认仅允许 Web 调用。
- 对外行为以 HTTP 状态码、响应头、响应体和用户可见行为验证。统一响应与命名继续遵循 [ADR 0012](0012-result-wrapper-and-api-model-naming.md)。

## 代价

手写实现让模型和请求代码留在使用它们的模块，也让各端可以独立构建和测试。维护者需要在评审中对照契约和各端实现。行为测试只能覆盖所执行的场景，契约与实现偏差、两端类型不一致或破坏性变更可能在联调时才暴露。
