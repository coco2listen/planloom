# 07: 计划外活动关联原任务、序列和轮次

Status: resolved
Blocked by: 05

## What to build

用户在记录或修改计划外活动时，可以把它标记为复习，并明确关联原任务、序列和轮次。没有关联任务时不能标记为复习。任务、序列和轮次必须彼此一致。目前计划外活动写入会以「复习标记当前不可用」拒绝复习字段，这一票按契约放开。共用详情右栏展开原任务锁定的学习范围与完成标准。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`createUnplannedActivity` 和 `updateUnplannedActivity` 写入复习关联后，读回关联关系。没有关联任务返回 422 `NOT_LINKED_TO_TASK`。序列不属于该任务、轮次越界等不一致的关联，按契约拒绝（如 `REFERENCE_INVALID`）。关联已暂停或已结束序列时的行为，以实现时核对的契约和复习业务规则为准。失败后读回不变。取消复习标记后读回无关联。
- [x] Playwright + 打包 JAR：在日计划的计划外活动详情中设置复习关联，右栏展开学习范围与完成标准。按 OpenPencil 画板比对「计划外活动详情_复习待确认」（不含确认按钮的行为）。
- [x] 设计与 API 对账记录在 `api-coverage/s3-07-*.md`。
- [x] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 11（承载关系部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1。
- [S3 spec](../spec.md) 实现决策「达标与序列维护」 · [复盘状态与跨页交互](../../planloom-clarify/issues/42-day-review-state-variants.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `execution`。


## Comments

- **Verified** · 打包 JAR 的 `unplanned-review-link.spec.ts` 验证创建 201、改换关联 200、清除关联 200，随后经 Web 和 MCP 读回同一复习事实。未绑定任务为 422 `NOT_LINKED_TO_TASK`，序列归属错配、轮次缺少到期依据和新关联作废序列为 422 `REFERENCE_INVALID`，第 6 轮越界为契约定义的请求校验 400 `VALIDATION_FAILED`，过期版本返回 409 `VERSION_CONFLICT` 和 `review` 字段。失败后读回状态与版本不变。MCP 创建为 403 `CHANNEL_FORBIDDEN`。期望见 `s3-unplanned-review-link.json`。
- **Verified** · 浏览器联测活动创建和编辑，未关联任务时开关禁用，取消关联会清除开关及轮次。显式选择原任务和轮次后，详情读回学习范围、完成标准与到期日。双视口横向溢出均为 0。最后一次打包 JAR 的专项测试 2/2，通过既有活动交互回归 1/1。整合前后相关普通回归共 14/14，已有快照保持。
- **Verified** · 完成[设计与 API 对账](../../planloom-clarify/assets/api-coverage/s3-07-unplanned-review-link.md)。自主裁定依据 06 Q24 与契约 `ReviewRoundVO.dueDate`。关联允许已暂停、已结束以及尚未到期但已确定到期日的轮次，后续达标另验状态与到期。作废序列拒绝新关联，旧关联仍可读。已有后续轮次关联的前一轮被撤销时，依据旧达标完成日和当前间隔显示到期日。已结束和作废状态用隔离 SQLite 的正式迁移及约束准备数据，因为达标写入由 09 交付。OpenAPI、画板和数据库迁移沿用既有版本。
- **Verified** · 严格视觉以 OpenPencil `0:53021` 的计划外活动共用右栏为准，比较范围从右栏顶部到达标操作之前。macOS 27.2.1、Chromium 159.0.8154.6、DPR 1，带 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 的专项共 2 条通过。1440×900 和 1366×768 的差异均为 **5,116 像素**，低于既有 **7,000** 门槛，无放行。截图、画板、差异图和像素计数作为 Playwright 附件。JDK 25.0.4.1 下先运行 Web 构建再打包，后端最终测试 30/30，Spotless 与 p3c 验证通过。首次并行打包时既有 SQLite 锁竞争样例出现一次偏差，重跑及最终打包均已通过。
