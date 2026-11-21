# 03: 在草稿中排入 `REVIEW` 计划项

Status: ready-for-agent
Blocked by: 02

## What to build

用户和规划客户端可以把到期轮次排进草稿，成为 `REVIEW` 计划项，关联原任务、序列和轮次。同一轮可以在同一业务日期拆成多个计划项，以便排下完整的学习范围；不能跨日拆分。如果草稿引用的轮次已不符合条件，草稿报告该项不可排程，原因与 02 一致。现有草稿写入对 `REVIEW` 的拒绝改为按契约校验。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：Web 新增草稿项，MCP 整份替换草稿，都能写入 `REVIEW` 项并读回关联与时长。同日拆成两块后读回同一轮次的两个计划项。跨日引用同一轮、关联内容与类型不匹配、轮次不是当前轮，均按契约拒绝。原任务被撤销完成或祖先任务暂停后，再读草稿，该项报告不可排程。
- [ ] Playwright + 打包 JAR：在草稿页从到期轮次加入 `REVIEW` 项，并显示不可排程冲突。按 OpenPencil 画板比对含 `REVIEW` 的草稿。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-03-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 9（拆块部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（`REVIEW` 排程）、J17（含 `REVIEW` 的草稿画板）。
- [S3 spec](../spec.md) 实现决策「复习可排程」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `dayplan`。
