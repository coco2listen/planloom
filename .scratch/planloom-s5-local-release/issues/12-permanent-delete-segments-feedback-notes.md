# 12: 永久删除（一）：执行时段、快捷反馈与两类备注

Status: ready-for-agent
Blocked by: 08

## What to build

用户在 Web 上明确确认后，可以永久删除执行时段、快捷反馈、计划项备注和计划外活动备注，快照随后刷新，残留情况一目了然。交付 `deleteExecutionSegment`、`deleteQuickFeedback`、`deletePlanItemNote`、`deleteUnplannedActivityNote`，以及契约规定的 Web 确认、权限和阻断检查。本票建立后续删除票复用的公共模式：

- 业务事务中只标记永久删除类失效，记录原因和最早失效时刻，并推进 `invalidation_seq`。事务提交后进入统一刷新。
- 清理被删字段的修订和结构化历史内容，保留允许的删除元数据。
- 删除只提交一次。同一个幂等键重放返回原来的成功结果，普通写入的目标已被永久删除时返回 410。
- 业务结果仍按契约返回，前端随后再读快照状态，显示残留提示。快照状态读取失败时显示「删除成功，快照清理结果尚未确认」。

## 验收条件

- [ ] 以 Playwright `request` 和 `isolated-server.ts` 启动的隔离打包服务为主入口，期望文件放在 `web/tests/expected/`。每类删除验证版本冲突，以及幂等重放后的最终业务观测。
- [ ] 删除矩阵：被删字段的修订和历史引用已清除，允许的删除元数据保留。普通写入返回 410，删除同键重放返回 200。
- [ ] 永久删除失效与关闭备注失效可以并存。删除提交在替换前或替换后发生，文件最终都正确。
- [ ] MockMvc 加真实 SQLite，验证事务回滚，以及快照刷新失败不影响已提交的删除。
- [ ] Web 删除确认、残留提示和「尚未确认」提示有 Playwright 页面快照。

## 验收追踪

- 用户故事 21、22。
- [S5 spec](../spec.md)「永久删除与残留」 · [数据库设计 `snapshot_state`](../../../docs/design/database/schema.md#snapshot_state) · [HTML 只读快照与本地服务规则 Q7](../../planloom-clarify/issues/07-snapshot-and-service.md)。
