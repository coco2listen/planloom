# 08: 审核后发布或拒绝草稿

Status: ready-for-agent
Blocked by: 07

## What to build

用户在 Web 确认把有资格的 `LIFE` 草稿发布成当日唯一的正式计划，或拒绝草稿并按需留下理由。发布后能从对应日期打开首版正式计划。看到草稿已变化或排程不再可发布时，用户能重新审核最新结果。

## 验收条件

- [ ] MockMvc、正式 Flyway 与真实 SQLite：针对下一个业务日期或仍有效的今日草稿，以草稿 ID、当前整份版本及幂等键调用 `publishDraft`。读回草稿已进入 `PUBLISHED`、业务日的发布标记、第 1 份计划版本与相应计划项。今日较晚发布不补造已过去时段的执行状态或耗时。并发发布只提交一次，同键重试保持原 201 与结果。为已发布的下一业务日期再次创建草稿返回 `PLAN_ALREADY_PUBLISHED`。
- [ ] MockMvc 与真实 SQLite：使用旧草稿版本发布或拒绝，比较 `DRAFT_CHANGED` 中可用的草稿身份和版本信息。作息未配置时，已有草稿仍可保留，但发布返回 `SCHEDULE_NOT_CONFIGURED`。作息已配置时，在读取可发布草稿之后改变相关有效作息，提交以最新排程重算，出现未解决冲突时按契约拒绝。把测试时钟推进到目标业务日结束后，读取仍可见过期只读草稿，提交返回 `DRAFT_EXPIRED`。失败后读回草稿、计划与发布记录，确认没有部分写入。
- [ ] MockMvc 与真实 SQLite：在下一业务日期拒绝草稿 A，读回 `REJECTED`、可选理由与修订。再通过 MCP 为同一业务日期建立初始版本号相同的草稿 B，向 A 提交旧写请求并观察 409 `DRAFT_CHANGED`，详情的 `requestedDraftId` 是 A、`currentDraftId` 是 B，B 未改变。按草稿筛选最近三份拒绝记录，每份的多次修订不会占掉其它草稿名额。
- [ ] 真实 HTTP：有效 MCP 令牌调用 Web 专属 `publishDraft` 或 `rejectDraft` 返回 403 `CHANNEL_FORBIDDEN`。对合法 Web 凭据读取 `allowedActions` 与 `blockedActions`，并以实际写入证明 UI 显示的动作仍须重新校验。
- [ ] 打包 JAR 与 Playwright Chromium：从草稿确认弹窗发布并到日计划查看首版，或填写理由后拒绝。并发变化时弹窗显示重新审核，刷新后才确认，提交中禁用防重提。对过期、阻断、已经发布及已拒绝状态走真实导航。发布响应丢失时呈现「结果待核实」，重连读回，不自动重复提交。两个视口以可达的匹配画板校验状态及操作，横向溢出各快照为 `0`。

## 验收追踪

- [S1 实现 spec](../spec.md) · [验收清单](../../planloom-clarify/assets/implementation-acceptance.md) A2（发布、拒绝）、B1、H3（正式发布）、J2、J14、J17–J18、J31。
- [冻结契约](../../../docs/contracts/openapi.yaml) · [日计划生命周期](../../planloom-clarify/issues/03-daily-plan-lifecycle.md) · [日计划、执行与复盘口径](../../planloom-clarify/issues/48-contract-dayplan-execution.md) · [草稿确认交互](../../planloom-clarify/issues/29-day-draft-state-variants.md)。
- 10 使用首版正式计划验证版本历史。发布时的 `TASK` 和 `REVIEW` 最新可排程复核分别由 S2、S3 接入。S5 用本票的成功发布联验提交后刷新 HTML 只读快照。
