# 56: 冻结契约变更：明日规划读取作息设置

Type: grilling
Status: resolved
Blocked by: 55

## Question

决定如何在已冻结的契约中向 Plan Tomorrow 提供默认专注时长、默认休息时长和「允许 AI 参考研究建议」开关，并确认读取与空状态口径、兼容性及重新冻结安排。

[作息、规则与复习](06-schedule-rules-review.md) Q13、Q15 已规定这三个值影响明日规划。`contract-v1.1.0` 的 `get_effective_schedule` 返回各业务日期的有效作息、标签与预算，三个设置只有 Web 专属的 `getSchedulePage` 返回。[Skill 草稿与评估用例](21-skill-drafts.md) 第一轮 Q4 确认单独评审这处缺口。

建议在 `get_effective_schedule` 的响应根层补充三个全局设置，保持现有按业务日期返回的 `days`、工具名、权限和 Web 写入入口。评审须明确默认值及作息未配置时的返回、读取设置与时段的一致性、响应兼容性、契约版本与 tag。验收记录须能区分开关关闭与开启、使用非默认专注和休息时长，并核对既有日期与预算口径。若增加端到端 Skill 场景，先补入 [MCP 与 Skill 评估种子数据](53-mcp-eval-seed-data.md) 的场景目录。

## Comments

- 2026-11-19 核对：[`openapi.yaml`](../../../docs/contracts/openapi.yaml) 的 `getEffectiveSchedule` 目前仅返回 `EffectiveScheduleVO.days`。Web 的 `ScheduleSettingsVO` 已有 `focusMinutes`、`restMinutes`、`researchAdviceEnabled` 以及编辑使用的 `version`。[数据库结构](../../../docs/design/database/schema.md#schedule_setting) 将三项存为全局单行，初始化为 50 分钟、10 分钟、关闭。OpenPencil CLI 从 [`planloom.fig`](../../../docs/design/frontend/planloom.fig) 读到 `schedule / 1440×900`、`schedule / 变体 / 未配置` 均显示三项，Components 的 `Switch` 有开启与关闭状态。`day-draft / 变体 / 作息未配置` 明示作息未配置时无法发布。画板的「预算为零」表示没有可分配时间，冻结响应以 `budget.allocatableMinutes: null` 区分未配置和已配置的零预算。
- 第一轮待确认：在 `EffectiveScheduleVO` 根层增加三个必填非空字段。一次只读查询从同一快照读取当前设置及所请求业务日期的有效作息，查询历史日期也返回当前设置。按日作息和预算沿用现有口径。采用增量响应并按 `1.2.0` 重新冻结。验证旧消费者能读新版响应，新消费者与新版服务使用同一份生成契约。实现验收补定向 MCP 快照，并建议给 Plan Tomorrow 增加成对的开关关闭和开启场景，使用相同的非默认专注与休息时长。
- 2026-11-19 用户确认以上读取方案、冻结安排及两条端到端场景。

## Answer

> 部分已被取代（2026-11-21）：按星期分别配置的周模板、生效日期与待生效版本、保存生效预览、复制到其他星期、作息完整覆盖（不留缺口）与示例预填，已由 [ADR 0016](../../../docs/adr/0016-schedule-base-template.md) 与 [加减法讨论](../../planloom-trim/issues/01-trim-grilling.md) 需求 3+4 取代。

2026-11-19，[`openapi.yaml`](../../../docs/contracts/openapi.yaml) 冻结为 `1.2.0`。本地 annotated tag `contract-v1.2.0` 指向契约提交 `5dd1e16`。

- `get_effective_schedule` 每次成功返回的 `data` 根层含必填非空的 `focusMinutes`（整数分钟，最小 `1`）、`restMinutes`（整数分钟，最小 `0`）和 `researchAdviceEnabled`（布尔值）。每次查询用同一数据库读快照取得当前设置与按请求业务日期解析的 `days`。查询历史日期或作息未配置的日期也返回当前设置。初始化值为 `50`、`10`、`false`，通过 Web 修改后立即生效。
- 作息未配置仍以 `configured: false`、`source: NOT_CONFIGURED`、`budget.allocatableMinutes: null` 表达。已配置且无可分配时间返回预算 `0`。Plan Tomorrow 遇到作息未配置时提示先到 `/schedule` 配置，并停止具体排程和草稿保存。日界、作息时段、预算、工具参数和 Web 写入权限沿用既有规则。画板对账见 [schedule、rule、repetition 契约覆盖对照](../assets/api-coverage/schedule-rule-repetition.md#明日规划的作息设置读取契约-120)。
- 契约检查通过。`npm run verify` 的 Redocly lint、反向夹具、契约检查与注入快照均通过，共 167 个 operation、51 个 MCP 工具。锁定版 `oasdiff` 1.38.0 对比 `1.1.0`，无破坏性变更。
- 生成与兼容性验证通过。OpenAPI Generator 7.27.0 生成的 500 个 Java 文件通过编译，Orval 8.48.0 生成的 1,235 个 TypeScript 文件通过 `tsc`。Jackson 3 和 Atlassian 校验器探针分别验证显式 `false`、合法休息 `0`、预算 `null` 与 `0`，以及缺少必填字段时拒绝响应。旧版 Orval/Zod 可解析新版响应并保留 `days`。新版 Orval/Zod 对旧响应报告缺失的三个字段，适配层须让 Skill 能识别该错误。Skill 据此提示更新服务和 MCP 至支持 `1.2.0` 的版本，并暂停具体排程与草稿保存。
- [Plan Tomorrow 草稿](../../../skills/plan-tomorrow/SKILL.md) 改读实际设置。[评估用例](../../../skills/plan-tomorrow/evals/evals.json) 新增 `PT-schedule-settings-off` 与 `PT-schedule-settings-on`。这两条使用相同的 35 分钟专注、15 分钟休息和研究材料，核对用户采纳后才将建议写入草稿理由。定向读取快照及两条端到端场景已登记到 [MCP 与 Skill 评估种子数据](53-mcp-eval-seed-data.md) Q13。实际业务服务、MCP 响应以及真实 Codex 场景交实现阶段验证。
