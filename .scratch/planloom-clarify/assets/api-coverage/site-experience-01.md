# 草稿裁决与计时的请求结果核实

依据[工单 01](../../../site-experience-motion/issues/01-publish-and-time.md)、[日计划生命周期 Q3–Q6、Q16](../../issues/03-daily-plan-lifecycle.md#answer)、[执行与复盘 Q8、Q10、Q14–Q16](../../issues/04-execution-and-review.md#answer)、[Web 与 MCP 渠道](../../issues/02-confirmation-channels.md#answer)、[API 业务约定](../../issues/15-api-draft.md#answer)、[数据库设计](../../../../docs/design/database/schema.md)、[页面要求](../../issues/26-day-plan-design.md#answer)和 ADR 0010–0014。

| 覆盖 ID | 结果核实操作 | 响应数据 |
| --- | --- | --- |
| DY05 | `readPublishDraftResult`、`readRejectDraftResult` | `FormalPlanSummaryVO`、`DraftRecordVO` |
| EX01 | `readStartPlanItemTimerResult`、`readStartUnplannedActivityTimerResult`、`readStopTimerResult` | `ExecutionSegmentVO` |

所有操作复用原写入的 DTO，要求相同的作用对象和 `Idempotency-Key`。使用独立的 `POST …/result` 读取，保留原请求体的结构和隐私。结果查询在原业务模块的只读事务中复用 `idempotency_record` 的请求指纹与资源标识。未查到已提交的键返回 `200` 与 `data: null`。与原请求用途、对象、内容或渠道不一致的已占用键返回 `422 IDEMPOTENCY_KEY_REUSED`。服务端在路由入口限制 Web 同源及 CSRF；有效 MCP 令牌仍收到 `403 CHANNEL_FORBIDDEN`。

业务聚合读回继续展示最新有效事实。发布结果归因到事务中原请求的正式计划，后续合法编辑可以使回读版本递增。开始、切换、停止按关联的真实执行时段辨别对象、业务日期与状态。独立写入产生相同的计划或执行状态时，原键没有对应结果。缺少可归因结果时保留原请求供用户核实或重放。复盘确认、版本校验、依赖校验、作息与排程条件仍由既有业务入口执行，未引入数据库变更。

原计时请求的指纹匹配且执行时段已永久删除时，核实接口返回 `410 RESOURCE_DELETED`。浏览器显示删除结果，读回最新日计划并解除待核实锁。`day-command-recovery.spec.ts` 用真实停表、永久删除及原键同请求体验证这条路径。

同一标签页跨路由的待核实请求按规划空间保留在内存。切换服务进程后先读回当前 SQLite 路径，再显示该路径的待核实请求。继续核实或重放前重新检查路径。打包 Chromium 用例覆盖三种网络中断、另端同类操作、同键新内容/对象拒绝、Web 专属边界、主动离开和回到原业务日期。真实 AI 客户端与 stdio 交付链留给 LO05、LO06 的主责工单。
