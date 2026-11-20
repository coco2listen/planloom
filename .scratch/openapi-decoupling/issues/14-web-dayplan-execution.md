# 14: 前端 dayplan 与 execution 接口手写

**What to build:** 日计划、草稿、当日页面、计划版本、执行详情等页面与组件，以及共用的主布局和业务日期字段组件，改用手写的请求函数、TS 类型、hooks 与 zod 校验，复用 12 的公共请求函数。模块专属类型放在各自 feature 下，只有真正跨模块复用的才放全局目录。查询键、缓存失效、写入后回读与校验提示保持不变。

**Blocked by:** 12

**Status:** resolved

- [x] 整个 web 源码不再引用 Orval 生成代码
- [x] web 类型检查、Vitest、Playwright 全部通过，快照基线无差异

## Comments

2026-11-20 验收通过。

- 核对日计划、草稿、计划版本和执行记录页面实际使用的 HTTP 方法、路径、幂等请求头、查询键、轮询和写入后回读。各接口复用公共 `request<T>` 并保留完整 `Result<T>`。非分页查询继续缓存完整响应，版本历史继续按 `before` 游标缓存页数据。主布局、业务日期字段和作息数据使用工单 12、13 已迁移的入口。
- 复用现有 Vitest 和 Playwright 用例。另用临时对照脚本检查 17 个 Zod schema 的 1,632 组输入，解析结果及校验错误代码、字段路径一致。TypeScript 对照检查确认 43 个导出类型与原类型双向兼容。
- 合入工单 13 后，`web/src` 与 `web/tests` 的业务源码和测试中已无 Orval 生成模块导入。工单 15 负责删除 Orval 和构建生成步骤。
- Web 构建、类型检查、Vitest（1/1）及 Playwright（31/31）通过，快照基线无改动。浏览器测试使用包含本次 Web 构建产物的 Java 25 服务 JAR。初始化中断用例的调试进程输出 `VMDisconnectedException: connection is closed`，原始基线有相同输出，该用例通过。文档索引在集成分支统一同步。

2026-11-20 审查复核。日计划与执行从公共 `lib` 直接复用雪花 ID 校验，与作息使用同一个 Zod schema。
