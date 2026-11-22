# 02: 首次引导接口契约设计

**What to build:** 按 ADR 0014 先在设计稿里定下首次引导的新接口，再由后续工单手写实现：只保留读取进度和「完成首次引导」，进度只含 `aiSkipped` 与 `completedAt`。见 [spec](../spec.md)「领域与契约」。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] `docs/contracts/openapi.yaml` 删除「完成首次引导步骤」与「重新查看首次引导」，以及只被它们使用的 schema 和 `WelcomeStep`
- [ ] 新增「完成首次引导」operation：请求体只有必填布尔 `aiSkipped`；无基础模板时 422 `WELCOME_STEP_INVALID`；已完成时幂等返回现有进度；响应按 ADR 0012 使用 `Result<WelcomeProgressVO>` 与 `Problem`
- [ ] `WelcomeProgressVO` 收窄为 `aiSkipped`、`completedAt`；文档中提到 `replayWelcome` 的约定同步删除
- [ ] 在 `.scratch/planloom-clarify/assets/api-coverage/` 新增本次覆盖记录：对照 spec、业务规则、数据库设计与定稿设计，列出覆盖与缺口
- [ ] 评审由智能体完成，不需要人工：交给一个独立子智能体按 ADR 0012、ADR 0014 与 `.scratch/planloom-clarify/issues/15-api-draft.md` 的 `## Answer` 审查，修正其发现的问题后把评审结论追加到本文件 `## Comments`
- [ ] 契约文件仍不被构建、运行与测试依赖
