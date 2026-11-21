# 11: 工具发现三层核对与 MCP 上下文开销

Status: resolved
Blocked by: 05, 06, 07, 08, 09

## What to build

验收人可以确认 Codex 实际能发现全部 51 个 MCP 工具，且不会看到 Web 专属操作。分别记录契约工具清单、MCP 实际暴露的工具与 Codex 实际发现的工具，并实测草稿修订和任务详情的上下文开销。

## 验收条件

- [x] `MCP-discovery`：契约中 51 个 `x-mcp-tool` 与注册表一一对应，`tools/list` 快照完整且不含 Web 专属 operation。Codex 侧的发现证据单独记录。无法证明完整发现时登记缺口，不凭配置或已调用子集宣称全部可发现。
- [x] 汇总 05–09 的定向用例，核对 51 个工具各至少一次合法的成功调用。
- [x] `list_draft_revisions`（大量 Web 修订）和 `get_task_detail`（大量执行记录）分别实测 MCP 上下文开销，记录调用、Codex 版本与实际可观测量，服务响应证据引用 S1、S2/S3。修订完整保留。发现响应范围问题时按契约变更流程登记，等待用户确认。

## 验收追踪

- 验收清单 B3、E5、J24（暴露与发现）。
- [S4 spec](../spec.md) 测试表「工具发现与定向调用」「草稿修订与任务详情的 MCP 上下文开销」。

## Comments

### 自主决定与验收

- 三层独立核对。契约 1.2.0 的 51 个 `x-mcp-tool` 手工核对每批结果，完整 stdio 名称及输入 schema 保存为 [tools/list](../../../local/src/tools-list.snap)。使用真实 Codex 0.169.0 的 `app-server` 发送 `mcpServerStatus/list`，绑定隔离配置，实际客户端返回同样 51 项，未返回 Web 专属工具。证据 [Codex 发现快照](../../../local/evals/expected/MCP-discovery.snap) 和 `local/evals/.runs/MCP-discovery-OPLUcv/`。
- 51 个定向工具成功调用均有独立分组快照。01 共 1 个，05 共 9 个，06 共 16 个，07 共 10 个，08 共 11 个，09 共 4 个。04 再验证同一 `create_rule` 的 201/202 和重放。客户端发现以原生 MCP 状态响应为依据，模型是否主动选择工具由各场景的调用轨迹验证。
- 两例上下文评估使用真实 Codex 0.169.0，分别在有 14 个事实日的共享任务和追加 20 次 Web 编辑的草稿上调用指定工具一次。任务详情返回 7 个最近执行事实日、结果 JSON 26,759 字节、文本内容 12,569 字节、整轮 input 40,373 tokens。草稿保留 23 个修订、结果 JSON 51,781 字节、文本内容 24,111 字节、整轮 input 44,291 tokens。整轮用量包含会话初始化与提示，单工具可观测的是实际响应字节。证据 `local/evals/.runs/context-cost-get_task_detail-KOP1OX/` 和 `local/evals/.runs/context-cost-list_draft_revisions-Z0kRzl/`。
- 比对以 S1 草稿完整修订、S2/S3 任务详情近期日与统计计数为服务端口径。任务执行历史专用接口留在 Web 渠道。
