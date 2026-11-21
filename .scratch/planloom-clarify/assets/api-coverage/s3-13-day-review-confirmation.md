# S3 13 · 已确认复盘与确认后更新

OpenPencil 核对正式画板「确认复盘弹窗」（`0:52064`）、「复盘已确认」（`0:51082`）、「确认后有更新」（`0:51387`）和「计划外活动 · 复习已达标」（`0:53345`）。业务规则见 [执行与复盘 Q10、Q11、Q26.1](../../issues/04-execution-and-review.md) 与 [复盘状态和跨页交互](../../issues/42-day-review-state-variants.md)。

| UI 与事实 | Operation | 模型与约束 |
| --- | --- | --- |
| 当天或过去日期确认复盘 | `confirmDayReview` | Web 专属，`Idempotency-Key` 必填。同键回放首个 201 `DayReviewConfirmationVO`，异键 409 `DAY_REVIEW_ALREADY_CONFIRMED` 含 `dayReviewConfirmedAt`，未来日期 422 |
| 确认弹层与待核对提醒 | `getDayReview`、`confirmDayReview` | 从聚合返回的日期、汇总和待核对事实渲染弹层。待核对状态持续可见，不阻止确认 |
| 首次确认与确认后更新 | `getDayReview` | `DayReviewConfirmationStateVO` 读取不可变确认与同日执行修订、复习达标或撤销的最近时刻。日计划变化和复盘确认本身不产生后续执行更新 |
| 复盘中的复习确认与撤销 | `confirmReviewPass`、`undoReviewPass`、`getDayPlan`、`getTaskDetail` | 共用右栏的承载记录与序列版本，读回各页面缓存。已完成的原任务不显示再次完成入口 |
| J29 供快照联验的确认事实 | `confirmDayReview`、`getDayReview` | 当日首次确认行与 `CONFIRM_DAY_REVIEW` 操作在同一写事务提交，保留同一确认时刻。现有复盘读取公开确认事实 |

同一 SQLite 读事务读取计划和执行投影及确认。执行修订查询按该日已有承载对象的标识批量读取，复习达标使用其完成业务日期。后续写入以操作标识判断顺序，控制时钟处于同一毫秒时仍可区分确认与之后的写入。
