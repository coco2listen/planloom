# 04: 手写公共错误模型

**What to build:** `Problem` 及其细节模型与 `ProblemCode` 成为公共异常包中的手写源码，全局异常处理、安全过滤器与各 ServiceImpl 改用它们。所有错误响应（业务异常、参数校验、JSON 解析、Spring Security 拒绝）的状态码、媒体类型与响应体和迁移前完全一致。此阶段生成器仍在运行，手写类型与生成类型并存，Contract Test 的契约校验继续作为安全网。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 后端不再引用生成包中的 `Problem`、`ProblemCode` 及其细节模型
- [x] Contract Test 的行为断言与契约校验全部通过，基线无差异

## Comments

2026-11-20 验收通过。

- 在 `common.exception` 手写 `Problem`、`ProblemCode` 和当前由后端产出的专用错误详情。使用 `jdeps` 检查编译产物，确认手写代码已无对这批生成类型的引用。已实现接口共用的 settings、setup、schedule、dayplan 与 audit 类型，随 05–07 的所属模块迁移。
- 以 spec 确认的 HTTP 边界验证。JDK 25 下运行 `mvn -f server/pom.xml test`，11 个测试全部通过，保留原契约校验和快照。额外逐字核对 9 个真实 MockMvc 错误响应，覆盖请求体解析、Bean Validation、参数绑定、路由缺失、CSRF 和无效 MCP 令牌。状态、`Content-Type`、完整 JSON 以及令牌拒绝的 `WWW-Authenticate` 一致。 另对四组 Contract Test 的 43 个错误响应逐字比较，归一化动态 ID 后全部一致。
- 现有 Jackson 3 mapper 按字母顺序输出生成 Bean 的属性，而 record 默认按组件声明顺序输出。在详情 record 上显式声明 JSON 属性序列，保持原始输出顺序。后续用于幂等指纹的请求 DTO 也需要逐级保留原 JSON 字节。
- 保留现有输出中的显式 `null`，例如周模板版本、字段冲突的当前值与请求清空。对于删除操作，冲突响应仍省略 `proposedValue`。
- 核对全部现有错误详情写入点。契约中从未由当前后端写入的字段暂不加入手写模型，包括 `conflictingQuickFeedback`、`dayReviewConfirmedAt`、`routeChangeFields`、`currentStatus`、`goalStatus`、`missingConditions`、`deletionBlockers`、`existingPendingChangeId`、`graphViolation`、`reviewPassConfirmedAt`、`actualLaunchMode`、`launchModeFailure` 与 `snapshotFailure`。对应功能落地时再按设计补充。

2026-11-20 审查复核。`Problem` 使用普通 setter，`FieldValue` 通过类型化工厂同时设置类型和值。对照审查前的 JAR，用 Jackson 3 逐字节核对 8 种字段值以及带空 `segmentConflicts` 的 `Problem`，字段顺序、可空值与省略行为一致。
