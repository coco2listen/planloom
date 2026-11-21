# 13: 永久删除（二）：计划外活动

Status: resolved
Blocked by: 12

## What to build

用户永久删除计划外活动前会看到预览，预览列出自由文本中匹配到的残留并给出说明。`previewUnplannedActivityDeletion` 负责预览。`deleteUnplannedActivity` 在执行时同事务重新校验，删除前核对复习达标与执行时段之间的合法关系，存在达标记录时阻断删除。失效标记、刷新和残留提示沿用 12 票的模式。

## 验收条件

- [x] 预览中的自由文本匹配和说明，执行时同事务重校验（预览后数据变化的情况）。
- [x] 有复习达标记录时阻断删除，并返回契约中的原因。
- [x] 版本冲突、幂等重放、删除矩阵和 410，沿用 12 票的真实 HTTP 入口和期望文件。
- [x] 事务回滚的 MockMvc 用例。
- [x] 预览和阻断提示的 Web 页面快照。

## 验收追踪

- 用户故事 21。
- [S5 spec](../spec.md)「永久删除与残留」。

## Comments

- 实现决定 · 双入口共享活动删除弹窗。预览以活动版本、删除范围、阻断原因及与当前名和旧名匹配的片段生成依据。作用域变化在写事务中返回 `PREVIEW_OUTDATED`，弹窗内重读影响后要求重新确认。阻断弹窗关闭后刷新活动详情。
- 实现决定 · 删除与实体清理、仅含元数据的审计、幂等记录和快照失效在同一 SQLite 写事务中完成。跨模块清理由复习模块执行，时段及物化归属复用 12 号票的删除能力。提交后刷新文件，复用 12 号票的快照结果提示。无数据库迁移。
- Verified · 隔离打包服务的真实 HTTP 验证有效达标返回 `409 ACTIVITY_HAS_REVIEW_PASS`，以及 `VERSION_CONFLICT`、`PREVIEW_OUTDATED`、MCP 拒绝、同键重放 200、普通写入 410。删除矩阵逐项核对活动、时段、物化归属、有效与已清除处置意愿、已撤销达标、字段修订及审计元数据。旧 HTML 含已删备注，新文件清除备注并保留其他活动中的引用；快照失效序号为 0 → 1 → 1。见[HTTP 与数据期望](../../../web/tests/expected/unplanned-deletion.json)。
- Verified · `ExecutionContractTest.activityDeletionRollsBackWhenRecordingIdempotencyFails` 经 MockMvc 和 Flyway 隔离库在写入幂等记录时注入失败。活动、时段、达标历史、快照序号和删除审计的观测保持原状，活动的预览依据仍相同。
- Verified · Chromium 从隔离打包服务验证预览、其他窗口恢复后阻断、预览过期后再次确认，以及快照读回失败提示。1440×900 与 1366×768 均为横向溢出 0，两个视口的四张弹窗 PNG 回归基线与 [语义快照](../../../web/tests/expected/unplanned-deletion-dialogs.json) 联验通过。画板和实际测试种子有差异，严格像素门禁交集成验收复跑。设计依据见[OpenPencil 对照](../../planloom-clarify/assets/api-coverage/s5-13-unplanned-activity-deletion.md)。
- Verified · Java 25 的 `mvn verify` 共 39 项通过，前端构建和类型检查通过。打包服务的本票两例在基线审核后再次通过，已有活动作废／恢复用例也通过。
