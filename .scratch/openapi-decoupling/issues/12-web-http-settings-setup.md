# 12: 前端公共请求层改造与 settings、setup 接口手写

**What to build:** 前端请求公共层不再作为 Orval 的 mutator，而是手写接口代码共用的请求函数，继续统一处理 CSRF 请求头与 `Problem` 到 `ProblemError` 的转换，成功响应保留完整 `Result` 包装、不隐式解包。settings 与 setup 两个 feature（及其页面）改用各自 `api/`、`types/` 下手写的请求函数、TS 类型、TanStack Query hooks 与 zod 校验；查询键、缓存失效、写入后回读与表单校验提示保持不变。此阶段 Orval 仍在，其他 feature 继续使用生成代码。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] settings 与 setup 不再引用 Orval 生成代码
- [x] web 类型检查、Vitest、Playwright 全部通过，快照基线无差异

## Comments

2026-11-20 验收通过。

- `settings`、`setup`、主布局和业务日期共用入口均改用手写 API。核对现有查询键、初始化轮询、写入后的缓存填充与读回流程、表单约束和提示。公共 `request<T>` 返回包含完整 `Result<T>`、HTTP 状态和响应头的对象，保留 CSRF、`ProblemError` 和初始化状态丢失事件。其余 Orval 调用过渡期使用同一传输实现，由工单 15 移除适配器。
- `npm run build`、`npm run typecheck` 和 Vitest（1/1）通过。Playwright 使用包含本次 Web 构建产物的 Java 25 服务 JAR 与锁定版本的 Chromium，31/31 通过，快照基线无改动。初始化中断用例的调试进程出现 `VMDisconnectedException`，原始基线有相同输出，测试仍通过。
- 工单 13、14 可在本工单分支上并行实现，集成分支继续按 spec 顺序合并后端与前端提交。文档索引在集成分支统一同步。
