# 04: 发布时重新校验 `REVIEW`，正式日计划呈现并调整

Status: ready-for-agent
Blocked by: 03, 05

## What to build

发布草稿时，`REVIEW` 项按最新状态重新校验，不再符合条件的项按契约处理。正式计划中的 `REVIEW` 项按定稿给出警告。用户在日计划中看到 `REVIEW` 项，可以对它计时、补录和修正执行，也可以按正式计划的规则新增、调整或删除它；每次修改都产生新的计划版本。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR（J2）：发布前让原任务撤销完成，或让归属路径失效，发布按契约给出结果。之后在正式计划中读到对应警告。正式计划中新增、改时段和删除 `REVIEW` 项后，读回新版本及版本差异。`REVIEW` 项开始计时、补录时段后，执行事实可读回。
- [ ] 真实 HTTP + 打包 JAR（H3）：记录 `REVIEW` 计划层修改产生的计划版本，供 S5 联验快照触发。
- [ ] Playwright + 打包 JAR：日计划显示 `REVIEW` 项与警告，并可计时和补录。用同数据重做 S2 遗留的混合 `REVIEW` 日计划和草稿画板比对（J17），沿用 S1 标定的环境与门槛，两个视口各保存横向溢出为 `0` 的快照。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-04-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 9（发布部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) J2（`REVIEW` 最新资格重校验）、H3（`REVIEW` 计划层修改，S3 → S5）、J17。
- [S2 验收对账](../../planloom-s2-goals-tasks-rules/verification.md) 中「含 TASK 的正式日计划」「无作息的 TASK 草稿」的 `REVIEW` 遗留项。日计划右栏的结构差异由 05 修复。目标详情的差异由 06 修复。S2 工单 19 中其余与日计划无关的视觉失败（规则、任务列表、作息）只是细微的字重、字号和文案差异，不在本票范围，也不构成本票的前置。
- [S3 spec](../spec.md) 实现决策「复习可排程」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `dayplan`、`execution`。
