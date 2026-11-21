# S3 12 · 在复盘中补录与修正执行

OpenPencil 核对 `day-review` 修正结束时刻（`0:52371`）与记录计划外活动遇到运行中计时（`0:52690`）。执行冲突反馈和右栏沿用日计划的共用组件。复盘展示计划层只读，执行层权限来自 JAR 读回的 `allowedActions`，过去日期使用同一组执行写入接口。

| UI 与事实 | Operation | 模型与约束 |
| --- | --- | --- |
| 补录时段、补录后刷新汇总 | `createPlanItemExecutionSegment`、`createUnplannedActivityExecutionSegment`、`getDayReview` | 复盘重读执行汇总与同一计划版本 |
| 修正运行中的计时 | `getDayReview`、`getDayPlan`、`stopTimer` | 弹层从当前计时的开始时刻构造默认值。冲突处理入口先读最新计时，跨日时按开始日期读取日计划。后端校验结束时刻和跨执行载体重叠 |
| 已有时段修正、作废、恢复、回滚 | `updateExecutionSegment`、`voidExecutionSegment`、`restoreExecutionSegment`、`deleteExecutionSegment` | 沿用共用详情中的命令与执行权限。每次成功写入后重新读取复盘及日计划缓存 |
| 记录计划外活动与处置意愿 | `createUnplannedActivity`、`updateUnplannedActivity` | 表单使用 07 的复习关联与 08 的处置意愿写入，遵守所选日期的允许动作 |
| 拒绝重叠后修正并重试 | `SEGMENT_OVERLAP` Problem | 读取 `segmentConflicts` 的载体名称、开始时刻和运行状态。计时修正成功后保留上一层表单，用户手动再保存并重新校验 |

以上操作沿用现有契约与正式画板。跨页共用同一套命令、读回与失败提示。
