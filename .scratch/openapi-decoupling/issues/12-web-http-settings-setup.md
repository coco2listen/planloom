# 12: 前端公共请求层改造与 settings、setup 接口手写

**What to build:** 前端请求公共层不再作为 Orval 的 mutator，而是手写接口代码共用的请求函数，继续统一处理 CSRF 请求头与 `Problem` 到 `ProblemError` 的转换，成功响应保留完整 `Result` 包装、不隐式解包。settings 与 setup 两个 feature（及其页面）改用各自 `api/`、`types/` 下手写的请求函数、TS 类型、TanStack Query hooks 与 zod 校验；查询键、缓存失效、写入后回读与表单校验提示保持不变。此阶段 Orval 仍在，其他 feature 继续使用生成代码。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] settings 与 setup 不再引用 Orval 生成代码
- [ ] web 类型检查、Vitest、Playwright 全部通过，快照基线无差异
