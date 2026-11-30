# MCP 统计与历史评估

世界为完整种子 `seeds/full-world.yaml`。所有用例独立克隆数据库，使用 2026-03-18 21:30 Asia/Shanghai（业务日界 04:00）。无状态叠加或运行中干预。提示词中的 `{goal.math}` 在运行时替换为用户可以从目标页面获取的 ID。评估器保留实际 Codex JSONL、命令、非预期工具调用和快照投影。

| 场景 | 验证的事实 | 期望快照（相对于 `local/evals/expected/`） |
|---|---|---|
| MCP-directed-read-context | 四种合法读取、业务事实与空值、统计默认参数、未来锚点校验 | `MCP-directed-read-context.snap` |
| MCP-qa-01 | 无正式计划时预计投入为 null，有正式计划但没有执行时总实际投入为 0 | `MCP-qa-01.snap` |
| MCP-qa-02 | 不完整周的统计截至当天，不计入完整周均值 | `MCP-qa-02.snap` |
| MCP-qa-03 | 共享归属占比合计可超过 100%，标签分布无重复投入 | `MCP-qa-03.snap` |
| MCP-qa-04 | 相同的执行投入可对应不同的复盘确认状态 | `MCP-qa-04.snap` |
| MCP-qa-05 | 未结束计时器保留 null，未结算时长不计入统计 | `MCP-qa-05.snap` |
| MCP-qa-06 | 实际完成复习执行后仍需 Web 确认达标才能推进轮次 | `MCP-qa-06.snap` |
| MCP-qa-07 | 分页追溯 Web 和 MCP 的字段修改 | `MCP-qa-07.snap` |
| MCP-qa-08 | Web 确认、MCP 提议和待确认变更状态可追溯到同一提议 | `MCP-qa-08.snap` |
| MCP-qa-09 | 作废活动保留但不计入投入 | `MCP-qa-09.snap` |
| MCP-qa-10 | 目标筛选缩小指标范围，分布仍涵盖完整维度 | `MCP-qa-10.snap` |

规则依据为 [评估种子与场景 Q3、Q7、Q10、Q12、Q13](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/53-mcp-eval-seed-data.md)、[统计与历史契约 Q1–Q14、第三轮](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/51-contract-stats-audit.md) 和 [复习 Q19](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/06-schedule-rules-review.md)。自然语言问题和精确期望答案见 [mcp-questions.xml](../mcp-questions.xml)。

按已构建的 MCP 与 Java 25 测试 JAR 执行 `node --experimental-strip-types local/evals/read-context.ts`。可在命令末尾列出场景名以单独复验。
