# 删除首次引导的 API 设计覆盖

2026-11-26。设计依据为[删除首次引导规格](../../../remove-first-run-guide/spec.md)、[ADR 0018](../../../../docs/adr/0018-remove-first-run-guide.md)与[API 全局约定](../../issues/15-api-draft.md#answer)。旧首次引导的完成条件与交互见[历史覆盖](welcome-hub.md)和[设置页历史覆盖](settings-08-welcome.md)。当前页面入口见[前端设计索引](../../../../docs/design/frontend/README.md)。

| 使用场景 | API 设计 |
| --- | --- |
| 旧版 Web 读取或提交首次引导 | 从契约移除 `getWelcomeProgress`、`completeWelcome`、专用 schema `CompleteWelcomeDTO`、`WelcomeProgressVO`、`WelcomeProgressVOResult` 和错误码 `WELCOME_STEP_INVALID`。渠道及请求防护沿用原规则，已通过请求防护的旧 Web 请求走未匹配路由并得到 HTTP `404`。旧写入请求用浏览器同源 Cookie 与 CSRF 请求头。两个操作均为 Web 专属，MCP 工具清单无需调整。 |
| 首页进入当前业务日期，已打开页面恢复同库连接 | 首页从 `getBusinessDaySettings` 取得当前业务日期，再由 `getDayPlan` 读取该日计划。`getAppShell` 供应用布局读取导航所需的数据。规划空间核验复用 `getHealth` 返回的进程 PID 与 `getPlanningSpace` 返回的数据库路径。参照 [Web 请求层](../../../../web/src/lib/http.ts) 和[应用布局](../../../../web/src/layouts/MainLayout.tsx)。 |
| 缺少作息时继续规划 | `getDayPlan` 仍返回可用性和操作限制。作息页复用 `getSchedulePage`、`saveScheduleTemplate`。排程和发布条件继续由相应的业务接口校验。参照[作息请求](../../../../web/src/features/schedule/api/schedule.ts)。 |
| 设置业务日期、AI 集成，或数据库降级时恢复 | 业务日期复用 `getBusinessDaySettings`、`updateBusinessDaySettings` 和 `listTimeZones`。时区候选描述以业务日期设置为使用场景，数据库不可用时仍可读取。AI 集成复用 `getIntegrationStatus`、`installIntegrations`。数据区块复用规划空间读取和搬迁接口。参照[设置请求](../../../../web/src/features/settings/api/settings.ts)和[AI 集成请求](../../../../web/src/features/integration/api/integration.ts)。 |

[最新数据库设计](../../../../docs/design/database/schema.md#planning_space)及 [ADR 0015](../../../../docs/adr/0015-planning-space-auto-provisioning.md)约束本次结构升级。新迁移删除两个引导字段，保留初始配置标记和现有启动升级保护。候选 `6f776f36` 的隔离启动及打包 HTTP 验证均通过。两个合规旧 Web 请求为 HTTP 404，旧库业务读回与升级中断恢复通过。 [工单验收](../../../remove-first-run-guide/issues/02-retire-welcome-api-and-state.md#验收证据)
