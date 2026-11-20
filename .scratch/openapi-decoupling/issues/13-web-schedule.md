# 13: 前端 schedule 接口手写

**What to build:** 作息页面及其组件（周模板、作息例外、活动标签、偏好字段等）改用 schedule feature 下手写的请求函数、TS 类型、hooks 与 zod 校验，复用 12 的公共请求函数；查询键、缓存失效、写入后回读与校验提示保持不变。

**Blocked by:** 12

**Status:** ready-for-agent

- [ ] schedule feature 不再引用 Orval 生成代码
- [ ] web 类型检查、Vitest、Playwright 全部通过，快照基线无差异
