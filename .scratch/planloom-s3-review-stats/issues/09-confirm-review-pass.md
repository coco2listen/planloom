# 09: 从复习计划项或计划外活动确认达标

Status: ready-for-agent
Blocked by: 04, 07

## What to build

用户完成一次复习后，可以继续纠错和重试；完整覆盖锁定的完成标准后，再从 `REVIEW` 计划项或已关联轮次的计划外活动确认达标。达标日期取承载记录的业务日期，补确认也按原记录的日期推导下一轮的到期日。承载记录不能早于本轮到期日，也不能早于前一轮的完成日期。第五轮达标后序列结束。确认达标不改写其他计划项、已冻结的计划或执行事实。执行完成、估计进度和快捷反馈保持原有含义，不等同于达标。这一票的确认入口在日计划。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR（F3）：第 3 轮承载记录早于到期日、早于第 2 轮完成日期，均被拒，读回序列不变。成功确认后读回下一轮到期日、序列版本和达标记录。同键重放返回原 201，不重复推进；异键再次确认已达标的轮次返回 409 `REVIEW_ROUND_ALREADY_PASSED`。非当前轮次、序列不在进行中、承载记录已作废，分别返回对应的 409。补确认过去日期的记录，下一轮到期日从该日期起算。第五轮达标后序列为 `ENDED`。分别用 `REVIEW` 计划项和计划外活动作承载记录，比较统一的可读结果。
- [ ] 真实 HTTP + 打包 JAR（多块同轮）：同一轮在同一业务日期拆成两个 `REVIEW` 项时，从其中一块确认达标后，本轮只推进一次，另一块不能再确认同一轮。另一个业务日期的记录不能与这一天的记录拼成一次达标。
- [ ] MockMvc + 真实 SQLite（F7、J5）：用同步点强制两个确认请求交错，只推进一轮。唯一索引冲突翻译为契约 `Problem`，且无半写。
- [ ] 真实 HTTP 渠道矩阵：`confirmReviewPass` 只接受 Web，MCP 返回 403 `CHANNEL_FORBIDDEN`。
- [ ] Playwright + 打包 JAR（J14）：在日计划确认 `REVIEW` 项或计划外活动达标后，任务详情的序列和日计划同步刷新。覆盖提交中防重复与被拒原因的展示，并按 OpenPencil 画板比对「复习已达标」及三种补确认被拒的状态。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-09-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 10、11、12。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) F3、F7（`confirmReviewPass` 并发与幂等）、J5（复习唯一性）、J7、J13、J14。
- [S3 spec](../spec.md) 实现决策「达标与序列维护」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `confirmReviewPass` · [复习接口](../../planloom-clarify/issues/50-contract-schedule-rule.md)。
