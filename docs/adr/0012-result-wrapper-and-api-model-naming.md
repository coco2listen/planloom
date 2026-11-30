# 成功响应统一用 `Result<T>` 包装，API 模型按 DTO/VO 后缀命名

Planloom 的业务 API 成功响应统一包装为 `Result<T>`（`code`、`message`、`data`），错误响应使用 RFC 9457 `application/problem+json` 和手写的 `Problem`。成功与错误都保留真实 HTTP 状态码。API 模型按后缀命名，请求用 `*DTO`，响应视图用 `*VO`，持久化对象使用业务对象名。决策细节见 [API 草案与 MCP 工具映射](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/15-api-draft.md) 第一轮 Q2、Q3、Q8、Q11–Q17。

- `com.planloom.common.result` 定义 `public record Result<T>(ResultCode code, String message, T data)`，`ResultCode` 为 `SUCCESS`、`PENDING_CHANGE_CREATED`。Controller 使用具体类型的 `Result<T>`，禁止额外的响应包装类、`Result<Object>`、原始类型、无约束 Map 或不安全转换。
- 不返回业务数据的成功操作用 `Result<Void>`，响应保留 `data: null`。HTTP 协议禁止响应体的情况除外。`Result.data` 使用 `@JsonInclude(ALWAYS)`，以便与全局 `non_null` 共存。
- 同一写入按业务效果返回 `200`（已生效）、`201`（已创建）或 `202`（已生成待确认变更）。需要表达不同业务结果时，以类型化的 `WriteOutcomeVO` 作为 `data`。
- 契约按具体的 `data` 类型描述响应 schema，例如 `GoalDetailVOResult` 对应 `Result<GoalDetailVO>`。请求顶层与嵌套模型用 `DTO`，响应顶层与嵌套模型用 `VO`。请求和响应共用的带字段嵌套对象拆成同形 DTO 与 VO。业务值对象、枚举、`Problem` 及其细节模型、包装响应 schema 无需使用 DTO/VO 后缀。持久化类使用业务对象名，例如 `Goal`。

## Consequences

- `common/result/` 放 `Result` 和 `ResultCode`，`common/exception/` 放 `Problem` 和 `ProblemCode`。DTO 和 VO 归属各自的业务模块，目录见 [代码结构与复用规范](../engineering/code-structure.md)。
- 前端 `lib/http.ts` 统一处理 CSRF 请求头与错误转换为 `ProblemError`。成功响应保留完整包装，由业务代码经类型访问 `data`。
- MCP 进程是协议适配层。读取工具返回 `data`，写入工具以结构化 `outcome`（`APPLIED`／`PENDING_CHANGE`）区分结果，错误保留 `Problem.code` 与细节并以 `isError: true` 返回。
- `message` 是中文展示文本。执行结果按 HTTP 状态码与类型化结果判断，错误按 `Problem.code` 处理。

## Considered Options

- 成功响应直接返回资源会失去统一的结果字段，调用方需要分别处理各种响应结构。
- 用 Spring `ProblemDetail` 表达错误会把扩展字段放在无类型 Map 中。手写 `Problem` 可以让扩展字段保持明确类型。
