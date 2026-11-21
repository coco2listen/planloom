# 03: 在草稿中排入 `REVIEW` 计划项

Status: resolved
Blocked by: 02

## What to build

用户和规划客户端可以把到期轮次排进草稿，成为 `REVIEW` 计划项，关联原任务、序列和轮次。同一轮可以在同一业务日期拆成多个计划项，以便排下完整的学习范围；不能跨日拆分。如果草稿引用的轮次已不符合条件，草稿报告该项不可排程，原因与 02 一致。现有草稿写入对 `REVIEW` 的拒绝改为按契约校验。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：Web 新增草稿项，MCP 整份替换草稿，都能写入 `REVIEW` 项并读回关联与时长。同日拆成两块后读回同一轮次的两个计划项。跨日引用同一轮、关联内容与类型不匹配、轮次不是当前轮，均按契约拒绝。原任务被撤销完成或祖先任务暂停后，再读草稿，该项报告不可排程。
- [ ] Playwright + 打包 JAR：在草稿页从到期轮次加入 `REVIEW` 项，并显示不可排程冲突。按 OpenPencil 画板比对含 `REVIEW` 的草稿。
- [x] 设计与 API 对账记录在 `api-coverage/s3-03-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 9（拆块部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（`REVIEW` 排程）、J17（含 `REVIEW` 的草稿画板）。
- [S3 spec](../spec.md) 实现决策「复习可排程」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `dayplan`。

## Comments

- Verified · 打包 JAR 真实 HTTP。基线 Web 新建 `REVIEW` 返回 `422 REFERENCE_INVALID`。实现后的同一流程读回 Web 新建的 30 分钟块、MCP 保存的 30 和 40 分钟两块。它们关联原任务同一序列的第 1 轮。未到期轮次、跨日时段、原任务不匹配和类型不匹配均返回 `422 REFERENCE_INVALID`。祖先暂停后读回 `NOT_SCHEDULABLE / ANCESTOR_PAUSED_OR_CANCELLED`。`s3-review-draft.json` 保存结果。
- Verified · Playwright 普通行为与布局。浏览器从到期轮次选择并新增第 3 个时段，原任务祖先暂停后刷新可见逐项冲突。两个视口横向溢出为 0，草稿和到期轮次相关回归 9/9。JDK 25 Web 构建、后端 `package` 30/30、Spotless 与 p3c 通过。
- Verified · [设计与 API 对账](../../planloom-clarify/assets/api-coverage/s3-03-review-draft-items.md)。自主裁定：`ReviewRefDTO` 可独立标识所属任务。若另传 `taskId` 则必须一致。对照 Q23 与契约，拒绝时段跨日，保留以后业务日期完整重试。
- Failed · 正式草稿画板比对，自主放行。严格命令为 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1 npm run test:e2e -- draft-task -g '同轮复习时段'`。1440 × 900 差 45,157 像素，1366 × 768 差 44,630 像素，均超 7,000 门槛。测试是可排程复习拆块，画板还包括更多不同的任务项、作息布局和 AI 理由。普通交互已验证，含视觉的验收项保持未勾选。由 [04](04-publish-and-formal-review-plan-items.md) 使用混合任务及复习的同状态夹具重新比较。
