# 06: 目标、阶段与里程碑工具

Status: ready-for-agent
Blocked by: 03, 04

## What to build

Codex 可以通过 MCP 读取目标列表与详情，新建目标，修改、暂停、恢复、取消目标，提议重大路线变更，并维护阶段与里程碑。一次 `create_goal` 可以用 `clientRef` 建立同次新建对象（阶段、里程碑、近期任务）之间的引用。需要审核的变更返回 202 与 Web 审核位置。

工具：`list_goals`、`get_goal_detail`、`create_goal`、`update_goal`、`pause_goal`、`resume_goal`、`cancel_goal`、`change_goal_route`、`create_phase`、`update_phase`、`switch_phase`、`create_milestone`、`update_milestone`、`pause_milestone`、`resume_milestone`、`cancel_milestone`。

## 验收条件

- [ ] 每个工具至少一次合法的真实 Codex 成功调用，读回保留业务数据，写入区分 `APPLIED` 与 `PENDING_CHANGE`，需要时使用状态叠加满足前置条件。
- [ ] `create_goal` 用 `clientRef` 一次建立整组结构，读回引用关系一致。
- [ ] 提议类工具 schema 只暴露适用的 `aiNote`、`supersedesPendingChangeId`，不含 `previewBasis`。`tools/list` 快照更新并审阅。

## 验收追踪

- 用户故事 12、13。验收清单 A6、J24。
- [S4 spec](../spec.md) 实现决策「MCP 接入」「Goal Planning」、测试表「工具发现与定向调用」。
