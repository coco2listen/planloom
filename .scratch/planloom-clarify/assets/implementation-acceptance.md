# 实现阶段验收清单

[契约对账与冻结](../issues/20-contract-freeze.md) 第一轮 Q3 决定：汇总澄清阶段各 ticket 要求「实现阶段验证」的场景，本清单在「切片」列逐场景登记。箭头前是交付切片，箭头后是最终联验切片。中间里程碑只验证其新增边界。冻结时只要求契约、DDL、生成器与静态校验通过，本表各项在冻结时都是 **Unverified**。

列的含义：「来源」指向定稿条款，场景的细节以来源原文为准；「状态」取 Unverified、Verified（附证据）或 Failed（附输出）。验收测试一律写成 Expect Test（AGENTS.md「Testing」）。

每个场景使用一个主入口。事务回滚、版本冲突、幂等重放用 MockMvc 加真实 SQLite 与正式 Flyway，渠道与请求防护用真实 HTTP，关键用户流程用打包 JAR 与 Playwright。API 或浏览器测试的辅助步骤用于准备数据或读回现状。已有澄清阶段的证据保留，运行时状态随实测更新。

交付范围和主入口见五份 spec。[S1 核心闭环](../../planloom-s1-core-loop/spec.md)、[S2 目标、任务、规则与决策](../../planloom-s2-goals-tasks-rules/spec.md)、[S3 复盘、复习与统计](../../planloom-s3-review-stats/spec.md)、[S4 MCP 与 Skill](../../planloom-s4-mcp-skills/spec.md)、[S5 快照、本地服务与全局验收](../../planloom-s5-local-release/spec.md)。

本轮视觉基线见[正式 Figma](../../../docs/design/frontend/planloom.fig)、[14 个页面与覆盖层的默认导出](../../../docs/design/frontend/exports/)及[双视口状态图与验证记录](../../planloom-figma-ia/assets/acceptance.md)。H1 的 25 个场景按原编号和切片执行；涉及设置的日界、启动方式、隐私清理和安装结果从相应分类进入。运行时验收仍按下表的真实入口记录。

## A. 渠道、认证与请求防护

A4 按请求类别应用校验。`getHealth` 适用 Host 和无效 Bearer 规则，沿用 [ticket 52 Q2](../issues/52-contract-setup-settings.md)和[冻结契约](../../../docs/contracts/openapi.yaml)的健康检查例外。

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| A1 | ticket 48 Q10、必测 6；ticket 52 必测 13 | 带无效 Bearer 调用任意 operation（含健康检查） | 服务已启动 | 401 `MCP_TOKEN_INVALID`，带 `WWW-Authenticate`，不回退为 Web 渠道；探针 `ChannelFilter` 返回 403 的已知问题须修正 | 首片已交付 operation（含健康检查）S1 → 全量 operation S5；401 转为 MCP `isError` S1 → S4 | Unverified |
| A2 | ticket 48 必测 6 | 有效 MCP 令牌调用 Web 专属 operation | 有效令牌 | 403 `CHANNEL_FORBIDDEN` | 首片 Web 专属 operation S1；新增 Web 专属场景随 S2、S3、S4、S5 各片交付 → 冻结清单全量 S5 | Unverified |
| A3 | ticket 48 Q19 | Web 调用 MCP 专属 operation（如 `replaceDraft`） | Web 会话 | 403 `CHANNEL_FORBIDDEN`；后端实际校验渠道 | `replaceDraft` S1 → S5；新建规则等后续 MCP 专属 operation S2 → S5 | Unverified |
| A4 | ticket 48 Q10；ADR 0008 | Host、Origin、`Sec-Fetch-Site`、CSRF 不符 | 任意 operation | 403 `REQUEST_REJECTED`；健康检查 `Host` 错误同样 403 | 错误 Host（包括健康检查）S1 → S5；不符的 Origin、`Sec-Fetch-Site`、CSRF 分别按适用请求类别 S1 → S5；健康检查例外 S1 → S5 | Unverified |
| A5 | ticket 20 第二轮 Q9 | Web 与 MCP 共用的 operation 由任一渠道调用 | 合法请求 | 不返回 `CHANNEL_FORBIDDEN`；字段级渠道不符返回 400 `VALIDATION_FAILED` | 任一渠道合法调用：公共渠道机制 S1，双渠道业务随 operation 所在 S1–S3 → S5；专属字段违规：首片 DTO S1、重大操作 DTO S2 → S5 | Unverified |
| A6 | ticket 49 第一轮 Q4 | MCP 工具输入 schema | 生成 MCP 适配 | 不暴露 `previewBasis`；`aiNote`、`supersedesPendingChangeId` 只限 MCP，Web 提交被拒 | 工具 schema 排除 `previewBasis` S4；Web 拒绝 `aiNote` S2，拒绝 `supersedesPendingChangeId` S2；MCP 接受允许字段且拒绝 `previewBasis` 的后端行为 S2 → 工具联验 S4 | Unverified |

## B. 幂等、版本与草稿

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| B1 | ticket 48 必测 1 | 拒绝草稿 A 后创建版本号相同的草稿 B，再提交针对 A 的草稿写入 | A 已拒绝，B 为活动草稿 | 409 `DRAFT_CHANGED`，`requestedDraftId` 为 A、`currentDraftId` 为 B，B 不变 | S1 | Unverified |
| B2 | ticket 48 必测 3 | 永久删除同键重放；普通写入的资源被永久删除后同键重放 | 已执行的请求 | 永久删除重放返回原 200；普通写入重放返回 410；认证与渠道校验后先识别重放，再校验存在性 | 不触发快照的删除同键重放 200 S2；该类普通写入的资源删后同键重放 410 S2；七类快照相关永久删除的同键 200、普通写入删后同键 410 及副作用不重复 S5；认证优先 S1 → S5 | Unverified |
| B3 | ticket 48 Q21；`dayplan-execution-dayreview.md` 待对账 3 | `listDraftRevisions` 在大量自动保存修订下的响应 | 一份草稿有大量 Web 修订 | 实测响应大小与 MCP 上下文消耗，不静默截断修订；超出可接受范围时走契约变更流程 | 大量 Web 修订的完整 HTTP 返回与响应大小 S1 → `list_draft_revisions` 实际 MCP 上下文消耗 S4 | Unverified |
| B4 | ticket 20 第一轮 Q2 | 生活计划项名称的历史一致性 | 已发布含 `LIFE` 项的计划，之后修改作息活动名 | 历史版本与当前版本的 `title` 不随作息变化；只调整时间不改名；更换活动标签或重新生成时重新确定名称；生成时没有作息活动名时用标签名 | 改作息活动名后两类版本标题不变 S1；仅移动时间不改名 S1；更换标签重新定名 S1；重新生成重新定名 S1；无作息活动名用标签名 S1 | Unverified |

## C. 计时、执行与组合动作

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| C1 | ticket 48 必测 2 | 停止并开始：`stopRunningSegmentId` 与实际运行中的计时不符，或新计时校验失败 | 有运行中的计时 | 整体回滚，旧计时仍在运行 | 旧时段 ID 不符 S1；新计时校验失败 S1 | Unverified |
| C2 | ticket 48 必测 4 | 快捷反馈互斥切换：被替换项的版本已变化或已作废 | 已有互斥类快捷反馈 | 整体回滚 | `TASK` 上被替换反馈版本变化 S2；该反馈已作废 S2 | Unverified |
| C3 | ticket 48 必测 5 | 标为已完成并确认任务完成，任务完成失败 | 计时运行中 | 执行状态与计时都回滚 | S2 | Unverified |

## D. 预览依据与待确认变更

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| D1 | ticket 20 第一轮 Q3；ticket 49 结案后修正 | 无关事实变化：确认目标完成前，列出的某个待办任务改了预计耗时 | 已取得完成预览 | 确认成功，不返回 `PREVIEW_OUTDATED` | S2 | Unverified |
| D2 | 同上 | 相关事实变化：同一待办任务被完成或取消 | 已取得完成预览 | 409 `PREVIEW_OUTDATED` | 受影响任务变已完成 S2；受影响任务变已取消 S2 | Unverified |
| D3 | 同上 | 影响范围变化：预览之后新增一个受影响对象（如新的待办任务归属该目标） | 已取得预览 | 409 `PREVIEW_OUTDATED` | 新增受影响对象 S2；删除关联造成相关范围变化 S2（涉及七类永久删除才可构造的情形 S5） | Unverified |
| D4 | 同上 | 直接写入对象的版本变化：预览之后目标本身被修改 | 已取得预览 | 409 `PREVIEW_OUTDATED` | S2 | Unverified |
| D5 | ticket 49 必测 1 | 确认待确认变更时预览依据不一致 | 提议 `PENDING` | 同一事务写入 `INVALIDATED`、原因、审计与幂等记录，返回 200；同键重放返回同一结果，不再写入 | 失效状态、原因、审计和幂等原子写入 S2；原结果 200 与同键重放无新写入 S2 | Unverified |
| D6 | ticket 49 必测 2 | 目标已暂停时确认阶段切换 | 提议 `PENDING`，目标已暂停 | 409 `GOAL_STATUS_CONFLICT`，提议仍为 `PENDING`，没有部分写入；目标恢复后可确认 | 暂停期间保持 `PENDING` 且无部分写入 S2；恢复后可确认 S2 | Unverified |
| D7 | ticket 49 必测 3 | 延期与改名同时提交 | 里程碑存在 | 422 `POSTPONE_NOT_COMBINABLE`，名称不变、不生成提议 | S2 | Unverified |
| D8 | ticket 49 结案后修正（取消） | 取消有待确认延期变更的目标 | 目标名下有 `PENDING` 提议 | 提议为 `INVALIDATED` 且有原因，`pendingGoalChangeCount` 减少，之后可预览永久删除；任一步失败时变更状态一并回滚 | 取消与提议失效、原因、徽标及整体回滚 S2；失效提议解除目标永久删除的预览阻断 S2 → S5 | Unverified |
| D9 | ticket 50 必测 5；ticket 20 第二轮 Q8 | 新建长期规则 | MCP 调用 `createRule` 不带日期区间 | 只生成 `RULE_CREATE` 提议，确认前 `listRules?date=` 不返回它，`pendingRuleChangeCount` 计入该提议；确认后创建规则并写入 `target_id` | `RULE_CREATE` 待确认、规划读取排除及徽标计数 S2；Web 确认后建立规则及 `target_id` S2 → 真实 Codex 只使用已生效规则 S4 | Unverified |
| D10 | ticket 49 第二轮 Q16 | 确认结果为 `INVALIDATED` | 提议已失效 | 前端按 `PendingChangeVO.status` 显示失效，不提示「确认成功」 | S2 | Unverified |

## E. 目标、任务与跨模块事务

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| E1 | ticket 49 必测 4 | 带归属的根任务设置父任务 | 根任务有归属 | 没有 `clearOwnAttributions` 时 422；带上时原子完成，历史执行归属不变；中途失败整体回滚 | 缺少 `clearOwnAttributions` 时拒绝 S2；显式清空后原子移动、保留历史执行归属 S2；中途失败回滚 S2 → 投入历史读口径 S3 | Unverified |
| E2 | ticket 49 必测 5 | 目标永久删除 | 目标有任务与规则 | 任务保留并解除归属，失去全部目标的规则自动停用，任一步失败整体回滚 | 任务保留、解除归属、清空范围的规则停用及失败回滚 S5 | Unverified |
| E3 | ticket 49 必测 6 | 撤销任务完成 | 任务已完成、有复习序列与成果证明引用 | 复习序列作废，引用该任务的成果证明变为无效，里程碑状态不变 | 撤销任务完成后序列作废 S2；成果证明失效且里程碑状态保留 S2 → 复习与变更历史读回 S3 | Unverified |
| E4 | ticket 49 必测 7、第二轮 Q24 | 真实 Spring 容器启动 | 全部模块装配 | Bean 依赖图无环；跨模块事务回滚：目标删除、待确认变更确认、任务完成开启复习序列、撤销任务完成、execution 组合完成 | 各片已装配的真实容器逐片验证 → 完整 Bean 图 S5；待确认变更确认、任务完成开启序列、撤销完成、execution 组合完成的回滚 S2；目标永久删除回滚 S5 | Unverified |
| E5 | ticket 49 第二轮 Q20 | 长期任务的执行历史 | 大量执行记录 | 实测 `getTaskDetail`、`listTaskExecutionHistory` 的响应大小、查询性能与 MCP 上下文消耗 | `getTaskDetail` 近期聚合 S2 → 完整历史数据量及性能 S3 → `get_task_detail` MCP 实际上下文 S4；`listTaskExecutionHistory` Web 分页、响应体量与查询性能 S3 | Unverified |

## F. 作息、规则与复习

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| F1 | ticket 50 必测 1 | 待生效周模板存在时另一标签页再保存；或跨过日界后再保存 | 有待生效版本 | 409 `WEEK_TEMPLATE_CHANGED`，已生效版本不变 | 另一标签页新建待生效版本 S1；另一标签页改待生效版本 S1；预览后跨日界使基准生效 S1 | Unverified |
| F2 | ticket 50 必测 2；ADR 0001 | 覆盖校验 | 日界 02:00、06:00 与 DST 切换日 | 结果符合 ADR 0001 | 日界 02:00 S1；日界 06:00 S1；DST Gap S1；DST Overlap S1 | Unverified |
| F3 | ticket 50 必测 3 | 第 3 轮承载记录早于到期日或早于第 2 轮完成日期 | 复习序列进行中 | 被拒；同键重放返回原 201，不重复推进 | 第 3 轮早于到期日 S3；早于第 2 轮完成日期 S3；成功请求同键重放原 201 且不再推进 S3 | Unverified |
| F4 | ticket 50 必测 4 | 撤销达标 | 序列分别为已结束、已暂停、已作废 | 已结束撤销第 5 轮后为进行中；已暂停仍为已暂停；已作废被拒 | 已结束撤销第 5 轮后进行中 S3；已暂停撤销后仍暂停 S3；已作废拒绝撤销 S3 | Unverified |
| F5 | ticket 50 必测 6 | 停用活动标签 | 标签只被历史计划引用；或被待生效模板引用 | 前者可停用；后者 409 | 仅历史计划引用可停用 S1；仍被待生效模板引用拒绝 S1 | Unverified |
| F6 | ticket 50 第一轮；ticket 54 G16 | 作息页三项保存部分成功 | 周模板保存失败、作息设置成功 | 前端按对象分别显示结果 | 周模板失败、作息设置成功 S1；三对象独立结果、周模板与作息设置成功而复习默认间隔失败、仅重试失败对象 S1 → S2 | Unverified |
| F7 | ticket 50 验证 Unverified 项 | 31 天有效作息的计算耗时；`confirmReviewPass` 并发与幂等；`TaskCompletionParticipant` 在 task 事务内开启和作废序列 | 真实数据 | 实测通过 | 31 天有效作息计算及耗时 S1；`confirmReviewPass` 并发与幂等 S3；参与 task 事务开启序列 S2；参与 task 事务作废序列 S2 | Unverified |

## G. 统计与变更历史

ticket 51 补充四提到的「第二轮清单 I」无法追溯（ticket 51 及其 git 历史中都没有原文），停止使用该引用。本组的验收基线为可定位的条款：ticket 51 第二轮 Q15–Q23、补充一至补充四与第三轮。这不表示那份未知清单已被逐项核对覆盖（ticket 20 Q13）。

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| G1 | ticket 51 第三轮必测 1–5；`stats-audit.md`「验收用例」 | 不完整周期、完整周期无记录、非法参数、删除目标清空规则范围 | 见来源 | 见来源逐条 | 原文第 1 项不完整周期范围 S3；第 2 项不完整周期差值与完整周期均值 S3；第 3 项无记录完整周期 S3；第 4 项非法参数及默认参数 S3；第 5 项目标删除清空规则范围及规则历史 S2、S3 → S5 | Unverified |
| G2 | ticket 51 补充四 | 同耗时不同时段都计入；一个时段归属三个目标全局只计一次；有计划但筛选为空与无正式计划的区别；复习达标确认与撤销的历史；恢复规则后 `CURRENT` 变化；最新条目为提议时 `CURRENT` 指向生效版本；作息例外删后重建历史不混淆；永久删除后历史不泄露；同一 operation 多数据源不重复 | 见来源 | 见来源逐条 | 同耗时不同时段 S3；一个时段三目标且全局只计一次 S2 → S3；筛选为空与无正式计划 S3；复习达标及撤销历史 S3；恢复规则并重新指定范围时 `CURRENT` 变化 S2 → S3；最新提议不改变 `CURRENT` S2 → S3；作息例外删后重建不混淆 S1 → S3；阶段/里程碑永久删除历史隐私 S2 → S3、七类快照相关永久删除历史隐私 S5；同一 operation 多数据源不重复 S3、其中目标永久删除路径 S5 | Unverified |
| G4 | ticket 51 第三轮第 6 条 | 真实数据量下的统计查询、变更历史分页、索引使用与查询性能；`pending_change.resolved_operation_id` 是否加索引 | 真实数据量 | 实测后决定 | 统计查询耗时、查询计划 S3；变更历史分页与索引实测 S3；`pending_change.resolved_operation_id` 是否新增索引 S3 实测后决定 | Unverified |
| G5 | ticket 20 Comments（ticket 51） | `FieldValue` 的 `type` 与字段块一致；`HistoryField` 与 `FieldValueType` 对应表 | 契约验收测试 | 全部字段一致 | `FieldValue` 类型与值块对应的公共契约验证 S1；`HistoryField` 与 `FieldValueType` 全字段对应及历史读取运行时序列化 S3 | Unverified |
| G6 | ticket 20 第二轮 Q10 | 不写变更历史的写入（`saveWeekTemplate`、`updateBusinessDaySettings`、`updateSnapshotSettings`、`useExistingPlanningSpace`） | 执行这些写入 | `listEntityHistory` 中没有对应条目；其余写入都能映射到 `HistoryOperationType` | `saveWeekTemplate` S1 → S3；`updateBusinessDaySettings` S1 → S3；`useExistingPlanningSpace` 同版本接入 S1 → S3、升级接入 S5；`updateSnapshotSettings` S5；其他写入历史类型随所属片交付，S3 验跨模块读取、S5 验新增写入与删除 | Unverified |

## H. 初始化、设置、快照与 AI 集成

H1 的编号按 ticket 52 Answer 第二轮 Q20 的「必测场景」1–25。第 21–25 项分别是快照启动清理、符号链接识别云同步目录、未知运行状态、历史非整点日界、永久删除与快照发布竞争。

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| H1 | ticket 52 第二轮 Q20 必测 1–25 | 并发初始化、中断恢复、目录只读检查、已初始化拒绝、待生效日界变更、预览过期、快照失效并存与生成互斥、残留与移除、启动方式切换、AI 安装冲突、健康检查、数据库升级与临时备份 | 见来源逐条 | 见来源逐条 | ① 并发初始化同参/异参 S1；② 新建 V1 迁移中断接续 S1；③ 目录只读检查 S1 → 升级接入只读检查 S5；④ 已初始化拒绝写入 S1；⑤ 已有待生效日界变更 S1；⑥ 预览后固化业务日 S1；⑦ 失效原因并存 S5；⑧ 生成中发生永久删除 S5；⑨ 生成失败移除成功/残留 S5；⑩ 删除后快照状态读取失败 S5；⑪ 启动方式不符/写入失败 S5；⑫ AI 安装部分成功、冲突/并发 S4 → 正式版入口 S5；⑬ 健康未初始化、DEGRADED、401/403 和无路径 S1 → Codex 预检 S4、正式运行 S5；⑭ 初始化第 4 步提交后、数据源切换前退出 S1；⑮ 确认后版本变化 S5；⑯ 临时备份创建失败 S5；⑰ 升级失败拒绝业务 API S5；⑱ 升级成功清理备份 S5；⑲ 迁移中异常退出 S5；⑳ 发布前关闭备注 S5；㉑ 启动清理快照失效与临时文件 S5；㉒ 符号链接识别云同步目录 S1 → 正式环境 S5；㉓ 未知运行状态 S5；㉔ 历史非整点日界 S1；㉕ 永久删除与发布竞争 S5 | Unverified |
| H2 | ticket 52 第一轮 Q6 | 永久删除后的快照刷新流程（事务外生成、失败不回滚删除、串行化、`invalidation_seq`、启动恢复、重放不重复删除） | 有快照文件 | 见来源 | 同事务失效、提交后生成 S5；生成失败不撤销删除 S5；自动/手动串行 S5；序号变化拒绝旧文件 S5；启动恢复 S5；同键重放不重复删除 S5；状态读回失败 S5 | Unverified |
| H3 | ticket 52 第三轮 | 快照刷新触发清单以 `schema.md` `snapshot_state` 对照表为唯一来源 | 新增永久删除 operation | 同步该表 | 触发清单全量 S5；发布及 `LIFE` 计划层修改 S1 → S5，`TASK` 计划层修改 S2 → S5，`REVIEW` 计划层修改与窗口内复盘确认 S3 → S5；其余触发和七类删除 S5 | Unverified |

## I. 数据库与运行时（来源中整体标为 Unverified 的项）

| 编号 | 来源 | 场景 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|
| I1 | ticket 14 Answer「Unverified（实现切片验收项）」 | 全部 Service 与 Mapper 逻辑；递归 CTE 在 Spring `IMMEDIATE` 事务中的原子性、并发与回滚；触发器与部分唯一索引违例的业务错误映射等 | 逐项通过 | 业务日、作息例外、草稿与发布、计时、基础并发及约束 S1；图约束及同连接事务、归属维护/物化/更正、待确认变更、`TASK` 排程、状态转换、阶段与里程碑删除 S2；复盘、`REVIEW` 排程、复习、统计与跨片读取 S3；七类删除和字段修订清理、隐私与快照 S5；同字段冲突、幂等、作废与恢复、约束异常按所在切片交付并由对应公开入口验收 | Unverified |
| I2 | ticket 13 第二轮、第六轮 Q34 的 Unverified 项 | MSW 3 兼容、`codex mcp add` 冲突检测与幂等、递归 CTE 经 MyBatis XML 的同事务执行等 | 逐项通过 | 生成的 MSW 3 mock 类型与调用验证 S1；`codex mcp add/get` 冲突与幂等 S4；递归 CTE 经 MyBatis XML 同事务 S2；launchd 私有目录权限及脚本双击、空格特殊字符 S5；Claude Code 安装兼容性保留 Unverified | Unverified |
| I3 | ticket 47「实现必须携带的配置」 | 生成器、Jackson、异常处理、Orval、Codex 配置 | 实现携带全部配置 | Java 生成器、Jackson、异常处理与 Web Orval S1；MCP Orval/Zod 与隔离 Codex 配置 S4；正式安装保留用户审批设置 S4 → S5 | Unverified |

## J. 决策票 Comments 补充必测项

以下条目展开 [ticket 22 Comments](../issues/22-afk-rules-and-slices.md#comments) 中独立于 A–I 的观察结果。涉及同一场景时复用已有条目的主入口。静态检查、探针和设计画板中的证据继续保留在来源记录中。

| 编号 | 来源 | 场景与可观察结果 | 主入口 | 切片 | 状态 |
|---|---|---|---|---|---|
| J1 | ticket 03 Q16；ADR 0001 | 普通日、跨午夜、Gap/Overlap 输入与日界、时区单改、日界提前或推后、过渡日实际长度、历史保持与未来生效；前后连续固化，未来读取不固化；已有记录阻断、延后或拒绝不安全切换 | MockMvc + 正式 Flyway / SQLite | 以上各场景均 S1；按开始时刻归属对复盘与统计的影响 S1 → S3 | Unverified |
| J2 | ticket 03 Q16；ticket 48 Q11、Q15、Q16 | 发布同时提交草稿终态与第一个计划版本；版本过期和并发发布拒绝且写后读回完整；超时同键重试不二次发布；整份替换冲突 `DRAFT_CHANGED`、计划层与执行层版本各自独立 | MockMvc + SQLite | 发布、并发、重放、版本隔离各 S1；`TASK` 和 `REVIEW` 的最新资格重校验各 S2、S3 | Unverified |
| J3 | ticket 04 Q7、Q15、Q16、Q19、Q20 | 日界跨越与 DST 用真实时刻并按开始归属；并发计时、时段重叠拒绝、相邻通过；计划外活动连带作废和恢复、恢复任一时段冲突整体失败；作废/恢复后历史与统计随有效事实，父子与多目标按事实去重；永久删除后统计和历史隐私 | MockMvc + SQLite | 时段和活动规则 S1；关联任务层级、归属 S2 → S3；统计和作废/恢复查询 S1–S2 → S3；七类永久删除一致性 S5 | Unverified |
| J4 | ticket 13 Q16、Q23；ticket 14 第一轮；ticket 25 Answer | Java 25 打包、真实 `V1` 迁移、MyBatis-Plus `/setup` 前无数据源副作用、初始化后动态切换；Flyway、读池和写池外键，CRUD、分页、乐观锁、Spring 写事务只开一次，读池只读，忙锁驱逐、连接可用和高并发/长事务表现；Hutool 与 Lombok 兼容性、主键碰撞保护；如启用 Flyway starter 核验自动配置排除 | 正式构建与 SQLite 持久化集成测试；装包数据源切换与恢复用 H1 的进程入口 | 基础、首次迁移失败/重试与异常退出 S1；从已配置同版本空间重启激活 S1；已有空间的升级失败、断点和备份于 S5 | Unverified |
| J5 | ticket 14 第一轮至第三轮；schema §8 | 真实数据源触发器与唯一索引违例经异常 cause 找到 SQLite 错误并翻译为 contract `Problem`，失败无半写；按定稿数据库结构回归约束；分开记录主键碰撞的防护结果与真实停服回拨是否实测 | MockMvc + SQLite；正式 Flyway 的结构检查用于 DDL | 基础外键、时段重叠、全局单计时 S1；任务图、归属与待确认变更 S2；复习唯一性 S3；删除与快照 S5；雪花时钟边界 S1 | Unverified |
| J6 | ticket 14 定稿；ADR 0001 | 作息例外仅改时区、日界提前/推后、首末段无效、内部缺口或重叠、单时段全天、DST Gap/Overlap 与明确偏移，预览和保存读回一致 | MockMvc + SQLite，复用锚定解析示意的输入资料 | 每个场景 S1 | Unverified |
| J7 | ticket 13 Q32–Q36；ticket 14 定稿 | 任务依赖、父子、阶段先后与决策依赖分别验证自环、祖先/后代、跨目标、成批成环；递归 CTE 与写入用同事务同连接、无重复 `BEGIN`，并发写入不可绕过，批量失败整体回滚；非法状态转换返回具体业务错误 | MockMvc + SQLite 和必要的事务观测 | 四类关系与非法目标/任务/规则状态 S2；执行状态 S1；复习序列状态 S3 | Unverified |
| J8 | ticket 13 Q36；ticket 15 Q24–Q25 | 仅直接前置任务完成才满足依赖。同日更早安排未完成的前置任务仍有排程冲突；已取消前置返回对应标记；发布重查最新状态。尝试用 `PATCH status` 或字段组合绕过重大操作会被拒绝 | MockMvc + SQLite | 直接前置、同日顺序、取消标记各 S2；状态写入防绕过随执行 S1、目标/任务/规则 S2、复习 S3 | Unverified |
| J9 | ticket 14 第一至三轮；ADR 0002；ticket 55 | 根任务归属区间维护、共享任务执行归属物化、事件时点顺序、历史更正在指定范围内生效并持续用于以后补录，保持其他归属和事实；预览显示业务日期、原目标及可空的新目标 | MockMvc + SQLite；预览页面的独立确认流程走 Playwright | 区间、物化、更正与预览均 S2 → 统计和变更历史 S3 | Unverified |
| J10 | ticket 14 定稿、§8；ticket 49 Q3/Q25 | 自由文本残留匹配与预览、影响范围变化时重预览，删除矩阵的阻断与字段修订清除，已删除对象引用与不存在区分 | 对应业务操作的 MockMvc + SQLite；快照残留另见 H | 阶段/里程碑 S2 → 历史隐私 S3；触发失效的七类 S5 | Unverified |
| J11 | ticket 15 第二轮 Q19 | 聚合读在一次读事务、一个业务时刻和一个快照内，无 N+1；读未来业务日期不写表；设置四分类承载五个独立读取区，运行与安装器外部等待按例外独立 | MockMvc + SQLite，观测 API、时刻与查询量 | 日计划/草稿/作息 S1；目标/任务/规则 S2；复盘/统计/历史 S3；AI 集成读取 S4，正式运行与快照读取 S5 | Unverified |
| J12 | ticket 15 第二轮 Q20–Q21；ticket 49 结案后修正 | 预览纯读，确认在同一写事务复核直接写入对象版本与相关事实；新增、移除关联或业务影响实质变化要求重预览；无关字段变化仍可确认 | MockMvc + SQLite | 日界与周模板 S1；目标、任务、规则及提议 S2；快照相关永久删除 S5 | Unverified |
| J13 | ticket 15 第二轮 Q22–Q25、第四轮；ticket 14 | 差异按字段从修订取来源、去重并按首次出现顺序，恢复基准值取消差异；`field_revision` 与 `baseVersion` 相交时准确报告同字段冲突；两个渠道共享版本；重放已删除资源按 B2 | MockMvc + SQLite | 草稿和执行 S1；目标/任务/规则与共用渠道同字段写入 S2；复习 S3；删除后的读回与重放按 B2 | Unverified |
| J14 | ticket 15 第二轮 Q24；ticket 48 Q9 | 可用与阻断动作体现渠道及最新状态，写入仍完整复核；跨业务日、计时变化、成功或冲突后页面刷新读取模型 | MockMvc + SQLite 验动作与写入；Playwright 验用户读回 | 动作语义随 S1–S3；刷新日期、计时与版本收口 S1；目标和规则审核后的刷新 S2，复习与复盘刷新 S3 | Unverified |
| J15 | ticket 15 第一轮及第四轮；ticket 47；ADR 0012 | Java 泛型和 DTO/VO 正确生成，无独立响应包装，Orval mutator 保留包装；`Problem` 的未知字段、显式 null 与非法 JSON 映射及 validator；合法 200/201 和 202 `PENDING_CHANGE`、字段约束和分渠道拒绝分别观察；对 Redocly 规则使用反向夹具，锁定 `oasdiff` 版本 | 生成门禁；MockMvc 验响应与 202，真实 HTTP 验渠道 | 生成、错误与 200/201 基础 S1；业务 202 S2；MCP 200/202 outcome、Problem → `isError` S2 → S4；全量请求防护 S5 | Unverified |
| J16 | ticket 13 Q15、Q20、Q23–Q28；ticket 22 Answer Q2 | 真实构建与 Standards 审查检查 MyBatis-Plus、按需 Hutool 与复用优先、Lombok/record、生成模型隔离、模块结构与无环依赖；Vitest 和 Playwright 收集范围相互独立；冻结缺陷上报先暂停受影响项、独立工作继续 | 构建输出、配置对照及 `code-review` 的 Standards/Spec 两轴 | 工程与测试基线 S1 → 完整集成 S5；各业务片执行，基准为集成分支起点 | Unverified |
| J17 | ticket 24 Q8/Q12；ticket 16；ticket 22 Q3–Q4 | 以同视口、同状态和同数据的正式画板为基线，固定环境复拍与已知偏移标定截图容差；两个视口分别快照 `0`；PingFang SC 比例数字与已验证字重；变更时重导出令牌与版本控制文件逐字节比较，每次导出设计 PNG 验文字完整 | Playwright/Chromium 与像素差异；令牌导出和文字检查各自为静态入口 | 标定与首片可达画板 S1；含 `TASK`、`REVIEW` 的画板各 S2、S3；AI 集成状态 S4；全页面和令牌 S5 | Unverified |
| J18 | ticket 17；ticket 31；页面布局规范 | Esc 关闭后焦点回触发元素、未保存编辑点击外部保持、提交禁用且防重复；CSS 动效时长按规格检查。逐页两视口验证整页滚动、非固定顶栏、短侧栏吸顶、长侧栏双向吸附与方向连续、边界及高度变化；设置从左侧分类移焦、激活后进入右侧内容，分类短栏吸顶 | Playwright 可观察轨迹，动效时长用计算样式 | 通用浮层和 `day-plan`、`day-draft`、`schedule`、S1 可用 `settings` S1；目标/任务详情 S2；复盘 S3；完整 `settings` 和所有适用页 S5 | Unverified |
| J19 | ticket 52 Q15；ticket 22 Comments/54 批次 1 | `getPlanningSpace` 在 `DEGRADED` 时保持路径，「数据与快照」的规划空间路径可复制，业务日期与快照分别呈现数据库读取错误，运行配置和 AI 状态按各自结果呈现；未初始化业务路由进入 setup，已打开页面收到 409 时显示无顶栏整页提示；只读 SQLite 可读已提交 WAL 且不产生 WAL/SHM | 真实 HTTP 验健康与路径；Playwright 验路由、整页与独立读取区；进程与目录入口见 H1 | 路径、路由、只读检查各 S1；S4 联验 Codex 健康预检，S5 联验四类设置和升级接入 | Unverified |
| J20 | ticket 54 批次 2；ticket 22 Comments | 停用标签行内恢复及同名 409 不合并；新规则提议来自 `newRuleProposals` 并单独分区，既有规则的适用范围提议来自 `RuleVO.pendingChanges` 并就地审核，`INVALIDATED` 显示真实结果；分类占比按基点舍入 0.1%，环形按 `actualSeconds`，中心与构成用去重总量，共享说明与日视图记录桶数 | Playwright | 标签 S1；规则界面 S2；统计展示 S3；三对象部分保存见 F6 | Unverified |
| J21 | ticket 13 Q31；ticket 53 Q4；ADR 0013 | Spring Boot、CLI、MCP 与安装器用各自隔离配置、规划空间、库、端口、令牌、日志和快照，非法 `PLANLOOM_HOME` 明确失败。Clock 每次请求采样一次，填充与后台取时一致，`FIXED`/`RUNNING`、沿用锚点、只允许向前、并发安全，无效文件在处理前失败 | 独立进程与配置观察；时钟业务表现经 MockMvc + SQLite | 后端与测试时钟 S1；MCP 和安装器环境 S4；CLI 与正式安装版拒测试变量/文件 S5；Codex 联验推进 S1 → S4 | Unverified |
| J22 | ticket 53 Q2、Q5、Q6、Q8–Q9 | 正式 API 生成空白和完整世界，缓存键包含 schema、种子、构建器、后端及时间配置指纹；停服并处理 WAL 后复制一致状态；每用例换路径、端口、令牌；对象身份与名称稳定投影 | 种子构建器经正式 API 与隔离服务 | 两世界、缓存命中/变更及克隆各 S4 | Unverified |
| J23 | ticket 53 Q11–Q15；ticket 21 | 真实 `DEGRADED` 可启动且如实预检，无效令牌 401 映射 `isError`；未初始化、服务停止、MCP 未注册分别观察；多轮续接核对工作目录、沙箱、Skill、MCP 与 JSONL，失败标记 BLOCKED；两轮间的干预与模型写入可区分 | 真实 Codex 与隔离运行服务 | 各环境及续接 S4，依赖 S1 健康和时钟，401 底层见 A1 | Unverified |
| J24 | ticket 13 Q29–Q31；ticket 53 Q3/Q12/Q14；ticket 21、56 | 51 个工具的契约集合、实际暴露与实际发现逐层核对；定向真实调用、参数错误、渠道拒绝、连接错误和版本冲突；46 个用例覆盖真实自然触发、负向触发与多轮、评估时读回结果；实际回答、完整写入及副作用与确定性快照比较，发现证据不足或 API 验证盲区如实记录 | `codex exec --json` 与正式读取 API | 暴露、发现、错误、全部流程、问答及 1.2.0 设置两条场景各 S4 | Unverified |
| J25 | ticket 13 Q18、Q22、Q31；ADR 0009 | 临时用户环境下验证 `codex mcp add/get` 的位置和行为，支持的客户端和操作、稳定绝对路径、符号链接、重复安装不重写、同名冲突保留配置、逐项结果与安装后读回。区分未安装、路径失效及执行失败，路径记录更新不影响其他配置。用户输入只经参数数组，检查令牌不会被处理或输出 | 隔离安装与配置读回用共用安装器；Web 部分成功与并发走 H1 ⑫ | 冲突、幂等、路径失效与核验各 S4；隔离路径探测 S4 → 正式包脚本双击、实际 PATH 和 launchd Web 子进程 S5 | Unverified |
| J26 | ticket 13 Q29–Q31；ticket 22 Q5；ADR 0009 | 临时注册仅评估工具允许自动批准，关闭 stdin；测试工作目录加载已知 Skill，配置隔离与正常认证，用户级同名干扰时记录缺口。安装器用官方 CLI 保留审批设置，正常审批后实际调用；Claude Code 继续标记兼容性 Unverified | 真实 Codex；正式安装操作在 S5 走授权入口 | 临时审批、注册、隔离、认证、触发可观测性 S4；正式启动到 Web 安装及正常调用 S4 → S5，真实配置操作需单独授权 | Unverified |
| J27 | ticket 13 Q19/Q22；ticket 07 Q5/Q12/Q13；ADR 0008 | 正式包与两个 `.command`，安装前实测 Java 25 和 Node 24 路径与版本、空格与特殊字符、保护运行实例；固定 Java 路径失效、受保护目录权限、LaunchAgent 启停与模式真实状态、正常/异常退出、身份、非受管进程、端口占用、未知状态、CLI 输出与退出码 | macOS 正式安装与 CLI/launchd | 包装、双击、路径、目录权限、每项运行结果 S5；AI 安装器逻辑 S4 → S5 | Unverified |
| J28 | ticket 52 Q16/第三轮；ADR 0005 | 启动与接入均在核实位置和版本确认后升级。用一致性临时备份，Flyway 只 validate/migrate，检查完整性、外键与结构；版本更高、不可读或失败时关闭业务 API；备份清理失败后 `resumeSetup` 仅清理，可核实手动删除及中断后接续，只移除受控文件 | 正式 JAR 启动与 setup 公开进度、真实 SQLite 与文件结果 | 版本拒绝、升级前后检查、备份失败、清理失败、人工移除后接续、启动恢复各 S5 | Unverified |
| J29 | ticket 07 Q1–Q4/Q11；ticket 41；ticket 52 Q6/Q20/第三轮 | 十类触发查 schema 唯一对照。单文件覆盖动态业务日期窗口，锚点与日期一一对应，输入转义、内容闭合、关闭备注后文本移除和隐私提示，服务停后直接读取自包含 HTML | 正式服务触发 → 真实文件，离线 Playwright 验渲染 | 生成、转义、离线、开关、时区与 7/8 格均 S5；发布/修改 S1–S3 → S5；窗口内复盘确认 S3 → S5 | Unverified |
| J30 | ticket 52 Q6/Q20/第三轮；工程规范 §3 第 13 条 | 同事务标记失效，提交后生成；失效序号复核与发布互斥，替换前、替换后提交前、提交后中断分别恢复；提交失败保守保留失效；手动等待超时为 409 并保留进行状态；旧文件移除与残留准确区分，启动清理受控临时 HTML 和备份 | 打包服务的受控并发和中断、快照状态 API 和实际文件 | 每个中断位置、超时、序号、文件状态、受控清理均 S5 | Unverified |
| J31 | ticket 07 Q8/Q10/Q14；ticket 54；ADR 0008 | Web 三态，断连时区分上次读取与首次无缓存，结果待核实先读回、按业务规则重试，无自动重放；跨站与错误令牌按 A 组。正式环境令牌轮换、权限、MCP 重新读取，检查响应、日志、安装配置和快照的凭据边界 | Playwright 验切换及保存，真实 HTTP 与本机文件验安全，真实 Codex 验重新调用 | 连接状态及安全 S1 → S5；MCP 重读令牌 S4 → S5 | Unverified |
