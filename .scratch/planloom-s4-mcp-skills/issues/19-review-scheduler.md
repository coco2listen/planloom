# 19: Review Scheduler 到期轮次、分块与每序列一轮

Status: ready-for-agent
Blocked by: 17, 09

## What to build

用户安排明天时，Plan Tomorrow 显式加载 Review Scheduler。它用 `list_due_review_rounds` 按目标日期读取到期轮次，每个序列最多排一个已到期且可排程的当前轮次，并关联原任务。时段零散时可以在同一业务日分块，所有块绑定同一 `reviewSequenceId` 和轮次，共同覆盖锁定范围与完成标准，写明主动回忆、纠错与完整重试。容量不够时减少轮次或请用户调整顺序。达标确认引导到 Web。

## 验收条件

- [ ] 真实 Codex 从 Plan Tomorrow 进入，运行 `RS-due-and-schedulable`、`RS-execution-not-pass`、`RS-chunk-full-scope`、`RS-one-round-per-sequence`，轨迹显示 Review Scheduler 已加载。
- [ ] 暂停目标的轮次和未到期序列没有被安排。执行完成但未达标的轮次被引导到 Web 确认。分块读回绑定同一序列与轮次，并覆盖完整范围。
- [ ] Plan Tomorrow 27 个用例全部有结果（Verified、Failed 或 Unverified），在 Comments 中对账。

## 验收追踪

- 用户故事 27、28、29。验收清单 J24。
- [S4 spec](../spec.md) 实现决策「Review Scheduler」 · [Review Scheduler](../../../skills/plan-tomorrow/references/review-scheduler/SKILL.md)。
