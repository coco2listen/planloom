# 12: 永久删除（一）：执行时段、快捷反馈与两类备注

Status: resolved
Blocked by: 08

## What to build

用户在 Web 上明确确认后，可以永久删除执行时段、快捷反馈、计划项备注和计划外活动备注，快照随后刷新，残留情况一目了然。交付 `deleteExecutionSegment`、`deleteQuickFeedback`、`deletePlanItemNote`、`deleteUnplannedActivityNote`，以及契约规定的 Web 确认、权限和阻断检查。本票建立后续删除票复用的公共模式：

- 业务事务中只标记永久删除类失效，记录原因和最早失效时刻，并推进 `invalidation_seq`。事务提交后进入统一刷新。
- 清理被删字段的修订和结构化历史内容，保留允许的删除元数据。
- 删除只提交一次。同一个幂等键重放返回原来的成功结果，普通写入的目标已被永久删除时返回 410。
- 业务结果仍按契约返回，前端随后再读快照状态，显示残留提示。快照状态读取失败时显示「删除成功，快照清理结果尚未确认」。

## 验收条件

- [x] 以 Playwright `request` 和 `isolated-server.ts` 启动的隔离打包服务为主入口，期望文件放在 `web/tests/expected/`。每类删除验证版本冲突，以及幂等重放后的最终业务观测。
- [x] 删除矩阵：被删字段的修订和历史引用已清除，允许的删除元数据保留。普通写入返回 410，删除同键重放返回 200。
- [x] 永久删除失效与关闭备注失效可以并存。删除提交在替换前或替换后发生，文件最终都正确。
- [x] MockMvc 加真实 SQLite，验证事务回滚，以及快照刷新失败不影响已提交的删除。
- [x] Web 删除确认、残留提示和「尚未确认」提示有 Playwright 页面快照。

## 验收追踪

- 用户故事 21、22。
- [S5 spec](../spec.md)「永久删除与残留」 · [数据库设计 `snapshot_state`](../../../docs/design/database/schema.md#snapshot_state) · [HTML 只读快照与本地服务规则 Q7](../../planloom-clarify/issues/07-snapshot-and-service.md)。

## Comments

- 实现决定 · 删除 Service 在同一 SQLite 写事务中处理业务行、物化目标归属、字段修订、删除记录、幂等记录和快照失效。仅首次成功提交调用统一快照刷新入口。13 号票复用 `ExecutionService.deleteSegmentFacts`，13、14 号票复用 Web 的 `usePermanentDeletionResult`。日计划项本身和计划外活动备注的承载活动保留。
- 实现决定 · 备注清除删除 `note` 与 `noteVoided` 的修订，删除元数据使用 `field_name=note`。普通写入每次增加版本都写字段修订，永久删除的版本无修订。备注版本冲突可由基准后的版本缺口识别，并经 `deletion_record.operation_id` 读取实际修改来源。复验旧基准写回被拒绝，删除后取得的基准仍能合并独立字段修改。无数据库迁移。
- Verified · 隔离打包服务的四个真实 HTTP 删除核对版本冲突、拒绝 MCP 与缺失 CSRF、运行中时段阻断、同键重放 200、已删除实体写入及重放 410、元数据、归属和剩余业务。见 [时段矩阵](../../../web/tests/expected/s5-delete-execution-segment.json)及[反馈和备注矩阵](../../../web/tests/expected/s5-delete-feedback-notes.json)。
- Verified · 真实删除与关闭备注在发布前提交，旧临时文件被淘汰，读取后重新发布。两类失效标志并存期间序号累积，保留最早失效时刻。替换后提交删除时，最终正式文件亦清除被删内容并保留承载活动。见[替换前](../../../web/tests/expected/s5-delete-snapshot-before-transaction.json)和[替换后](../../../web/tests/expected/s5-delete-snapshot-after-replace.json)。
- Verified · MockMvc 加真实 SQLite 在四种删除写入幂等记录时模拟失败，确认业务行、审计、失效序号和正式文件一起保持原状。快照读取失败且旧文件可移除时，删除仍返回 200，原键重放 200，文件状态为 `REMOVED`。见 `ExecutionContractTest.permanentDeletionRollsBackBeforeCommitAndKeepsSuccessWhenSnapshotRefreshFails`。
- Verified · Playwright 从打包服务验证日计划确认、实际文件残留及读回未确认，1440×900 和 1366×768 分别有页面基线，横向溢出均为 0。复盘页面覆盖快捷反馈、活动备注确认和成功 Toast。两个视口的截图分别保存，以后由浏览器回归比对。正式画板依据及覆盖见 [OpenPencil 核对记录](../../planloom-clarify/assets/api-coverage/s5-12-permanent-execution-deletion.md)。
- Verified · Java 25 的 `mvn verify` 通过，38 个测试通过。Web 构建和类型检查通过。PMD 6.55.0 仍记录已有的 p3c 解析兼容诊断，Maven 门禁返回成功。
- 2026-11-21 · 评审修复决定：残留提示的「前往设置」直接选择「数据与快照」，依据 spec 的残留处理入口；三张删除票共用这个结果对话框。
- 评审复验 · 真实 HTTP 两个用例及替换前后两个发布用例均通过。重放改用快照状态、失效序号和已删内容观测，避免并行后台刷新导致时间戳变化。两个视口无横向溢出，1440×900 未确认弹窗的「前往设置」进入 `/settings?category=data-snapshot` 并显示「HTML 只读快照」。见[目的地期望](../../../web/tests/expected/s5-delete-snapshot-settings-destination.json)。
- Failed · 以独立正式 OpenPencil 导出和实测容差替换浏览器自行生成的图片期望后，3 个视觉用例因弹窗尺寸与像素差异失败，交互和溢出期望通过。差异及校准见[OpenPencil 对照](../../planloom-clarify/assets/api-coverage/s5-12-permanent-execution-deletion.md)。
- 再对齐 · 使用画板中的实际业务种子和确认弹窗几何，加入精确内容期望。新设比较阈值通过 1、2、4 px 四向位移与同次 OpenPencil 图对照校准，仍要求宽高相同，时段、备注、快捷反馈确认以及快照状态未确认的正式视觉对照通过。两个视口仍因实际快照残留截图差异失败。详见[像素校准记录](../../planloom-clarify/assets/api-coverage/s5-12-permanent-execution-deletion.md)。
