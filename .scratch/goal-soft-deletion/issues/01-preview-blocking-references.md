# 01: 在目标删除预览中定位并阻止活跃引用

**What to build:** 用户准备删除目标时，能看到其他工作对专属任务的强制依赖，以及待执行草稿对专属任务的引用。Web 指明任务、引用来源、原因和处理方式。用户处理引用后重新预览；服务端在实际提交时复核。

**Blocked by:** None

**Status:** resolved

- [x] 以根任务的当前有效归属识别专属任务及继承归属的子任务。分别构造其他目标的任务强制依赖专属子任务、待执行草稿引用专属任务两种情形。Web 预览可定位对应任务及外部工作或草稿；使用当前预览直接提交仍被拒绝，所有对象读回保持原状。
- [x] 用户通过既有入口处理引用后，重新预览可看到该项阻断已解除。预览之后新增引用时，旧依据不能提交。MCP 请求预览或执行删除由服务端拒绝。
- [x] 被引用的共享任务仍归属其他目标，此类引用不能被误列为“待删专属任务”的阻断。仅有历史正式计划引用时，不误报为待执行草稿；本票继续执行现有历史保护。
- [x] 按 ADR 0014 评审预览及提交的设计、记录覆盖，再调整服务端与 Web。用隔离服务的 HTTP 与 Chromium Expect Test 核对阻断、解除和过期三种结果。可执行预览的描述与本票实际发布的删除语义一致，“专属任务将退出当前工作”随 02 的事务行为同时启用。

关联[需求 09 规格](../spec.md)中的活跃引用、真实确认及过期预览。

## Answer

- 预览以当前根任务的归属确定专属任务树。外部任务的强制依赖逐条显示来源和前置任务，待执行草稿按业务日期定位计划项或 AI 未安排任务。任务详情可核对依赖，关系继续通过 Goal Planning 维护。草稿继续通过草稿页编辑计划项或拒绝。处理后回到删除预览刷新并重新确认。
- 两个活跃引用明细进入原有预览依据，写事务重新计算。过期依据返回 `409 PREVIEW_OUTDATED`，当前被阻断的依据返回 `409 DELETION_BLOCKED`，预览和拒绝响应的引用明细一致。MCP 令牌在两入口均返回 `403 CHANNEL_FORBIDDEN`。
- 隔离服务 HTTP Expect Test 核对目标和任务读回一致、共享子任务与草稿共享任务不形成阻断、删除草稿计划项后旧修订不形成阻断、未安排 AI 项仍可定位、发布及过期后不再属于活跃草稿。既有作废时段、验收记录和待确认变更继续受保护。可执行预览仍说明专属任务会成为独立任务，随 D02 事务同步改成退出当前工作。[外部依赖](../../../web/tests/expected/goal-deletion-external-reference.json) · [草稿与历史](../../../web/tests/expected/goal-deletion-active-draft-reference.json) · [既有保护](../../../web/tests/expected/permanent-goal-task-blockers.json)
- Chromium Expect Test 核对跳转外部依赖和草稿、草稿页删除计划项、局部解除后刷新、过期提示，以及最后一次刷新仍需确认。1440、1366 和 390 px 下页面与对话框横向溢出均为 `0`。契约覆盖先于实现记录，Redocly 与结构检查通过。[Chromium 快照](../../../web/tests/expected/goal-deletion-active-references-browser.json) · [API 覆盖](../../planloom-clarify/assets/api-coverage/goal-soft-deletion-01-active-references.md)
