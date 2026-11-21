# S2 工单 07：草稿中的 TASK 计划项

依据为 [S2 工单](../../../planloom-s2-goals-tasks-rules/issues/07-task-plan-items-in-drafts.md)、[日计划生命周期](../../issues/03-daily-plan-lifecycle.md#answer)、[目标与任务模型 Q15](../../issues/05-goal-task-model.md#answer)、[草稿交互](../../issues/29-day-draft-state-variants.md#answer)、[日计划契约 Q15、Q20、Q33 与第三轮 Q4、Q6](../../issues/48-contract-dayplan-execution.md#answer)、[数据库 schema](../../../../docs/design/database/schema.md#draft_revision_item)、[归属 ADR](../../../../docs/adr/0002-task-goal-attribution.md)、[OpenAPI](../../../../docs/contracts/openapi.yaml) 与 [实际画板和 Components](../../../../docs/design/frontend/planloom.fig)。使用 OpenPencil CLI 分别检查了层级和文字节点。下表为 `eval` 返回的文件节点 ID。

| 画板与字段 | 实现入口 | 验收证据 |
| --- | --- | --- |
| 默认画板 `0:39880`、`0:40119`。任务标题、归属路径、时段、活动标签、字段变化、安排理由。 | `getDraft`、`listDraftRevisions` | 正式 Flyway 与 SQLite 验证批量任务读取。Playwright 在打包服务上验证 TASK 标题与归属投影，完整默认画板状态含复习项，留待复习计划项可用后联验。 |
| 不可排程 `0:42434`。关联任务已取消、原关联任务、定位操作。 | `replaceDraft`、`getDraft`、`updateDraftItem` | 真实 HTTP Expect Test 记录六种阻断场景、前置依赖取消标志及 Web 带冲突保存。浏览器确认当前任务与直接依赖的冲突提示。 |
| 作息未配置 `0:42682`。无活动色带、两项 TASK、容量冲突、保留初始 AI 容量与三项未安排任务。 | `replaceDraft`、`createDraftItem`、`getDraft` | 真实数据在无作息配置的打包服务中经浏览器加入两个设计任务。双视口通过横向溢出 0 的快照和正式画板严格像素门禁。 |
| 新增表单 `0:43048` 与编辑表单 `0:43307`。已有任务或活动标签、关联任务、时段、AI 理由只读。 | `createDraftItem`、`updateDraftItem`，复用 `listTasks` | 打包服务浏览器经两类表单保存，从草稿读回最新结果。修改关联任务按字段版本判断。 |
| 展开未安排任务 `0:45342`。同一 AI 修订的名称和原因。 | `replaceDraft`、`getDraft`、`listDraftRevisions` | 保留最近 AI 修订及各独立修订的任务与原因，反映在未配置作息样例。 |
| Components 的 `Field/Input` `0:140`、`Choice` `0:459`、`Alert` `0:477`、`Dialog/Parts` `0:511`、`Alert/Inline` `0:1904`。 | 草稿表单与提示 | 复用日计划 Dialog、选择框与冲突布局，按操作与状态验证。 |

- `SCHEDULING_CONFLICTS` 报告直接前置尚未实际完成等冲突。包含 `NOT_SCHEDULABLE` 时 MCP 返回 422 `TASK_NOT_SCHEDULABLE`，两者均附完整 `schedulingConflicts`。只有任务状态本身有明确的单一变更时刻才填 `changedAt`。
- 独立任务显示空归属路径。多归属任务按已有稳定归属顺序选第一条有效路径，均无效时显示第一条现有路径；校验按每条路径自身的目标、阶段和里程碑状态计算。
- Web 和 MCP 的草稿快照一致使用现有数据库表。作息未配置时，TASK 容量冲突以当天全部相关 TASK 计划项合并计时。LIFE 继续保留既有标签与作息校验。


## 验收差异

- 两个视口使用正式导出、同一业务日期和两项任务，横向溢出均为 0。以 S1 的 7,000 像素容差核验顶部导航下方。1440×900 的差异从 35,421 降至 5,822 像素，1366×768 从 34,642 降至 5,794 像素，均通过严格门禁。重复截图的差异均为 0，水平平移 4 像素的对照差异分别为 26,615 和 25,868 像素。全页的诊断差异从 38,608／37,826 降至 9,009／8,978 像素。页面保留「返回日计划」入口。OpenPencil 读取 `0:42682` 确认第二项为 `11:10–12:00`、50 分钟，页面仍按草稿时段与时长展示。
- 默认、不可排程和表单等完整画板包含 REVIEW 计划项。当前验证覆盖对应 TASK 交互和投影，尚未用相同完整数据进行这些画板的逐像素验收。
- 任务实际完成由隔离 SQLite 设置完成事实，带真实关联业务日。工单 11 接通任务完成入口后需串联 Web 完成与排程重新判定。
- 新增规则不改变 LIFE 行为。相邻 TASK 块按当前全局休息设置校验，重叠单独报告；实际 5 分钟、最少 10 分钟时 MCP 拒绝并返回 `missingBreak`。
