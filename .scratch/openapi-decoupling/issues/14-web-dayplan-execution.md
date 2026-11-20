# 14: 前端 dayplan 与 execution 接口手写

**What to build:** 日计划、草稿、当日页面、计划版本、执行详情等页面与组件，以及共用的主布局和业务日期字段组件，改用手写的请求函数、TS 类型、hooks 与 zod 校验，复用 12 的公共请求函数。模块专属类型放在各自 feature 下，只有真正跨模块复用的才放全局目录。查询键、缓存失效、写入后回读与校验提示保持不变。

**Blocked by:** 12

**Status:** ready-for-agent

- [ ] 整个 web 源码不再引用 Orval 生成代码
- [ ] web 类型检查、Vitest、Playwright 全部通过，快照基线无差异
