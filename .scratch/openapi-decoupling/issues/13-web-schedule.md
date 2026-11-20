# 13: 前端 schedule 接口手写

**What to build:** 作息页面及其组件（周模板、作息例外、活动标签、偏好字段等）改用 schedule feature 下手写的请求函数、TS 类型、hooks 与 zod 校验，复用 12 的公共请求函数；查询键、缓存失效、写入后回读与校验提示保持不变。

**Blocked by:** 12

**Status:** resolved

- [x] schedule feature 不再引用 Orval 生成代码
- [x] web 类型检查、Vitest、Playwright 全部通过，快照基线无差异

## Comments

2026-11-20 验收通过。

- 作息页、周模板、例外、活动标签和偏好迁移至 schedule feature 的手写请求、类型、TanStack Query hooks 与 Zod 校验。核对原查询键、轮询周期、缓存失效、写入后的读回和幂等重试。作息页复用工单 12 的健康检查与业务日设置查询。
- 作息、日计划与执行共用本地日期时刻和时间区间类型。临时 TypeScript 检查确认本次迁移的 27 个类型与原生成类型双向可赋值。日计划和执行中的过渡期生成代码引用由工单 14 迁移。
- `npm run build`、`npm run typecheck` 和 Vitest（1/1）通过。Playwright 使用包含本次 Web 构建产物的 Java 25 服务 JAR 和锁定版本的 Chromium，31/31 通过，快照基线无改动。初始化中断用例的调试进程出现 `VMDisconnectedException`，原始基线有相同输出，该用例通过。
- 文档索引在集成分支统一同步。

2026-11-20 审查复核。作息与日计划、执行从 `web/src/lib/snowflake-id-validation.ts` 复用雪花 ID 校验，保留 1–19 位 ASCII 数字的规则及原字段可空性。
