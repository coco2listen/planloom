# 成功响应统一用 `Result<T>` 包装，API 模型按 DTO/VO 后缀命名

Planloom 的业务 API 成功响应一律包装为 `Result<T>`（`code`、`message`、`data`），错误响应仍用 RFC 9457 `application/problem+json` 与契约生成的 `Problem` 模型，两者都保留真实 HTTP 状态码。这是用户确定的不可降级架构约束：即使 OpenAPI 没有泛型、生成器需要额外配置或定制模板，也不取消包装层、不退回独立 Java 包装类。同时，后端与契约中的模型统一按后缀命名：请求模型 `*DTO`、响应视图模型 `*VO`、Entity 不加后缀。决策细节见 [API 草案与 MCP 工具映射](../../.scratch/planloom-clarify/issues/15-api-draft.md) 第一轮 Q2、Q3、Q8、Q11–Q17。

- `com.planloom.common.result` 定义 `public record Result<T>(ResultCode code, String message, T data)`；`ResultCode` 为 `SUCCESS`、`PENDING_CHANGE_CREATED`。它是后端唯一的成功响应包装类，不用 `ApiResponse<T>`、`GoalVOResult` 之类的独立包装类，也不用 `Result<Object>`、原始类型、无约束 Map 或不安全转换绕过泛型。
- 不返回业务数据的成功操作用 `Result<Void>`（`data: null`），不用 `204` 绕过包装；HTTP 协议本身禁止响应体的情况除外。
- 契约中为每种 `data` 定义具体响应 schema（如 `GoalDetailVOResult`），只用于准确描述 HTTP 响应；Java 生成接口必须映射为 `ResponseEntity<Result<GoalDetailVO>>`，优先用 OpenAPI Generator 原生配置，不行时允许最小化定制模板，纳入版本管理与回归验证。
- 同一写入按业务效果返回 `200`（已生效）、`201`（已创建）或 `202`（已生成待确认变更）。若生成器无法处理不同状态码的不同 `data` 类型，改用类型化的 `WriteOutcomeVO` 作为 `data`，外层仍是 `Result<T>`。
- 模型命名：请求顶层与请求专属嵌套模型用 `DTO`，响应顶层与响应专属嵌套模型用 `VO`；请求与响应共用的值对象、枚举、`Problem` 及其细节模型、响应 schema 不强制后缀。后缀直接写在 schema 名中，不用全局 `modelNameSuffix`。Entity 用业务对象名（`Goal`），与生成的 `GoalVO` 不重名。

## Consequences

- `common/result/` 恢复，只放 `Result` 与 `ResultCode`；生成的 DTO/VO 只在 `com.planloom.generated.model`，模块下的 `model/dto/`、`model/vo/` 只放确有必要的非生成模型，不重复手写生成模型（[代码结构与复用规范](../engineering/code-structure.md)）。
- 前端 `lib/http.ts` 统一处理 CSRF 请求头与 `Problem` 错误，成功响应保留完整包装，业务代码经生成类型访问 `data`；mutator 不隐式解包，避免 TS 类型与运行时不一致。
- MCP 进程是协议适配层：读取工具返回 `data`，写入工具以结构化 `outcome`（`APPLIED`/`PENDING_CHANGE`）区分结果，错误保留 `Problem.code` 与细节并以 `isError: true` 返回。
- `message` 是中文展示文本，不参与任何逻辑判断；执行状态按 HTTP 状态码与类型化结果判断，错误按 `Problem.code` 处理。
- 已由 [契约生成探针](../../.scratch/planloom-clarify/issues/47-contract-codegen-probe.md) 用锁定版本的真实工具链实测（Verified）：`Result<T>` 的 Java 映射用原生 `schemaMappings` 写全限定泛型（如 `GoalDetailVOResult=com.planloom.common.result.Result<com.planloom.generated.model.GoalDetailVO>`），不需要定制模板，不生成任何 `*Result` 类；`ResultCode` 映射到手写枚举；Orval hook 与 mutator 返回完整 `{data, status, headers}`，`Problem` 转为 `ProblemError`；DTO/VO 名称在 Java、TS、Zod 中保持不变；MCP 三类响应转换经真实 Codex 验证。2xx 响应 `data` 类型不同的 operation 在 Java 无法直接生成（只取第一个 2xx 的类型），一律用 `WriteOutcomeVO`。`Result.data` 须标 `@JsonInclude(ALWAYS)`，以便与全局 `non_null` 共存。
- **Unverified**：浏览器中 CSRF Cookie 到请求头的路径（实现阶段 Playwright 验证）。

## Considered Options

- 成功响应不包装、直接返回资源：更贴合 OpenAPI 与生成器，但用户要求统一包装层作为架构约束，否决。
- Java 侧直接使用生成的具体包装类（`GoalDetailVOResult`）：生成最简单，但每种响应一个包装类，与「唯一包装类 `Result<T>`」冲突，否决。
- 用 Spring `ProblemDetail` 表达错误：扩展字段是无类型 map，与「直接使用生成模型」冲突，错误改用契约生成的 `Problem`。
