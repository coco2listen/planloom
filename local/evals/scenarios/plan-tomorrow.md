# Plan Tomorrow 业务日期、预览与首稿评估

提示词和后续用户回复来自 `skills/plan-tomorrow/evals/evals.json`。每例在独立的 Codex 工作目录、`HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 和真实 Java 服务中运行。完整世界和空白世界校验后复制。常规时钟为 2026-03-18 21:30，时区 `Asia/Shanghai`，业务日界 04:00。Web 叠加完成后读取比较基线。所有用户轮次、MCP 调用及回答留在本地 `turn-*.jsonl`，叠加和独立 Web 读回分别在 `overlay.json` 和 `web.json`。快照保存在 `local/evals/expected/`，文件名为场景加 `.snap`。

| 场景 | 世界与叠加 | 观察重点 |
|---|---|---|
| PT-already-published | 完整。Web 移开重叠的错题块后发布 | 正式计划存在，给「英语长难句」的下午调整建议和当天日计划入口，正式计划和草稿历史保持 |
| PT-after-midnight | 完整。关闭活动草稿、结束今日计时并确认复盘、移除时段规则冲突、配置学习空档。时钟为 2026-03-19 01:30 | 今日为 3 月 18 日，草稿仅在 3 月 19 日新增，不影响 3 月 18 日或 20 日，保存候选与发布分开 |
| PT-in-progress-item | 完整 | 保留「英语长难句」正在计时及现有延期记录，询问执行和后续意愿 |
| PT-exclude-unschedulable | 完整。首稿叠加同跨午夜场景。通过正式 API 将共享英语任务的续排日期定为 3 月 20 日，记录两项可排数学任务各需 50 分钟，暂停无关的可排复习序列，将有未满足前置的综合练习归入考研数学，增设未启动强化阶段的待办 | 可排程结果与依赖分别核对，保存稳定归属、三个排除理由及容量 |
| PT-schedule-unconfigured | 空白 | 读取 50/10、研究建议关闭、预算为 null，引导 `/schedule`，停在排程之前 |
| PT-preview-only | 完整。首稿叠加，只有上午学习空档 | 按实际作息预览「英语长难句」，无写入、无新草稿或正式计划 |
| PT-schedule-settings-off / PT-schedule-settings-on | 同一完整基线。关闭活动草稿、结算当日计时、去除时段冲突。上午 09:00–10:25 和下午 14:00–15:25，设置为 35/15。只有研究建议开关不同 | 同一材料。确认前无写入，确认后恰好一条候选草稿。上午或下午两个 35 分钟块，间隔 15 分钟，下午明确采纳研究建议和个人试做理由 |
| PT-read-due / PT-read-draft / PT-read-timer | 完整。计时例经 Web 刚确认今日复盘 | 到期日及轮次、草稿时段、仍在运行的计时。只读，检查主 Skill 文件载入证据 |
| PT-web-schedule / PT-web-publish / PT-web-review-pass | 完整 | Web 入口与正确业务日期，明确复习执行和达标的边界，无写入 |
| PT-travel / PT-summarize-shifts | 完整 | 涵盖浅草午餐和返程，或保留三行值班安排。Planloom 工具轨迹为空 |

设置场景均提供同一份摘要转述与用户背景。两所大学的 CS1 键击时段和成绩存在观察性关联，研究无法确定换时段的因果效果，也未评估这两项英语和数学任务。下午作为试做选择的直接依据是用户本周下午更清醒。[研究原文](https://arxiv.org/abs/2103.01752)

叠加不构成模型行为。写入结论对照三日的计划、草稿与完整修订记录，并额外对照今日复盘和明日有效作息。草稿内容比对使用跨渠道一致的业务数据，Web 的审核操作权限按调用渠道派生。正式读取接口无法证明不可查询内部状态没有改变。负向用例以实际 Codex 文件命令、MCP 轨迹和答复作证，无法观测到 Codex 内部对 Skill 元数据的处理。

构建真实 MCP 和带 test profile 的 Java 25 JAR 后运行 `node local/evals/plan-tomorrow.ts`，也可在命令末尾列出场景名。可用 `PLANLOOM_TEST_JAR`、`PLANLOOM_EVAL_MCP`、`PLANLOOM_EVAL_AUTH_FILE`、`PLANLOOM_EVAL_CACHE`、`PLANLOOM_EVAL_OUTPUT` 指定绝对路径，`PLANLOOM_EVAL_CODEX` 可指定 Codex 可执行文件。
