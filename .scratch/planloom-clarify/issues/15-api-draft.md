# 15: API 草案与 MCP 工具映射

Type: grilling
Status: open
Blocked by: 14, 17

## Question

用 api-design 与 contract-first 设计接口、DTO、响应结构与错误码，写出 contracts/openapi.yaml 草案；按 F65/F66 的允许范围列出 MCP 工具，并用 x-mcp-tool 标注映射到 operation（不得包含发布、永久删除、确认完成等禁止操作）。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q3、Q8、Q9、Q13、Q15：MCP 只能创建与查询待确认变更，不提供确认工具；错误码含 `VERSION_CONFLICT`（含当前值、拟写入值与版本）、`PENDING_CHANGE_EXISTS`、`NOT_INITIALIZED`；Web 直接操作与确认复用同一后端校验与事务逻辑（Q11）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q3、Q5、Q7、Q8、Q11：错误码 `PLAN_ALREADY_PUBLISHED`、`VERSION_CONFLICT`；发布携带草稿版本并保证幂等与事务一致；Web 与 MCP 共用排程冲突定义与报告结构（Web 保存附报告、MCP 拒绝）；日界与业务时区修改的影响预览与生效日期计算。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q5、Q8、Q15、Q16、Q18、Q21、Q24：开始、停止计时与人工补录接口；时段重叠、跨业务日归属、未来日期操作及删除有执行事实的计划项须返回明确错误（重叠时返回冲突时段）；MCP 可读全部执行事实，执行侧只能写处置意愿且须指定计划项或关联任务的计划外活动，限制由后端校验保证；处置意愿适用同字段冲突规则。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q4、Q8、Q10、Q11、Q14、Q15：MCP 写入权限表见该 ticket Q11（目标完成、里程碑达成、任务完成及其撤销、成果证明、归档、永久删除均无 MCP 工具）；目标恢复、规则停用与恢复、重大路线变更、历史归属更正走待确认变更，权限由后端按结构化业务效果判定；阶段切换在一个事务内完成并在确认时重新校验成果证明与被引用任务的完成状态；「是否已开始」与「可排程」由后端派生，Plan Tomorrow 写入不可排程任务时拒绝；永久删除返回阻断项清单。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q16–Q20：历史归属更正有 MCP 待确认变更与 Web 直接操作两个入口，确认时重新校验；「依赖已取消」作为「依赖不满足」冲突内的标记；阶段切换只在目标进行中时可确认，已取消目标的下级对象拒绝写入；目标删除返回预览清单（将删除的阶段、里程碑、成果条件与将解除的任务归属）。
- 来自 [作息、规则与复习](06-schedule-rules-review.md) Q4、Q9、Q11、Q25、Q30：MCP 只读有效作息、可分配预算、规则（按范围匹配返回）与复习序列派生值（当前轮次、到期日、逾期天数、历次完成日期），不提供作息、间隔、序列状态、达标的写入工具；「需要复习」随任务普通属性写入、完成后锁定。Q14、Q31：区分「作息未配置」与零预算，MCP 草稿写入返回「作息未配置」原因。Q15、Q19、Q22：排程冲突新增「缺少必要休息」判定口径与「不可排程」类型，复习计划项按复习可排程校验、未到期拒绝，发布时以最新状态重新校验。Q20、Q21、Q23、Q24、Q27、Q28：复习达标确认与撤销须幂等、按轮唯一、校验轮次顺序与到期日，作废或删除承载记录时校验引用。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md) Q8、Q9、Q12、Q14：MCP 在服务停止时返回 `SERVICE_UNAVAILABLE` 并提示 `planloom start`（由 MCP 进程本身生成，不经后端）；最小化的健康检查端点（运行状态与 Planloom 服务标识，不含业务数据，无需令牌）；每个 operation 标注渠道权限，Web 专属操作（发布、确认待确认变更、复盘确认、永久删除、复习达标、任务完成与目标达成确认等）拒绝 MCP 令牌；Web 写入须带 CSRF Token，不用 GET 修改；快照设置、手动生成、最近生成结果，以及启动方式读取与切换（含「无法识别」状态）的接口；永久删除的响应须能报告快照残留警告（Q3.6）；「结果待核实」依赖幂等标识，重试时返回原结果。
- 来自 [技术选型确认](13-tech-selection.md) 第一轮 Q8、Q9、Q11：`/settings` 的「AI 集成」需要接口：读取 Claude Code 与 Codex 各自的 MCP、Skill 安装状态（含冲突与失败原因），以及「一键安装全部」与按客户端安装；这些属于 Web 专属写入（CSRF 与来源校验，拒绝 MCP 令牌），安装须幂等、不覆盖已有配置，响应返回安装后实际读到的配置核验结果。安装配置与任何响应都不得包含 MCP 令牌；未初始化阶段的初始化接口同样受请求防护。
- 来自 [技术选型确认](13-tech-selection.md) 第二轮 Q18：「AI 集成」安装接口的请求只接受受支持客户端（Claude Code、Codex）与集成类型（MCP、Skill）的枚举值，不接受自由路径或命令参数；响应报告冲突、失败原因与安装后核验结果，不含 MCP 令牌。
- 来自 [技术选型确认](13-tech-selection.md) 第三轮 Q24–Q26：每个 OpenAPI tag 对应一个后端业务模块与一个前端 feature（`openapi-generator` 按 tag 生成 `*Api` 接口），tag 名即模块名，唯一清单见 [代码结构与复用规范](../../../docs/engineering/code-structure.md) 第 2 节；公共响应结构与错误格式（例如是否采用 Spring `ProblemDetail`）在本 ticket 决定，`common/result/` 只承载契约规定的结构。HTTP 请求与响应直接使用生成模型，不另写同形 DTO/VO（见 [代码结构与复用规范](../../../docs/engineering/code-structure.md)）。
- 排序调整（2026-11-15，用户确认）：新增阻塞 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md)。写入接口与错误码依据 [数据库设计](14-database-design.md) 与业务规则；读取接口按 `day-plan`、`day-draft`、`goal-detail` 三个核心页面的实际数据需求设计（每页需要的数据与聚合方式），避免按表 CRUD 设计后在 [契约对账与冻结](20-contract-freeze.md) 时返工；其他页面的数据需求仍在契约冻结时对账。
