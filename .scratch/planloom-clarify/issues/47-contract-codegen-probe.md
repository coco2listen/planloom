# 47: 契约生成探针

Type: task
Status: resolved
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

## Comments

- 2026-11-18 来自 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 第一轮 Q10：新增规则 `planloom/security-responses`（每个 operation 声明 401 与 403）与反向用例 `/api/d`；`bad-fixture.yaml` 现在触发 13 个错误，`redocly-bad-fixture.log` 已重新生成。下文「6 个错误」是本 ticket 结案时的数字。

## Answer

2026-11-18 AFK 完成。探针工程 [contract-probe](../assets/contract-probe/)（结构与复现命令见其 README），版本按题目基线锁定：Java 25.0.4.1、Spring Boot 4.1.2、`openapi-generator-maven-plugin` 7.27.0、`jackson-databind-nullable` 0.2.13、`openapi-request-validator-mockmvc` 3.0.0、`orval` 8.48.0、`@tanstack/react-query` 5.107.1、`zod` 4.6.7、`typescript` 6.0.3、`@redocly/cli` 2.78.0、`@modelcontextprotocol/server` 2.4.0、Codex 0.169.0（npm 版本按官方 registry 安装）。证据文件：`probe-java-baseline.log`（调整序列化前）、`probe-java.log`（24 个 MockMvc 场景，每行含状态码、响应体与 validator 判定）、`web-runtime.log`（Orval 客户端对真实运行的 Spring 服务）、`redocly-bad-fixture.log`、`codex.jsonl` 与 `mcp-tool.log`。

**结论：10 项均找到可行方案，没有技术阻塞；`Result<T>`、`Problem` 与 DTO/VO 命名都不需要降级。** 第 2 项直接双 schema 在 Java 不可行，按已批准的备选用 `WriteOutcomeVO`；第 6 项「必须出现且可为 null 的对象」由用户决定采用 `anyOf` 可空引用写法（见下文「可空对象写法」）。

### 逐项结果

| # | 项目 | 结果 | 证据与说明 |
|---|---|---|---|
| 1 | `Result<T>` 泛型映射 | **Verified**（原生配置，无定制模板） | `schemaMappings` 写全限定泛型：`GoalDetailVOResult=com.planloom.common.result.Result<com.planloom.generated.model.GoalDetailVO>`，生成 `ResponseEntity<com.planloom.common.result.Result<com.planloom.generated.model.GoalDetailVO>> getGoalDetail(...)`；`VoidResult` 映射为 `Result<java.lang.Void>`；`ResultCode` 映射到手写枚举。生成目录中没有任何 `*Result.java` 与 `ResultCode.java`，编译通过，Jackson 3 序列化经 validator 校验。失败过的写法：短名 `Result<GoalDetailVO>` + `importMappings` 会生成 `import com.planloom.generated.model.Result&lt;GoalDetailVO&gt;;`（mustache 转义，编译失败）；改键名的 `importMappings` 则丢失 `Result` 的 import。生成器不清理旧输出，须设 `cleanupOutput=true`，否则删掉的映射留下旧类。 |
| 2 | 同一 operation 的 `200`/`202` 不同 `data` | Java 直接双 schema **Failed**；`WriteOutcomeVO` **Verified** | 生成器只取第一个 2xx 的类型（`updateGoal` 为 `Result<GoalVO>`），返回 `Result<PendingChangeVO>` 时 javac 报 `inference variable T has incompatible bounds`。TS 与 Zod 可以区分（`{data: GoalVOResult, status: 200} \| {data: PendingChangeVOResult, status: 202}`、`UpdateGoal202Response`）。`pauseGoal` 用 `Result<WriteOutcomeVO>`：MockMvc、Orval 运行时与 Codex 三端 `200 APPLIED`、`202 PENDING_CHANGE_CREATED` 均通过。规则：**2xx 响应 `data` 类型不同的 operation 一律用 `WriteOutcomeVO`**（ticket 15 Q2、Q27 已批准的备选，不是新决定）；`data` 类型相同时仍可直接用多个 2xx。 |
| 3 | `Problem` 经全局异常处理返回并通过 validator | **Verified** | 业务错误（404、409 `NOT_INITIALIZED`、409 `VERSION_CONFLICT`）、参数校验（`minLength`、缺 `baseVersion`）、JSON 解析失败（`MALFORMED_REQUEST`）、Spring Security 拒绝（缺 CSRF → 403 `REQUEST_REJECTED`、MCP 令牌调 Web 专属 → 403 `CHANNEL_FORBIDDEN`）均为 `application/problem+json` 且 validator 判 VALID。Security 拒绝不经 `@RestControllerAdvice`，须由 `AccessDeniedHandler`、`AuthenticationEntryPoint` 与令牌过滤器直接写 `Problem`。validator 3.0.0 声明 `javax.servlet` 为 provided，但在 Jakarta/Spring 7 MockMvc 下正常工作；反向对照证明它确实校验（序列化出 `"versionConflict": null` 时报 `null found, object expected`）。它默认同时校验请求，反向请求测试须用 `LevelResolver` 忽略 `validation.request`。 |
| 4 | 任意 JSON 值字段 | **Verified** | Java `JsonNullable<Object>`；TS `unknown`；Zod `zod.unknown()`（没有 `any`）。`VersionConflictField` 的字符串、`null`、嵌套对象、整数、小数经 validator、Zod 与 Codex 原样往返。 |
| 5 | PATCH 三态与未知字段 | **Verified**（靠 Jackson 全局配置，不靠契约） | 生成器把 `type: [T,'null']` 生成为 `JsonNullable<T>`，非可空字段为普通类型。全局配置：`FAIL_ON_UNKNOWN_PROPERTIES`，默认 `Nulls.FAIL`，`JsonNullable` 类型覆盖为 `Nulls.SET`。实测：缺失不修改、可清除字段显式 `null` 清除、不可清除字段 `null` → 400 `VALIDATION_FAILED`、未知字段 → 400 `VALIDATION_FAILED`（`UnrecognizedPropertyException`/`InvalidNullException` 在异常处理中与 JSON 语法错误区分）。只设 `Nulls.FAIL` 不加覆盖时，可清除字段的 `null` 也会被拒（基线日志）。生成代码不体现 `additionalProperties: false`。**Unverified**：全局 `JsonMapper` 的这些设置对非 HTTP 的内部反序列化（如待确认变更载荷）是否合适，实现时按用途评估。 |
| 6 | OAS 3.1 可空类型 | 标量 **Verified**；可空对象见右 | 标量 `[string,'null']`：Java `JsonNullable<String>`、TS `string \| null`、Zod `.nullable()`。可空对象的四种写法：(a) 可选不可空（缺省代替 null）四端可用；(b) `anyOf: [{$ref}, {type: 'null'}]` 四端可用且复用同一模型（Java `JsonNullable<GoalRefVO>`、TS `GoalRefVO \| null`、Zod `union([GoalRefVO, null])`），**但超出 ADR 0006 受限子集**，且带同级关键字（如 `description`）时 Orval 静默丢掉 null 分支（TS 变成 `DraftVO`）；(c) `$ref` + 同级 `type: [object,'null']`：用在 VO 属性上时 Java 生成非可空字段，null 被省略导致必填缺失（**Failed**），用在 `*Result.data` 上时 Java 走映射不受影响，validator、TS（`DraftVO \| null`）、Zod（内联 `.nullable()`）与 lint 均通过；按 JSON Schema 2020-12 语义 null 本应不满足 `$ref` 的 `type: object`，能通过依赖 validator 的宽松实现；(d) schema 本身声明 `type: [object,'null']`：可用，但要另建同形模型（`NullableGoalRefVO`），违反「不重复定义同形模型」。 |
| 7 | Orval `react-query` + fetch + Zod 对包装类型 | **Verified** | hook 默认 `TData` 为 `{data: DraftVOResult; status: 200; headers: Headers}`，`QueryClient.fetchQuery` 运行时返回同一形态；Zod 每个 2xx 与错误状态各有 schema（`generateEachHttpStatus`），对真实响应 `safeParse` 通过。须设 `override.fetch.forceSuccessResponse: true`，否则返回类型把 400–500 也并入成功联合。 |
| 8 | mutator 返回类型与运行时一致 | **Verified**（Node 运行时）；浏览器 CSRF 路径 **Unverified** | mutator 原样返回 `{data, status, headers}`，不解包；`problem+json` 抛 `ProblemError`，mutator 导出 `ErrorType<E>` 后 hook 的 `error` 类型为 `ProblemError`，与运行时一致（`tsc` 类型断言 + 13 项运行时检查）。CSRF 由 Node 脚本手动带 Cookie 模拟，浏览器中的 Cookie → 请求头路径由实现阶段 Playwright 验证。 |
| 9 | DTO/VO 命名 | **Verified** | 未用 `modelNameSuffix`；Java、TS、Zod 的模型名与 schema 名一致（`UpdateGoalDTO`、`PauseGoalDTO`、`GoalVO`、`WriteOutcomeVO` 等），共用模型 `Problem`、`FieldError`、`VersionConflict*`、`SegmentConflict`、`DraftChanged`、枚举不带后缀。Orval 另生成无后缀的别名，属允许范围：`components/responses` 的 `*Response`（等于 `Problem`）、参数的 `*Parameter`、内联枚举的 `HealthVOService`、`SegmentConflictState`、`SegmentConflictOwnerType`（Java 为内部枚举 `HealthVO.ServiceEnum`）。要控制名称时把内联枚举提成具名 schema。 |
| 10 | MCP 响应转换 | **Verified**（真实 Codex） | `codex exec --json`（`read-only`）调用 5 个工具：`get_draft` → `{data: null}`；`pause_goal` 202 → `outcome: PENDING_CHANGE` + `pendingChange` + 需在 Web 确认的说明；`pause_goal` 200 → `outcome: APPLIED`；`get_goal_detail` 404 与 `update_goal` 409 → `isError: true`，保留 `code` 与完整 `Problem`（含 `versionConflict`），Codex 将其标为 `failed`。`data` 已是 `WriteOutcomeVO` 时原样透传，不再套一层 `outcome`。Orval `fetch` 客户端不校验、直接 `as` 断言，适配层必须用 Zod 解析。 |
| — | Redocly lint 与自定义规则 | **Verified** | 正式骨架与探针契约 `lint` 退出码 0（骨架 11 个 warning：未用组件 8、`operation-4xx-response` 2、`info-license` 1）。`redocly/plugin.mjs` 实现 `planloom/mcp-security`（有 `x-mcp-tool` 必含 `mcpBearer`、否则不得含，并检查工具名为 `operationId` 的 snake_case）与 `planloom/result-wrapper`（每个 2xx 为 `application/json` 且 `$ref` 指向 `*Result`）；`bad-fixture.yaml` 触发预期的 6 个错误，退出码 1。`get_health` 本身满足规则，不需要例外代码。另有 `planloom/nullable-ref-idiom`（`anyOf` 只允许可空引用写法且无同级关键字，禁止 `oneOf`、`not`），经用户决定成为正式规则。 |

### 实现必须携带的配置

1. 生成器：`schemaMappings` 为每个 `*Result` 写全限定泛型并映射 `ResultCode`；`cleanupOutput=true`；`containerDefaultToNull=true`（否则可选数组默认 `[]`，`Problem.fieldErrors` 等总会出现。副作用：必填数组也不再预置，须经必填构造器赋值，否则被 `NON_NULL` 省略）。映射须与契约同步：契约中每个 `*Result` 都有映射、生成目录中没有 `*Result.java`，两项由构建检查保证（探针的 `tools/result-mappings.py` 只是演示，正式实现按项目工具约定重写）。
2. Jackson：注册 `JsonNullableJackson3Module`；`FAIL_ON_UNKNOWN_PROPERTIES`；默认 `Nulls.FAIL` + `JsonNullable` 覆盖为 `Nulls.SET`；`spring.jackson.default-property-inclusion: non_null`；`Result.data` 标 `@JsonInclude(ALWAYS)`。不设 `non_null` 时可选对象输出 `null`，validator 判为违反契约（基线日志 `goal-404`）。
3. 异常处理：`UnrecognizedPropertyException`、`InvalidNullException` → 400 `VALIDATION_FAILED`；其他 `HttpMessageNotReadableException` → 400 `MALFORMED_REQUEST`；`MethodArgumentNotValidException` → `VALIDATION_FAILED` + `fieldErrors`；Security 的拒绝由 handler 写 `Problem`。
4. Orval：Web `override.fetch.forceSuccessResponse: true`，mutator 导出 `ErrorType`；MCP Zod `override.zod: { version: 4, generateEachHttpStatus: true, generateReusableSchemas: true }`，**不用 `strict.body`**（开启后可复用 schema 全部变成 `strictObject`，响应也被严格校验）。
5. Codex：MCP 工具调用需要 `mcp_servers.<name>.default_tools_approval_mode="approve"`，否则 `approval_policy=never` 下全部被拒（`MCP tool call requires approval`）；`codex exec` 须关闭 stdin（`< /dev/null`），否则一直等待输入。

### 交给其他 ticket 的发现

1. 无效 MCP 令牌的响应（探针用 403 `REQUEST_REJECTED`）没有声明在可由 MCP 调用的读取 operation 上，validator 判 `Response status 403 not defined`。用 401 还是 403、是否声明到每个 MCP operation，由 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 或 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 决定。
2. Codex 需要 `default_tools_approval_mode`：[MCP 传输探针验证](23-mcp-transport-probe.md) 的原服务原样重跑也被拒，说明不是本探针工具的问题；版本仍为 0.169.0，**原因未确认**（可能是本机 Codex 配置或服务端策略变化）。影响快捷安装器的 MCP 注册（ADR 0009）与 Skill 评估命令，由 [自主实现规则与交付切片](22-afk-rules-and-slices.md) 与 [Skill 草稿与评估用例](21-skill-drafts.md) 处理。Codex 第一次调用时把 `goalId` 传成数字 `404`，工具参数描述须写明 ID 为字符串。
3. 骨架中没有字段的占位 VO（`BusinessDayVO` 等）在 Java 生成为 `Object`、Zod 为 `looseObject`，模块契约 ticket 补全字段后自然消失。

### 可空对象写法（2026-11-18 用户决定）

第 6 项中「必须出现且可为 null 的对象」（ticket 15 Q29 的 `Result.data` 为 `null`，以及必填可空的对象属性）只能用写法 (b) 或 (c) 表达。用户选择 **(b)**：

1. 契约受限子集只放开一种 `anyOf`：`anyOf: [{$ref: '#/components/schemas/X'}, {type: 'null'}]`，恰好两项、顺序固定、该 schema 不带任何同级关键字（说明写在外层对象上）；`oneOf`、`not` 与其他 `anyOf` 仍然禁止。修订 ADR 0006 的受限子集与 ticket 15 Q28 的「不用 `anyOf`」。
2. Redocly 自定义规则 `planloom/nullable-ref-idiom` 成为正式规则，与 `planloom/mcp-security`、`planloom/result-wrapper` 一起纳入 lint。
3. 嵌套对象「没有就缺省」继续用写法 (a)（可选、不可空），不改为可空。
4. `*Result` 的 `schemaMappings` 推导须识别 `anyOf` 中的 `$ref`（探针脚本已覆盖）。
5. 由 [契约草案：dayplan、execution 与 dayreview](48-contract-dayplan-execution.md) 落地到 `getDraft` 等单例子资源读取，并据此改写骨架中 `DayPlanVO` 关于可空对象的暂定说明。
