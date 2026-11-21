# S2 任务 06：目标与里程碑生命周期

依据为 [S2 工单](../../../planloom-s2-goals-tasks-rules/issues/06-pause-resume-cancel-archive-goals.md)、[确认渠道 Q2、Q11](../../issues/02-confirmation-channels.md#answer)、[目标与任务模型 Q4、Q14–Q15、Q19](../../issues/05-goal-task-model.md#answer)、[目标与任务契约 Q3–Q4、Q25 与取消修正](../../issues/49-contract-goal-task.md#answer)、[数据库设计 §4.6–4.7 与目标状态约束](../../../../docs/design/database/schema.md)、[冻结 OpenAPI](../../../../docs/contracts/openapi.yaml)、[最终交互 G8、G35](../../issues/54-design-gap-fill.md#answer) 和 [页面布局](../../../../docs/design/frontend/page-layout.md)。使用 OpenPencil CLI 对照了 [planloom.fig](../../../../docs/design/frontend/planloom.fig) 中的实际层级、文本、位置和 Components 节点。

| 画板与字段 | 实现入口 | 验收证据 |
| --- | --- | --- |
| `goal-detail` 0:6962、0:7098、0:7234。暂停、过期、恢复的预览包含进行中阶段、未达成里程碑、排程变化与共享任务。 | `previewGoalPause`、`pauseGoal`、`previewGoalResume`、`resumeGoal` | 打包 JAR 中只读预览、真实 D6，以及跨目标的有效归属与继承；浏览器保留弹窗并就地重算。 |
| `goal-detail` 0:5489、0:5110。取消确认、待确认变更失效范围、已取消和路线只读。 | `previewGoalCancel`、`cancelGoal`、`getGoalDetail`、`getAppShell` | 真实 D8、导航读回、同事务故障回滚。 |
| `goal-detail` 0:7370、0:7506、0:7624。里程碑暂停、恢复、取消的任务和引用条件，以及取消时的待确认变更。 | `previewMilestonePause`、`pauseMilestone`、`previewMilestoneResume`、`resumeMilestone`、`previewMilestoneCancel`、`cancelMilestone` | 打包 JAR 的两渠道矩阵、条件和排程差值、独立取消验证。 |
| `goal-detail` 0:5221、0:8343，`goal-list` 0:88836、0:88922。状态徽标、归档标记、取消归档入口与列表开关。 | `archiveGoal`、`unarchiveGoal`、`listGoals` | 打包 JAR 确认已完成与已取消可归档，浏览器读回状态与过滤结果。 |
| `Components` `Dialog/Parts` 0:511、`Dialog/Confirm` 0:1491、`Alert` 0:477、`Badge` 0:20、`Nav/Item` 0:669、`Shell/TopBar` 0:793。 | 所有状态预览与确认、相关的目标详情与全局导航 | 两个视口的操作快照，Esc 关闭后焦点归还，页面与弹窗横向溢出均为 0。 |

## 事务与依据

- Web 预览在只读事务内计算。写事务重新绑定写入对象的版本、关联状态、归属路径、退出条件和受影响提议。间接对象的名称、预计耗时等普通字段不参与依据。MCP 提议保存受影响对象的标识，读取时解析当前名称或永久删除标记。
- 取消写入状态及其修订，再以同一审计操作逐条失效受影响的提议。审核执行器收到正在确认的提议 ID，且这条提议由审核事务完成为 `APPLIED`。MockMvc 用正式 Flyway 与真实 SQLite，在作废提议写入时注入失败并验证原幂等键重试。
- 冻结契约把 `pendingChangesToInvalidate` 定为 `PreviewRefVO`，`RefTargetType` 中缺少 `PENDING_CHANGE`。按每个主目标同时最多一条待确认变更返回其 `GOAL` 或 `MILESTONE` 引用，依据绑定具体提议 ID，确认后可按提议 ID 读取状态与原因。

## 视觉验收

双视口使用正式导出，对比顶部 56px 以下区域，容差保持 7,000 像素。按照真实流程确认视觉结构与状态变化，整页严格比较仍超过容差。后方详情的阶段呈现、进度与历史内容存在差异，取消预览额外展示实际不可排程任务范围。各状态的精确差异数见 06 工单。
