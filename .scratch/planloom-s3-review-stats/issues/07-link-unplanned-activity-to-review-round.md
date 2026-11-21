# 07: 计划外活动关联原任务、序列和轮次

Status: ready-for-agent
Blocked by: 05

## What to build

用户在记录或修改计划外活动时，可以把它标记为复习，并明确关联原任务、序列和轮次。没有关联任务时不能标记为复习。任务、序列和轮次必须彼此一致。目前计划外活动写入会以「复习标记当前不可用」拒绝复习字段，这一票按契约放开。共用详情右栏展开原任务锁定的学习范围与完成标准。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`createUnplannedActivity` 和 `updateUnplannedActivity` 写入复习关联后，读回关联关系。没有关联任务返回 422 `NOT_LINKED_TO_TASK`。序列不属于该任务、轮次越界等不一致的关联，按契约拒绝（如 `REFERENCE_INVALID`）。关联已暂停或已结束序列时的行为，以实现时核对的契约和复习业务规则为准。失败后读回不变。取消复习标记后读回无关联。
- [ ] Playwright + 打包 JAR：在日计划的计划外活动详情中设置复习关联，右栏展开学习范围与完成标准。按 OpenPencil 画板比对「计划外活动详情_复习待确认」（不含确认按钮的行为）。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-07-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 11（承载关系部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1。
- [S3 spec](../spec.md) 实现决策「达标与序列维护」 · [复盘状态与跨页交互](../../planloom-clarify/issues/42-day-review-state-variants.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `execution`。
