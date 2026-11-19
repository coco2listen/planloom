# 21: Skill 草稿与评估用例

Type: grilling
Status: open
Blocked by: 02, 03, 06, 13, 15, 53

## Question

用 skill-creator 访谈并写出 Goal Planning、Plan Tomorrow、Review Scheduler 的 SKILL.md 草稿（路径按技术选型确认 ticket 的决定），定稿 evals/evals.json 的用例与断言，以及触发描述的正反用例。实现阶段使用真实 Codex 客户端进行自动评估与迭代（不使用 Claude Code 或 Anthropic API 作为评估执行器），不再等用户评审。

## Comments

- 来自 [契约生成探针](47-contract-codegen-probe.md)（2026-11-18）：本机 Codex 0.169.0 在 `approval_policy=never` 下拒绝全部 MCP 工具调用（`MCP tool call requires approval`），ticket 23 的原服务重跑也一样，原因未确认；评估命令须对 Planloom MCP 设 `-c mcp_servers.<name>.default_tools_approval_mode="approve"`，且 `codex exec` 须关闭 stdin（`< /dev/null`）。工具参数描述须写明 ID 为字符串（Codex 曾把 `goalId` 传成数字）。
- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q15、Q16：提议后告知用户 Web 确认位置并暂停依赖该结果的操作，回到对话后先读状态；`pending` 不等于同意；无新事实不重复提交被拒提议；同字段冲突在对话中由用户二选一（Q3）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q1、Q3、Q7、Q8：「明天」指下一个业务日期；遇到 `PLAN_ALREADY_PUBLISHED` 只在对话中给调整建议；更新已有草稿须读取修订历史、标出会覆盖用户修改的内容并由用户裁决，`VERSION_CONFLICT` 后重新读取比较；MCP 因排程冲突拒绝写入时按冲突信息修正。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q8、Q10、Q11、Q14、Q22、Q24：Plan Tomorrow 遇到「进行中」视为尚未确认结果并询问，不得改为「未完成」；复盘未确认时只提醒、不阻止；「复盘已确认」不代表此后没有修正；取最近一次有效的处置意愿与估计进度；用户在对话中陈述的执行事实只能提醒到 Web 记录。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q4、Q5、Q10、Q11、Q15：Goal Planning 不得写入目标完成、里程碑达成、任务完成与成果证明，只能建议用户到 Web 确认或记录；目标恢复、重大路线变更、历史归属更正须创建待确认变更；修改成果条件须先经重大路线变更确认，再依新条件验收；Plan Tomorrow 只排可排程任务，暂停目标下的任务不进入草稿。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q16–Q18：用户要求更正历史投入时，Goal Planning 创建历史归属更正的待确认变更（同一任务最多一条）；提议取消阶段时须说明对后继阶段的影响；遇到「依赖已取消」时按用户决定移除或替换依赖，不得视为已满足。
- 来自 [作息、规则与复习](06-schedule-rules-review.md) Q2、Q6、Q13、Q14、Q19–Q23、Q31：含糊需求先澄清是作息还是规则，不擅自转换，作息变化提醒用户到 Web 设作息例外；读取全部匹配规则，日期规则与目标规则不按「更具体」自动排序，冲突交用户裁决；研究建议须附依据、限制与不确定性，被拒不得强行采用；作息未配置时不排具体任务并提示配置；Review Scheduler 只排已到期、复习可排程的轮次，每序列只一个待完成轮次，分块不降低完整范围要求，不得把执行完成当作达标，只能提醒用户到 Web 确认。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md) Q9：MCP 返回 `SERVICE_UNAVAILABLE` 时，Skill 提示用户执行 `planloom start`，不重试写入、不在对话中假称已保存，也不自行启动服务。
- 来自 [技术选型确认](13-tech-selection.md) 第一轮 Q8、Q9：草稿路径定为 `skills/<name>/SKILL.md`，经快捷安装器链接到 `~/.agents/skills/<name>` 与 `~/.claude/skills/<name>`，须能在仓库以外的对话目录中使用；frontmatter 只依赖 `name` 与 `description`，正文不用 `${CLAUDE_SKILL_DIR}`，工具只写 server 名与裸工具名；首次使用先调只读工具检查 Planloom 服务状态，不可用时明确提示、不自动启动。evals 须覆盖服务不可用与 MCP 未安装两种前置失败。
- 来自 [技术选型确认](13-tech-selection.md) 第四轮 Q29：Skill 的触发与执行验收只用真实 Codex 客户端加实际运行的 Planloom 服务，不用 Claude Code 测试或验收，也不为 Claude Code 编写专门用例；Claude Code 兼容性标记 Unverified。`evals/evals.json` 的用例与断言按 Codex 执行来写；`skill-creator` 自带脚本依赖 `claude -p`，如何在 Codex 上执行评估由技术选型确认 Q30 决定。
- 来自 [技术选型确认](13-tech-selection.md) 第五轮 Q30：`skill-creator` 只用于编写 `SKILL.md`、设计用例与维护 `evals/evals.json` 格式，不运行其 `claude -p` 脚本；评估用 `codex exec --json` 的 JSONL 轨迹做确定性断言，覆盖正向触发（不得用 `$skill-name` 伪造自然触发）、负向触发、规定流程、MCP 使用与结果正确性；成功依据轨迹与服务端结果判定，不凭最终文字；每个用例使用独立的临时规划空间与数据库。本 ticket 定稿的用例与断言须能在该方式下执行，同一份 evals 数据用于实现阶段的回归。
- 来自 [技术选型确认](13-tech-selection.md) 第五轮 Q31：评估用例的执行环境遵守其隔离机制：每个用例使用测试专用 `PLANLOOM_HOME`（独立规划空间、数据库、端口与令牌），MCP 经临时注册连接测试服务，Skill 从测试工作目录的 `.agents/skills/` 加载；评估前核验实际加载的 Skill 与 MCP，用户级同名 Skill 干扰时不判通过。用例设计须包含这些前置核验，结果依据轨迹与测试数据库中的服务端数据判定。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第一轮（2026-11-18 用户决定）：阶段工具改名为 `update_phase`、`switch_phase`，新增 `create_phase`（新增未开始阶段且不改变既有阶段关系）；插入既有阶段之间、改先后关系等重大路线变更只能用 `change_goal_route`（类型化编辑列表）。普通修改工具触及重大路线变更时返回 422 `ROUTE_CHANGE_REQUIRED`（`Problem.routeChangeFields` 列出越界字段），Skill 须改用 `change_goal_route` 提议，不得拆分字段绕过。`create_goal` 用请求级 `clientRef` 一次创建嵌套结构。MCP 提议可带 `aiNote`、`supersedesPendingChangeId`，不得带 `previewBasis`。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 第二轮（2026-11-18 用户决定）：`update_milestone` 推后或清空预计时间时只能单独提交（否则 422 `POSTPONE_NOT_COMBINABLE`），返回 202 提议；带归属的根任务要改为子任务时，`update_task` 须带 `clearOwnAttributions: true`，并在对话中向用户说明会清空它自己的归属；`switch_phase`、`change_goal_route` 只会生成提议（202），暂停、恢复、取消目标与里程碑以及历史归属更正经 MCP 也都返回 202。提议被确认后可能是 `INVALIDATED`，Skill 须读取 `get_pending_change` 的状态，不得把 `pending` 或确认请求本身当作已生效。
- 来自 [契约草案：goal、task、pendingchange 与 decision](49-contract-goal-task.md) 结案后修正（2026-11-18 用户决定）：目标或里程碑被取消时，其名下 `PENDING` 的待确认变更在取消事务内转为 `INVALIDATED`（原因为目标或里程碑已取消）；Skill 读取到这类失效时不重复提交同一提议。
- 来自 [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 第一轮（2026-11-18 用户决定）：新建不带日期区间的长期规则（含全局长期规则）属于重大操作，`create_rule` 返回 202 并生成 `RULE_CREATE` 待确认变更，确认前规则不存在、不参与匹配；带明确日期区间的临时规则直接创建（201）。Skill 不得在提议待确认期间把该规则当作已生效。
- 来自 [契约草案：schedule、rule 与 repetition](50-contract-schedule-rule.md) 第二轮（2026-11-18 用户决定）：工具 `list_due_repetitions` 改名为 `list_due_review_rounds`，不保留别名；`list_rules` 规划用法带 `date`（可加 `goalIds`），只返回该日实际生效的规则，后端不排优先级，冲突由 Skill 识别并交用户裁决；`get_effective_schedule` 一次最多 31 个业务日期，未配置时可分配预算为 null（与 0 区分）。
- 来自 [契约草案：stats 与 audit](51-contract-stats-audit.md)（2026-11-19 结案）：新增只读工具 `get_stats`（参数 `period`、`anchor`、`dimension`、`filter`，默认本月、按目标、全部）与 `list_entity_history`（`entityType` 白名单，单例设置用 `current`）。Skill 引用统计时须区分计划预计时长、计划内与计划外实际投入、总实际投入；`null` 表示未记录或无正式计划，不得当作 0；目标维度的 `shareBasisPoints` 合计可超过 100%，不得自行归一化；运行中计时不计入任何数值。变更历史的 `channel`、`clientLabel`、`viaPendingChange` 可用于说明「谁在何时改了什么」，不得据此推断授权。`RESOURCE_DELETED`（410）现在也用于读取已整行永久删除对象的变更历史。
- 来自 [契约草案：stats 与 audit](51-contract-stats-audit.md) 第三轮（2026-11-19 用户决定）：`get_stats` 参数均可省略（本月、当前业务日期、按目标、全部），非法参数返回 400 而不回退默认值；不完整周期照常给出预计差值，但实际与预计只取到当前业务日期，且当前业务日期计入整日计划，Skill 不得把差值说成截至此刻的执行进度，也不得把不完整周期纳入完整周期均值或与完整周期比较。评估用例须覆盖：省略参数、非法参数、不完整周期的差值解读、`null` 与 0 的区别。
- 来自 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第一轮 Q2（2026-11-19 用户确认）：`get_health` 返回 `service`、`pid`、`status`（`UP` | `DEGRADED`）、`initialized`。Skill 预检时 `initialized: false` 提示用户先在 Web 完成 `/setup`，`DEGRADED` 提示服务异常（数据库不可用），两者都不继续调用业务工具；服务停止时仍按 `SERVICE_UNAVAILABLE` 提示 `planloom start`。
- 来自 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第二轮（2026-11-19 结案）：`get_business_day_settings` 返回 `current`、`scheduled`（可空，最多一项待生效变更）、`history`、`currentBusinessDay`、`nextBusinessDay`（含实际起止与时长），不含任何本地路径；Plan Tomorrow 用 `nextBusinessDay.businessDate` 确定草稿日期。评估种子数据由 [MCP 与 Skill 评估种子数据](53-mcp-eval-seed-data.md) 设计。
- 来自 [MCP 与 Skill 评估种子数据](53-mcp-eval-seed-data.md)（2026-11-19 用户确认）：本 ticket 负责 `SKILL.md`、自然语言提示词、正反触发用例与多轮脚本回复；种子世界、场景目录（`PRE-*`、`PT-*`、`GP-*`、`RS-*`、`MCP-*`）、MCP 问题集与期望服务端状态属于 ticket 53。`evals.json` 按场景编号引用 `local/evals/scenarios/`，新增场景须写入场景目录；负向触发用例只属于本 ticket。断言遵守 Expect Test：确定性投影与期望快照比对，保留全部写入尝试（含被拒绝的），问答须核对 JSONL 实际答案；提示词与多轮回复只用对象名称，不用 ID；锚定时刻为 2026-03-18 21:30（`Asia/Shanghai`，日界 04:00）。
