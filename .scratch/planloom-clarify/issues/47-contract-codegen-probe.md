# 47: 契约生成探针

Type: task
Status: open
Blocked by: None

## Question

AFK：在一次性的最小工程（`assets/contract-probe/`，`target/`、`node_modules/` 与生成产物不入库）中，用项目锁定版本的真实工具链，验证 [API 草案与 MCP 工具映射](15-api-draft.md) 第一轮与 [ADR 0012](../../../docs/adr/0012-result-wrapper-and-api-model-naming.md) 的生成假设。最小契约以 [docs/contracts/openapi.yaml](../../../docs/contracts/openapi.yaml) 骨架为基础，另加覆盖各场景的样例 operation（只放探针工程内，不写回正式契约）。

版本基线：Java 25、Spring Boot `4.1.2`、`openapi-generator-maven-plugin` `7.27.0`（`spring`，`interfaceOnly`、`useSpringBoot4`、`useJackson3`、`documentationProvider=none`、`annotationLibrary=none`）、`jackson-databind-nullable` `0.2.13`、`openapi-request-validator-mockmvc` `3.0.0`；`orval` `8.48.0`（`override.query.version: 5`）、`@tanstack/react-query` `5.107.1`、`zod` `4.6.7`、`@redocly/cli` `2.78.0`、`@modelcontextprotocol/server` `2.4.0`。npm 版本按官方 registry 核对（`--registry https://registry.npmjs.org`）。

须逐项验证：

1. `Result<T>` 泛型映射：契约中的具体响应 schema（如 `GoalDetailVOResult`）在生成的 Java `*Api` 接口中成为 `ResponseEntity<Result<GoalDetailVO>>`，`Result` 为手写的 `com.planloom.common.result.Result` record，不生成独立 Java 包装类；编译通过，Jackson 3 序列化结果与契约一致。优先原生配置（如 `schemaMappings`、`typeMappings`、`importMappings`），不行时用最小化定制 Mustache 模板，记录所用机制。
2. 同一 operation 的 `200` 与 `202` 不同 `data` 类型的生成结果；不可行时验证类型化 `WriteOutcomeVO` 备选（外层仍为 `Result<T>`）。
3. `application/problem+json` 的 `Problem` 由全局异常处理返回，经 `openapi-request-validator-mockmvc` 校验通过（成功、业务错误、参数校验、JSON 解析失败、Spring Security 拒绝）。
4. 任意 JSON 值字段（`VersionConflictField.currentValue`/`proposedValue`，无 `type` 的 schema）在 Java、TS 与 Zod 的生成与解析。
5. Jackson 3 + `JsonNullable` 的 PATCH 三态：缺失、显式 `null`、具体值可区分；不允许清除的字段收到 `null` 返回校验错误；请求 DTO 的 `additionalProperties: false` 使未知字段被明确拒绝（不静默忽略）。
6. OAS 3.1 可空类型 `type: [T, 'null']` 在三端的生成结果，以及可空对象字段（引用 `*VO` 的属性）在不用 `oneOf`/`anyOf` 时的表达方式。
7. Orval `react-query` + `fetch` 与 `zod` 对包装类型的生成：hook 的返回类型是完整 `Result` 包装。
8. `lib/http.ts` mutator 的返回类型与运行时值一致（不隐式解包），`Problem` 统一转换为错误。
9. DTO/VO 命名：后缀写在 schema 名中，生成的 Java、TS、Zod 名称符合规范，未用 `modelNameSuffix`。
10. MCP 响应转换：读取返回 `data`；写入以结构化 `outcome` 区分 `APPLIED` 与 `PENDING_CHANGE`；错误保留 `Problem.code` 与细节并以 `isError: true` 返回。

另验证 Redocly lint 对骨架通过，并实现两条自定义规则的最小版本：业务 operation 的 `security` 与 `x-mcp-tool` 一致（有 `x-mcp-tool` 必须含 `mcpBearer`，否则不得含）；每个 2xx 响应引用 `*Result` schema。

结果严格区分 Verified、Unverified 与 Failed，不用 Fake Model，不凭生成器文档宣称兼容。任一项失败时继续寻找方案并标为技术阻塞，不取消 `Result<T>`、不退回独立 Java 包装类、不弱化命名规范（ADR 0012）；结论回写 [API 草案与 MCP 工具映射](15-api-draft.md) 与 ADR 0012 的 Unverified 项。
