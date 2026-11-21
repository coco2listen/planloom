# 14: 永久删除（三）：目标与任务

Status: ready-for-agent
Blocked by: 12

## What to build

用户确认预览后可以永久删除目标或任务。`previewGoalDeletion`、`deleteGoal`、`previewTaskDeletion`、`deleteTask` 都在执行时同事务重新校验。删除目标时保留其下任务并解除归属，失去全部目标的规则自动停用，这些变化只产生一条操作记录。规则历史中的 `DELETE_GOAL` 使用真实渠道，`deletion` 为 null，`contentVersion` 为 `CURRENT`。阶段和里程碑的永久删除不在本票范围（属于 S2）。

## 验收条件

- [ ] 目标删除解除归属，规则自动停用，只有一条操作记录。`DELETE_GOAL` 的渠道、`deletion` 和 `contentVersion` 有快照。
- [ ] 预览与重校验、删除矩阵、自由文本匹配，以及历史引用与字段修订的清除。
- [ ] 版本冲突、幂等重放和 410，沿用 12 票的真实 HTTP 入口。
- [ ] 跨模块事务回滚的 MockMvc 用例。
- [ ] 打包服务加载所有业务模块后成功启动，作为 Bean 初始化的证据。
- [ ] Web 预览和确认的页面快照。

## 验收追踪

- 用户故事 21。
- [S5 spec](../spec.md)「永久删除与残留」 · [S2 spec](../../planloom-s2-goals-tasks-rules/spec.md)。
