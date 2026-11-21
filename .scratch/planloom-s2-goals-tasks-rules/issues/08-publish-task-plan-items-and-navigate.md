# 08: 发布含任务的草稿，在正式计划与任务详情之间往返

Status: ready-for-agent
Blocked by: 07

## What to build

本票修改 S1 已有的发布与正式计划编辑。发布含 `TASK` 计划项的草稿时，后端按最新任务状态重新校验，有冲突的草稿不能发布。用户可以在正式计划中新增或调整 `TASK` 计划项。在日计划中打开关联任务进入任务详情，返回时回到原业务日期、选中项与滚动位置。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：草稿保存后把任务改为已暂停或已取消，`publishDraft` 返回相应的排程冲突且未生成计划版本；恢复任务后发布成功，读回含 `TASK` 项的正式计划版本。前置任务在草稿保存后完成，发布按最新状态解除依赖冲突。
- [x] 真实 HTTP + 打包 JAR：`createPlanItem` 与 `updatePlanItem` 在正式计划中新增和调整 `TASK` 项，按与草稿相同的规则判定可排程性，读回计划版本差异与修订来源。
- [ ] Playwright + 打包 JAR：从日计划打开 `TASK` 项进入任务详情，再返回日计划，恢复原业务日期、选中项与滚动位置。含 `TASK` 的正式日计划画板按同状态同数据比对，并保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 17（发布与正式计划）、18。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（`TASK` 排程与发布重校验）。
- [S2 spec](../spec.md) 实现决定 5、8、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `dayplan` · [S1 发布票](../../planloom-s1-core-loop/issues/08-publish-or-reject-draft.md) · [S1 计划版本票](../../planloom-s1-core-loop/issues/10-edit-and-compare-plan-versions.md)。
- 09 在正式 `TASK` 项上接通执行事实。

## Comments

- [实施及画板覆盖](../../planloom-clarify/assets/api-coverage/s2-08-formal-task-items.md)。打包 JAR 中的发布重校验、正式计划新增与移动、冻结版本和修订来源均通过。
- Playwright 按实际导航恢复原业务日、选中项和滚动位置。两视口横向溢出快照均为 0。正式未来日画板严格比较在 1440×900 为 60,352 像素，在 1366×768 为 58,124 像素，均超出 7,000。当前画板含 09 和 S3 尚未交付的执行及复习数据，完整同数据比较留待相应能力接通后复验。
- 前置任务的完成事实来自带外键约束的隔离 SQLite。11 或 19 应经 Web 完成预览及确认入口与发布重校验联验。09 从 `DayPlanItemLookupService` 扩展当前任务身份和历史标题解析。
- 票 11 接入正式任务完成后，发布重校验用例已改由 Web 正式完成 HTTP 操作准备前置事实。集成复跑浏览器返回真实日期、选中行与原滚动位置通过，混合 REVIEW 的同数据整页比较待 S3，当前替代严格比较仍失败。
