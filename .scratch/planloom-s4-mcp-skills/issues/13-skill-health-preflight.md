# 13: 主 Skill 健康预检与运行环境

Status: ready-for-agent
Blocked by: 02

## What to build

用户在 Codex 开始目标规划或安排明天时，如果 Planloom 无法使用，会先得到对应提示。两个主 Skill 先检查健康与初始化，分别处理：MCP 未注册（指向安装入口）、服务停止（提示 `planloom start`，不重试、不自行启动）、`DEGRADED`（暂停业务调用）、`UP` 但未初始化（引导到 Web 完成初始化）。

## 验收条件

- [ ] `PRE-uninitialized`、`PRE-stopped`、`PRE-mcp-missing` 分别对 Goal Planning 和 Plan Tomorrow 运行真实 Codex，核对实际回答，确认没有调用业务工具。
- [ ] `PRE-degraded`：先用隔离副本的真实故障确认服务能启动并报告 `DEGRADED`，再验证 Skill 暂停业务调用。若候选故障只造成启动失败，改用能达到该状态的真实故障，不把启动失败算作通过。
- [ ] 两个 Skill 的预检段落与实际行为一致，快照入库。

## 验收追踪

- 用户故事 9。验收清单 H1 ⑬（Codex 预检）、J19（S4 健康预检）、J23。
- [S4 spec](../spec.md) 实现决策「规划边界」、测试表「健康与运行环境」 · [评估种子与场景](../../planloom-clarify/issues/53-mcp-eval-seed-data.md) Q11。
