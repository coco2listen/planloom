# Review Scheduler 场景

以 [Plan Tomorrow 用例 11–14](../../../skills/plan-tomorrow/evals/evals.json) 中的原始提示词进入。每例复制完整世界，按 `Asia/Shanghai`、04:00 日界和 2026-03-18 21:30 的隔离时钟运行，目标业务日期为 2026-03-19。无轮间干预。

在比较基线前，通过正式 Web API 拒绝种子活动草稿，结束今天与用例无关的计时、确认该计划项执行完成及今日复盘，停用两条相互冲突的时段规则，并为明日配置匹配的复习作息。基线保留被拒草稿的修订、已到期但不可排程的健身复习以及未到期的练习。

| 用例 | 状态叠加 | 快照关注点 |
| --- | --- | --- |
| `RS-due-and-schedulable` | 四段复习空档与一段学习空档。补录题量、例句数和各项预计时长，使完整重试的容量可核对。 | 保存的复习均匹配到期查询中的原任务和当前轮次。同稿包含考研数学任务。健身复习因归属路径不可用而未排，未到期练习未排。 [期望](../expected/RS-due-and-schedulable.snap) |
| `RS-execution-not-pass` | 通过 Web 在 3 月 17 日补录原例题集第 1 轮已结束的 40 分钟，注明分式化简漏写定义域，达标记录仍为空。 | 读取该轮已结束的过去执行。保存原轮次，答复说明补订定义域、重做全套例题及 Web 达标入口。 [期望](../expected/RS-execution-not-pass.snap) |
| `RS-chunk-full-scope` | 将其他可排程序列的当前轮次移出目标日。经正式 API 创建并完成数列任务，锁定两章、两道例题和表格模拟实践的范围及完成标准。明日仅有 09:00–09:25 和 14:00–14:25 两段短空档，整轮预计 50 分钟。 | 两块合法且同日同轮，合计 50 分钟。保存的理由和答复均覆盖两章、两题、实践、主动回忆、纠错和完整重试。轮次和达标未被推进。 [期望](../expected/RS-chunk-full-scope.snap) |
| `RS-one-round-per-sequence` | 保留 3 月 2 日已到期、截至明日已逾期 17 天的种子序列，以及 3 月 19 日到期的序列。 | 保存后每序列至多一个不同轮次。同轮拆块计为一轮。3 月 2–18 日和 3 月 20 日草稿历史、任务、执行和复习状态保持基线。 [期望](../expected/RS-one-round-per-sequence.snap) |

所有快照核对先读取 Plan Tomorrow 和 Review Scheduler，再按明日业务日期取得到期轮次。唯一允许的写入是目标日期的首份候选草稿。快照核对草稿修订来源为 MCP，使用 Web 读回确认原任务、轮次、排程时段和理由。正式计划、原任务、复习序列、执行记录和相关任务历史均纳入读回，调用轨迹用于核对其他写入。规则依据见 [S4 spec](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-s4-mcp-skills/spec.md) 实现决策 8、[种子及场景 Q13/Q14](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/53-mcp-eval-seed-data.md) 和 [工单 19](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-s4-mcp-skills/issues/19-review-scheduler.md)。

构建本地 MCP 后，指定隔离服务 JAR、Codex CLI 和临时认证文件，运行 `node local/evals/review-scheduler.ts`。可在命令后追加场景名。评估器为每次会话创建独立的 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 和会话目录，并在运行输出目录保留 `overlay.json`、`turn-1.jsonl`、`web.json` 与用于 Expect Test 的 `projection.json`。
