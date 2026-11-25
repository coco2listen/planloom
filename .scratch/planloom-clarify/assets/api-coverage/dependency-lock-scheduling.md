# 日计划普通任务依赖锁契约覆盖（L03）

依据[依赖锁定规格](../../../dependency-locks/spec.md)、[日计划生命周期](../../issues/03-daily-plan-lifecycle.md)、[任务规则](../../issues/05-goal-task-model.md)、[数据库设计](../../issues/14-database-design.md)、[API 草案](../../issues/15-api-draft.md)、[日计划实际交互](../../../../web/src/features/dayplan)和 ADR 0012、0014。规格已明确替换 Web 可保存强制前置冲突的旧条款。固定占用、容量、休息、归属、状态和复习的现行保存策略继续适用。

| 操作 | 契约 |
| --- | --- |
| `createDraftItem`、`updateDraftItem` | 新增、改排和改关联任务在写入事务中应用直接前置的实际完成判定。拒绝用 HTTP 422 `SCHEDULING_CONFLICTS` 和现有 `DEPENDENCY_UNMET` 细节。不触及整份草稿的其他现存冲突。 |
| `createPlanItem`、`updatePlanItem` | 同一判定及错误，保留正式计划层的版本、执行及幂等顺序。旧计划项保留，可读回冲突或走原有移除入口。 |
| `replaceDraft` / `replace_draft` | 沿用整份替换事务与既有错误分类。强制前置未完成时整次拒绝，同日较早计划项不满足依赖。 |
| `publishDraft` | 沿用实际写入时重检整份草稿及 HTTP 409 `SCHEDULING_CONFLICTS_UNRESOLVED`。冲突可定位具体前置，原草稿、正式计划和版本无写入。 |
| `getDayPlan`、`getDraft`、历史版本 | 保留项目及现有冲突投影。当前计划按最新事实显示依赖冲突，历史版本仍可读回原项目和时段。 |

任务普通排程候选查询的统一判定由 L01 提供，执行开始的权限说明及校验由 L04 接续。
