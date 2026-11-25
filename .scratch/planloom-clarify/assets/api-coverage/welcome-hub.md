# 首次引导单页改版接口覆盖

## 依据

- 单页设计取代逐步推进和回看规则。对照 spec 的用户故事 1–6、15–22、25–37、「领域与契约」与「前端状态推导」，以及原规则 Q21–Q26 中保留的规划空间完成标记、预填业务日期及可选 AI 集成。见 [单页首次引导 spec](../../../welcome-hub/spec.md)、[加减法业务规则](../../../planloom-trim/issues/01-trim-grilling.md#answer)。
- 首次引导使用 Web 专属读写。完成是状态动作，使用 `POST`，按规划空间已保存的完成状态提供自然幂等。见 [API 业务约定 Q2–Q7、Q14–Q15、Q19–Q21、Q29](../../issues/15-api-draft.md#answer)、[ADR 0012](../../../../docs/adr/0012-result-wrapper-and-api-model-naming.md)、[ADR 0014](../../../../docs/adr/0014-openapi-as-design-document.md)。
- `planning_space` 是规划空间单例。自动建库的 ADR 取代原设计中的初始化流程，首次引导实存列以 V4 迁移为准。`welcome_completed_at` 是可空 UTC 毫秒，`welcome_ai_skipped` 是可空的 0/1。后续迁移仅删 `welcome_step`。见 [`planning_space` 设计](../../../../docs/design/database/schema.md#planning_space)、[ADR 0015](../../../../docs/adr/0015-planning-space-auto-provisioning.md)、[V4 迁移](../../../../server/src/main/resources/db/migration/V4__welcome_progress.sql)。
- 作息采用基础模板与星期覆盖。业务日期预填，修改按日界生效规则处理。见 [ADR 0016](../../../../docs/adr/0016-schedule-base-template.md)、[ADR 0015](../../../../docs/adr/0015-planning-space-auto-provisioning.md)、[ADR 0001](../../../../docs/adr/0001-business-day-boundary.md)。
- 工单 01 的智能体通过项目 FigCraft MCP 实查首次引导定稿原件（提交 `a35bf7c4`），包括「21 A3 · 定稿」的 `A3 / Welcome hub`（462）、「10 Components (local)」的 `Onboarding/TaskRow`（156）、`Onboarding/FocusSlot`（544）、`Onboarding/ReturnBar`（117），以及「30 Behavior notes」的行为说明（453）。本记录复核了同次检查的画板截图、组件节点和行为文字。画板和节点见历史归档。见[首次引导设计归档](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/welcome.figcraft)、[设计工单](../../../welcome-hub/issues/01-design-archive-and-docs.md)。
- 工单 01 同样通过项目 FigCraft MCP 读取功能页历史画板。`schedule` 画板 91781、94257、93117 区分已保存模板、未保存示例和保存预览。`settings` 画板 119490、120897 覆盖日界、业务时区与确认预览，画板 120213、125607、126683 分别展示 AI 客户端安装状态、名称冲突与单次安装结果待核实。功能页行为以现有实现与 ADR 为准。见 [功能页历史画板](../../../../docs/design/frontend/planloom.fig)。

## 字段与交互对照

| 页面 | UI 元素或交互 | 所需数据或操作 | `operationId` | DTO/VO | 覆盖状态 |
| --- | --- | --- | --- | --- | --- |
| 应用布局、`/welcome` | 路由守卫、放行页面返回条 | `completedAt` 为 `null` 表示仍在引导。空白规划空间返回两个 `null`，保留旧版已写入的 `aiSkipped`。 | `getWelcomeProgress` | `WelcomeProgressVO` | 设计已覆盖。路由行为由 [工单 05](../../../welcome-hub/issues/05-route-allowance-and-return-bar.md) 实现。 |
| `/welcome` | 业务日期 Done 行与「修改」 | 已预填的 `current.zoneId`、`current.boundaryTime` 组成行内值。设置页的编辑和保存见 [设置改版 #05 覆盖](settings-business-day-save.md)。画板的 `Asia/Shanghai · 04:00` 为示例值。 | `getBusinessDaySettings`、`updateBusinessDaySettings` | `BusinessDaySettingsVO`、`UpdateBusinessDaySettingsDTO` | 复用现有契约。 |
| `/welcome` | 作息 FocusSlot 与作息 Done 行 | `template` 为空时显示空时间轴和「去设置」。有已保存模板时取 `template.baseSlots.length` 显示时段数。星期覆盖及当日例外不计入。 | `getSchedulePage`、`saveScheduleTemplate` | `SchedulePageVO`、`ScheduleTemplateVO`、`SaveScheduleTemplateDTO` | 复用现有契约。页面与完成操作以同一个已保存模板的存在性判定。 |
| `/welcome` | AI 集成 Done、Optional、Error 行 | 任一客户端的 MCP 与 Skill 均为 `INSTALLED` 即完成，沿用现有 `hasInstalledPlanningIntegration`。异常来自 `clients[].mcp`、`skills` 的 `CONFLICT`、`PARTIAL`、`WRITTEN_UNTRUSTED`、`UNKNOWN` 或客户端程序的 `PATH_INVALID`、`UNKNOWN`，可用冲突及核验字段显示原因。安装、处理入口均转到设置页。 | `getIntegrationStatus` | `IntegrationStatusVO` | 复用现有契约。单次安装结果留在设置页。 |
| `/welcome` | 「开始规划」并进入 `/goals` | 必做项完成后提交唯一字段 `aiSkipped = !AI 已完成`。首次请求成功时记录两个持久字段，后续合法请求返回原进度。 | `completeWelcome` | `CompleteWelcomeDTO`、`WelcomeProgressVO` | 设计已覆盖，后续实现验证。 |
| `/welcome` | 必做项尚未完成或读取失败 | 写入前由服务端检查基础模板，未保存时返回 422 `WELCOME_STEP_INVALID`。引导读写沿用 `Problem`、500 `INTERNAL_ERROR` 与降级时的 503 `SERVICE_UNAVAILABLE`。 | `getWelcomeProgress`、`completeWelcome` | `Problem` | 设计已覆盖。A3 定义界面行为，HTTP 失败及重试语义由 spec 与现有服务约定补足。 |
| `/schedule`、设置的业务日期与 AI 集成分类 | `Onboarding/ReturnBar`、返回后状态刷新 | 回到 `/welcome` 后重读业务日期、作息与 AI 集成状态。 | `getBusinessDaySettings`、`getSchedulePage`、`getIntegrationStatus` | 各原有读取 VO | 复用现有契约。刷新时机与视觉过渡由 [工单 05](../../../welcome-hub/issues/05-route-allowance-and-return-bar.md) 实现。 |
| `/welcome`、`/settings` | 删除逐步推进、回看入口 | 移除旧的两个 HTTP 操作及其专用模型。 | 旧操作移除 | 旧专用 schema 移除 | 设计已覆盖。运行时删除由 [工单 03](../../../welcome-hub/issues/03-remove-welcome-replay.md)、[工单 04](../../../welcome-hub/issues/04-welcome-hub-and-completion.md) 实现。 |

## 待实现验证

- 旧服务按模板时段是否存在推进作息步骤。定稿以已保存基础模板的存在性为准，前端 `template` 读取与服务端完成校验要一致，包含已保存、时段数为零的模板。工单 04 验证无模板拒绝、完成后重试、旧路径移除、升级保留两个字段及刷新后进度。
- 工单 04 手写校验时须接受 JSON 布尔值 `true`、`false`，遇到缺失、显式 `null`、额外字段或字符串和数字等其他类型返回 400。
- A3 为静态画板。真实读取失败、保存后返回刷新、路由放行与可访问状态由工单 04、05 端到端验证。徽标、空时间轴、状态图标和淡入为客户端表现。
