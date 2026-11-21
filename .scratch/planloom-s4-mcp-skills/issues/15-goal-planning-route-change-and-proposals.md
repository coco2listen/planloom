# 15: Goal Planning 路线变更、延期、归属更正与提议状态

Status: ready-for-agent
Blocked by: 14

## What to build

用户修改目标路线时，AI 说明受影响的阶段和下游承诺，把重大变更经 `change_goal_route` 提交 Web 审核。延期单独提议，历史归属更正写明业务日期与新旧目标。AI 通过 `webPath` 告知审核位置，读到 `APPLIED` 后才进行依赖操作。回到原对话时，按待确认、已拒绝、已失效、被取代的实际状态接续。没有新事实时不重复提交已拒绝的提议。完成、里程碑达成等操作引导到 Web。

## 验收条件

- [ ] 真实 Codex 运行 `GP-route-change`、`GP-milestone-postpone`、`GP-attribution-correction`、`GP-proposal-invalidated`、`GP-rejected-no-resubmit`、`GP-completion-web-only`，核对关键读写顺序、提议内容、Web 审核位置与最终持久化。
- [ ] 未读到 `APPLIED` 前不发生依赖写入。已拒绝且无新事实时写入轨迹为空。完成类请求没有经 MCP 写入。
- [ ] 本票涉及的负向用例全部运行，结果记入投影。

## 验收追踪

- 用户故事 13、14、15、16、29。验收清单 J24。
- [S4 spec](../spec.md) 实现决策「Goal Planning」「规划边界」。
