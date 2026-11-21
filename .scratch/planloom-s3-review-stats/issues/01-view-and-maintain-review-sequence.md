# 01: 在任务详情查看并维护复习序列

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

用户在原任务的详情页看到复习序列：当前轮次、各轮到期日、已完成记录、锁定的学习范围与完成标准，以及序列状态。用户可以在 Web 暂停进行中的序列，恢复已暂停的序列，或调整尚未达标轮次的剩余间隔。恢复后继续当前轮次，不补齐逾期轮次。调整间隔后重算后续到期日，已完成轮次保持不变。作废的序列只读，不能恢复。MCP 只能读取序列，不能修改。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`pauseReviewSequence`、`resumeReviewSequence`、`updateReviewSequenceIntervals` 成功后，读回状态、版本、各轮到期日和已完成轮次。对已暂停的序列再暂停、对进行中的序列恢复、对已作废或已结束的序列执行修改、修改已达标轮次的间隔，均按契约拒绝（候选错误码为 `INVALID_STATUS_TRANSITION` 和 `FIELD_LOCKED`，以实现时核对的契约为准）。版本过期返回 409 `VERSION_CONFLICT`。失败后读回状态不变。S2 撤销任务完成后的 `VOIDED` 序列可读回，修改被拒。
- [ ] 真实 HTTP 渠道矩阵：三个写入只接受 Web 凭据，MCP 返回 403 `CHANNEL_FORBIDDEN`。MCP 读取任务详情时，序列信息与 Web 相同，且不含修改动作。
- [ ] Playwright + 打包 JAR：任务详情页显示序列信息。暂停、恢复与调整间隔后，页面读回结果，提交过程中不能重复提交。复习卡片补上画板中的「查看复习间隔」展开。按 OpenPencil 画板比对相同状态的任务详情复习区，两个视口各保存横向溢出为 `0` 的快照。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-01-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 7、8。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) E3（序列读回）、J7（复习序列状态）、J8（复习状态防绕过）、J13（复习）。
- [S3 spec](../spec.md) 实现决策「达标与序列维护」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `repetition` · [复习业务规则](../../planloom-clarify/issues/06-schedule-rules-review.md) · [复习接口](../../planloom-clarify/issues/50-contract-schedule-rule.md)。
