# `docs/contracts/openapi.yaml` 是唯一权威契约，生成、校验与防破坏性变更由固定工具链承担

状态：已由 [ADR 0014](0014-openapi-as-design-document.md) 取代。以下保留原决策供追溯。

Web、Spring Boot 与 MCP 三方要同时演进而不漂移，因此用一份机器可检查的契约作为唯一权威：`docs/contracts/openapi.yaml`（OpenAPI 3.1 受限子集：不用 `oneOf`/`not`；`anyOf` 只允许可空引用写法 `anyOf: [{$ref}, {type: 'null'}]` 且不带同级关键字；标量可空写 `type: [T, 'null']`；每个 operation 必须有 `operationId`）。MCP 工具一一映射到 operation，用 `x-mcp-tool` 标注。决策细节与精确版本见 [技术选型确认](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/13-tech-selection.md) Q5、Q15 与 [契约工具链检索](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/09-research-contract-toolchain.md)。

工具链：

- 后端使用 openapi-generator spring 生成 DTO、VO 与 Problem。手写 Controller 显式声明 HTTP 方法、路径、媒体类型和参数绑定，保留契约的必填性、默认值与校验。成功方法直接返回具体业务类型的 `Result<T>`，固定状态使用 `@ResponseStatus`，动态状态取自实际写入或幂等重放结果。
- 前端与 MCP：`orval` 精确锁版本，一份配置两个 project。Web 用 `react-query` 与 `fetch`；MCP 用 `fetch` + `zod`，工具注册手写，由脚本比对 `x-mcp-tool` 与注册表，不用 `client: 'mcp'`。
- 校验：Redocly lint（关闭遥测，按无鉴权本机应用调整 `recommended`）；`openapi-request-validator-mockmvc` 在 MockMvc 中校验响应；`oasdiff` 检测破坏性变更。

## Consequences

- 成功响应统一用 `Result<T>` 包装、错误用 `application/problem+json` 的 `Problem`，Controller 直接返回 `Result<T>`；契约与生成模型按 `*DTO`/`*VO` 后缀命名。见 [ADR 0012](0012-result-wrapper-and-api-model-naming.md)。
- 冻结标准：`info.version: 1.0.0`、lint 通过、每个 MCP 工具都有映射、git tag `contract-v1.0.0`。冻结后任何契约变更仍须 HITL，`oasdiff breaking` 只是辅助门禁。
- `oasdiff` 固定为 `v1.38.0`；门禁脚本检查实际执行版本，不允许静默使用本机旧版 `1.34.1`。
- 生成代码输出到 `target/generated-sources/openapi/`（模型包名 `com.planloom.generated.model`）与 `web/src/api/generated/`，不进手写目录、不手改；需要改变生成结果时改契约或生成配置。
- OpenAPI tag、后端包名与前端 feature 名一一对应（模块清单见 [代码结构与复用规范](../engineering/code-structure.md)）。
- `x-mcp-tool` 映射没有现成工具，由自建脚本维护。
- 生成与校验已由 [契约生成探针](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/47-contract-codegen-probe.md) 用锁定版本实测（Verified）：标量 `type: [T, 'null']` 在 Java 生成 `JsonNullable<T>`、TS 为 `T | null`、Zod 为 `.nullable()`；必须出现且可为 null 的对象用上述 `anyOf` 可空引用写法（用户决定，带同级关键字时 Orval 会静默丢掉 null 分支，由 Redocly 规则 `planloom/nullable-ref-idiom` 禁止），没有时缺省的对象用可选不可空字段；生成器、Jackson、Orval 与 Codex 的必需配置见该 ticket 的「实现必须携带的配置」。Redocly 自定义规则 `planloom/mcp-security`、`planloom/result-wrapper`、`planloom/nullable-ref-idiom` 已有最小实现。
- **Unverified**：`orval` 对 MSW 3 的 mock 兼容性（见 [ADR 0010](0010-test-baseline.md)）。

## Considered Options

- 代码优先（由 Spring 注解导出契约）：契约随实现漂移，无法让前端与 MCP 先行并行开发，与 contract-first 的目标相反。
- Orval `client: 'mcp'` 直接生成 MCP 服务：工具粒度与描述无法手工设计，且无法承载 `x-mcp-tool` 映射检查。
- 只依赖 `oasdiff breaking`：只能发现形式上的破坏性变更，发现不了语义变更，故冻结后仍走 HITL。
