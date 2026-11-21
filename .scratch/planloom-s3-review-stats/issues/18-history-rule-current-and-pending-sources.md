# 18: 变更历史中的规则生效版本与待确认来源

Status: ready-for-agent
Blocked by: 17

## What to build

用户查看规则历史时，即使有较新的提议，也能找到当前生效的内容版本。只有实际生效的规则正文或适用范围变更才标为 `CURRENT`，提议不改变生效版本；恢复规则并重新指定范围后，`CURRENT` 随之移动。历史条目显示待确认变更的来源，用户可以分清哪些操作实际改变了对象，哪些只是提议，以及提议的确认、失效结果。目标归属更正和规则恢复按真实来源呈现。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：规则历史中最新条目为提议时，`CURRENT` 仍指向生效版本。确认提议后 `CURRENT` 移动。恢复规则并重新指定范围后 `CURRENT` 变化。覆盖 S2 准备的 `GOAL_SCOPE_EMPTIED` 恢复路径的历史标签。
- [ ] 真实 HTTP + 打包 JAR：目标和规则的待确认变更在 `PENDING`、`APPLIED`、`INVALIDATED` 下的历史来源，以及确认操作与提议合并为同一条目时的去重。
- [ ] Playwright + 打包 JAR：规则页的历史中可以找到当前生效版本并看到来源。按 OpenPencil 画板比对。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-18-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 22（待确认来源）、23。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G1 第 5 项（规则历史，S2、S3 → S5）、G2（恢复规则后 `CURRENT` 变化、最新提议不改变 `CURRENT`）。
- [S3 spec](../spec.md) 实现决策「变更历史」「跨片交付」 · [S2 验收对账](../../planloom-s2-goals-tasks-rules/verification.md) G1、G2。
