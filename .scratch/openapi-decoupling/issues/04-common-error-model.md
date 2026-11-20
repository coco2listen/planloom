# 04: 手写公共错误模型

**What to build:** `Problem` 及其细节模型与 `ProblemCode` 成为公共异常包中的手写源码，全局异常处理、安全过滤器与各 ServiceImpl 改用它们。所有错误响应（业务异常、参数校验、JSON 解析、Spring Security 拒绝）的状态码、媒体类型与响应体和迁移前完全一致。此阶段生成器仍在运行，手写类型与生成类型并存，Contract Test 的契约校验继续作为安全网。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 后端不再引用生成包中的 `Problem`、`ProblemCode` 及其细节模型
- [ ] Contract Test 的行为断言与契约校验全部通过，基线无差异
