# 08: 发布含任务的草稿，在正式计划与任务详情之间往返

Status: ready-for-agent
Blocked by: 07

## What to build

本票修改 S1 已有的发布与正式计划编辑。发布含 `TASK` 计划项的草稿时，后端按最新任务状态重新校验，有冲突的草稿不能发布。用户可以在正式计划中新增或调整 `TASK` 计划项。在日计划中打开关联任务进入任务详情，返回时回到原业务日期、选中项与滚动位置。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：草稿保存后把任务改为已暂停或已取消，`publishDraft` 返回相应的排程冲突且未生成计划版本；恢复任务后发布成功，读回含 `TASK` 项的正式计划版本。前置任务在草稿保存后完成，发布按最新状态解除依赖冲突。
- [ ] 真实 HTTP + 打包 JAR：`createPlanItem` 与 `updatePlanItem` 在正式计划中新增和调整 `TASK` 项，按与草稿相同的规则判定可排程性，读回计划版本差异与修订来源。
- [ ] Playwright + 打包 JAR：从日计划打开 `TASK` 项进入任务详情，再返回日计划，恢复原业务日期、选中项与滚动位置。含 `TASK` 的正式日计划画板按同状态同数据比对，并保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 17（发布与正式计划）、18。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（`TASK` 排程与发布重校验）。
- [S2 spec](../spec.md) 实现决定 5、8、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `dayplan` · [S1 发布票](../../planloom-s1-core-loop/issues/08-publish-or-reject-draft.md) · [S1 计划版本票](../../planloom-s1-core-loop/issues/10-edit-and-compare-plan-versions.md)。
- 09 在正式 `TASK` 项上接通执行事实。
