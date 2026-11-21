# 08: 记录与修改处置意愿

Status: ready-for-agent
Blocked by: 05

## What to build

用户在计划项和已关联任务的计划外活动上记录处置意愿（继续、延期、暂停、取消），表达对后续规划的决定。处置意愿不改变任务状态。Web 通过执行和计划外活动的修改写入。MCP 通过两个专属写入写入，这是 MCP 在执行侧唯一可以做的写入。两个渠道共用执行层或活动的版本，以及同字段冲突检测。未关联任务的计划外活动不能记录处置意愿，并提示「关联任务后才能记录处置意愿」。目前两条 Web 路径都会拒绝 `disposition`，两个 MCP 路由也没有实现，这一票按契约补齐。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：Web 经 `updatePlanItemExecution`、`updateUnplannedActivity`，MCP 经 `updatePlanItemDisposition`、`updateUnplannedActivityDisposition` 写入后，读回处置意愿、执行层版本和 `field_revision(disposition)`；任务状态不变。未关联任务返回 `DISPOSITION_REQUIRES_TASK`。存在有效处置意愿时取消活动关联的任务被拒。计划项不在当前计划返回 409 `PLAN_ITEM_NOT_IN_CURRENT_PLAN`。已作废的活动返回 409 `RECORD_VOIDED`。
- [ ] 真实 HTTP + 打包 JAR（J13）：Web 与 MCP 交替写入同一字段时，返回同字段冲突，带双方值与来源。修改不同字段的写入可以合并。
- [ ] 真实 HTTP 渠道矩阵：两个专属写入只接受 MCP，Web 调用返回 403 `CHANNEL_FORBIDDEN`。
- [ ] Playwright + 打包 JAR：日计划共用详情右栏可编辑处置意愿，并显示未关联任务时的提示与同字段冲突。按 OpenPencil 画板比对「同字段冲突_处置意愿」。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-08-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 处置意愿的归属说明见 [S3 spec](../spec.md) 实现决策「复盘」。S4 的 Plan Tomorrow 依赖这项写入。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) J13、A3。
- [执行记录和复盘](../../planloom-clarify/issues/04-execution-and-review.md) Q3、Q8 · [复盘状态与跨页交互](../../planloom-clarify/issues/42-day-review-state-variants.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `execution`。
