# 实现阶段验收清单

[契约对账与冻结](../issues/20-contract-freeze.md) 第一轮 Q3 决定：汇总澄清阶段各 ticket 要求「实现阶段验证」的场景，由 `/to-spec` 分配到实现切片（「切片」列）。冻结时只要求契约、DDL、生成器与静态校验通过，本表各项在冻结时都是 **Unverified**。

列的含义：「来源」指向定稿条款，场景的细节以来源原文为准；「状态」取 Unverified、Verified（附证据）或 Failed（附输出）。验收测试一律写成 Expect Test（AGENTS.md「Testing」）。

## A. 渠道、认证与请求防护

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| A1 | ticket 48 Q10、必测 6；ticket 52 必测 13 | 带无效 Bearer 调用任意 operation（含健康检查） | 服务已启动 | 401 `MCP_TOKEN_INVALID`，带 `WWW-Authenticate`，不回退为 Web 渠道；探针 `ChannelFilter` 返回 403 的已知问题须修正 | 待 `/to-spec` | Unverified |
| A2 | ticket 48 必测 6 | 有效 MCP 令牌调用 Web 专属 operation | 有效令牌 | 403 `CHANNEL_FORBIDDEN` | 待 `/to-spec` | Unverified |
| A3 | ticket 48 Q19 | Web 调用 MCP 专属 operation（如 `replaceDraft`） | Web 会话 | 403 `CHANNEL_FORBIDDEN`；后端实际校验渠道 | 待 `/to-spec` | Unverified |
| A4 | ticket 48 Q10；ADR 0008 | Host、Origin、`Sec-Fetch-Site`、CSRF 不符 | 任意 operation | 403 `REQUEST_REJECTED`；健康检查 `Host` 错误同样 403 | 待 `/to-spec` | Unverified |
| A5 | ticket 20 第二轮 Q9 | Web 与 MCP 共用的 operation 由任一渠道调用 | 合法请求 | 不返回 `CHANNEL_FORBIDDEN`；字段级渠道不符返回 400 `VALIDATION_FAILED` | 待 `/to-spec` | Unverified |
| A6 | ticket 49 第一轮 Q4 | MCP 工具输入 schema | 生成 MCP 适配 | 不暴露 `previewBasis`；`aiNote`、`supersedesPendingChangeId` 只限 MCP，Web 提交被拒 | 待 `/to-spec` | Unverified |

## B. 幂等、版本与草稿

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| B1 | ticket 48 必测 1 | 拒绝草稿 A 后创建版本号相同的草稿 B，再提交针对 A 的草稿写入 | A 已拒绝，B 为活动草稿 | 409 `DRAFT_CHANGED`，`requestedDraftId` 为 A、`currentDraftId` 为 B，B 不变 | 待 `/to-spec` | Unverified |
| B2 | ticket 48 必测 3 | 永久删除同键重放；普通写入的资源被永久删除后同键重放 | 已执行的请求 | 永久删除重放返回原 200；普通写入重放返回 410；认证与渠道校验后先识别重放，再校验存在性 | 待 `/to-spec` | Unverified |
| B3 | ticket 48 Q21；`dayplan-execution-dayreview.md` 待对账 3 | `listDraftRevisions` 在大量自动保存修订下的响应 | 一份草稿有大量 Web 修订 | 实测响应大小与 MCP 上下文消耗，不静默截断修订；超出可接受范围时走契约变更流程 | 待 `/to-spec` | Unverified |
| B4 | ticket 20 第一轮 Q2 | 生活计划项名称的历史一致性 | 已发布含 `LIFE` 项的计划，之后修改作息活动名 | 历史版本与当前版本的 `title` 不随作息变化；只调整时间不改名；更换活动标签或重新生成时重新确定名称；生成时没有作息活动名时用标签名 | 待 `/to-spec` | Unverified |

## C. 计时、执行与组合动作

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| C1 | ticket 48 必测 2 | 停止并开始：`stopRunningSegmentId` 与实际运行中的计时不符，或新计时校验失败 | 有运行中的计时 | 整体回滚，旧计时仍在运行 | 待 `/to-spec` | Unverified |
| C2 | ticket 48 必测 4 | 快捷反馈互斥切换：被替换项的版本已变化或已作废 | 已有互斥类快捷反馈 | 整体回滚 | 待 `/to-spec` | Unverified |
| C3 | ticket 48 必测 5 | 标为已完成并确认任务完成，任务完成失败 | 计时运行中 | 执行状态与计时都回滚 | 待 `/to-spec` | Unverified |

## D. 预览依据与待确认变更

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| D1 | ticket 20 第一轮 Q3；ticket 49 结案后修正 | 无关事实变化：确认目标完成前，列出的某个待办任务改了预计耗时 | 已取得完成预览 | 确认成功，不返回 `PREVIEW_OUTDATED` | 待 `/to-spec` | Unverified |
| D2 | 同上 | 相关事实变化：同一待办任务被完成或取消 | 已取得完成预览 | 409 `PREVIEW_OUTDATED` | 待 `/to-spec` | Unverified |
| D3 | 同上 | 影响范围变化：预览之后新增一个受影响对象（如新的待办任务归属该目标） | 已取得预览 | 409 `PREVIEW_OUTDATED` | 待 `/to-spec` | Unverified |
| D4 | 同上 | 直接写入对象的版本变化：预览之后目标本身被修改 | 已取得预览 | 409 `PREVIEW_OUTDATED` | 待 `/to-spec` | Unverified |
| D5 | ticket 49 必测 1 | 确认待确认变更时预览依据不一致 | 提议 `PENDING` | 同一事务写入 `INVALIDATED`、原因、审计与幂等记录，返回 200；同键重放返回同一结果，不再写入 | 待 `/to-spec` | Unverified |
| D6 | ticket 49 必测 2 | 目标已暂停时确认阶段切换 | 提议 `PENDING`，目标已暂停 | 409 `GOAL_STATUS_CONFLICT`，提议仍为 `PENDING`，没有部分写入；目标恢复后可确认 | 待 `/to-spec` | Unverified |
| D7 | ticket 49 必测 3 | 延期与改名同时提交 | 里程碑存在 | 422 `POSTPONE_NOT_COMBINABLE`，名称不变、不生成提议 | 待 `/to-spec` | Unverified |
| D8 | ticket 49 结案后修正（取消） | 取消有待确认延期变更的目标 | 目标名下有 `PENDING` 提议 | 提议为 `INVALIDATED` 且有原因，`pendingGoalChangeCount` 减少，之后可预览永久删除；任一步失败时变更状态一并回滚 | 待 `/to-spec` | Unverified |
| D9 | ticket 50 必测 5；ticket 20 第二轮 Q8 | 新建长期规则 | MCP 调用 `createRule` 不带日期区间 | 只生成 `RULE_CREATE` 提议，确认前 `listRules?date=` 不返回它，`pendingRuleChangeCount` 计入该提议；确认后创建规则并写入 `target_id` | 待 `/to-spec` | Unverified |
| D10 | ticket 49 第二轮 Q16 | 确认结果为 `INVALIDATED` | 提议已失效 | 前端按 `PendingChangeVO.status` 显示失效，不提示「确认成功」 | 待 `/to-spec` | Unverified |

## E. 目标、任务与跨模块事务

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| E1 | ticket 49 必测 4 | 带归属的根任务设置父任务 | 根任务有归属 | 没有 `clearOwnAttributions` 时 422；带上时原子完成，历史执行归属不变；中途失败整体回滚 | 待 `/to-spec` | Unverified |
| E2 | ticket 49 必测 5 | 目标永久删除 | 目标有任务与规则 | 任务保留并解除归属，失去全部目标的规则自动停用，任一步失败整体回滚 | 待 `/to-spec` | Unverified |
| E3 | ticket 49 必测 6 | 撤销任务完成 | 任务已完成、有复习序列与成果证明引用 | 复习序列作废，引用该任务的成果证明变为无效，里程碑状态不变 | 待 `/to-spec` | Unverified |
| E4 | ticket 49 必测 7、第二轮 Q24 | 真实 Spring 容器启动 | 全部模块装配 | Bean 依赖图无环；跨模块事务回滚：目标删除、待确认变更确认、任务完成开启复习序列、撤销任务完成、execution 组合完成 | 待 `/to-spec` | Unverified |
| E5 | ticket 49 第二轮 Q20 | 长期任务的执行历史 | 大量执行记录 | 实测 `getTaskDetail`、`listTaskExecutionHistory` 的响应大小、查询性能与 MCP 上下文消耗 | 待 `/to-spec` | Unverified |

## F. 作息、规则与复习

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| F1 | ticket 50 必测 1 | 待生效周模板存在时另一标签页再保存；或跨过日界后再保存 | 有待生效版本 | 409 `WEEK_TEMPLATE_CHANGED`，已生效版本不变 | 待 `/to-spec` | Unverified |
| F2 | ticket 50 必测 2；ADR 0001 | 覆盖校验 | 日界 02:00、06:00 与 DST 切换日 | 结果符合 ADR 0001 | 待 `/to-spec` | Unverified |
| F3 | ticket 50 必测 3 | 第 3 轮承载记录早于到期日或早于第 2 轮完成日期 | 复习序列进行中 | 被拒；同键重放返回原 201，不重复推进 | 待 `/to-spec` | Unverified |
| F4 | ticket 50 必测 4 | 撤销达标 | 序列分别为已结束、已暂停、已作废 | 已结束撤销第 5 轮后为进行中；已暂停仍为已暂停；已作废被拒 | 待 `/to-spec` | Unverified |
| F5 | ticket 50 必测 6 | 停用活动标签 | 标签只被历史计划引用；或被待生效模板引用 | 前者可停用；后者 409 | 待 `/to-spec` | Unverified |
| F6 | ticket 50 第一轮；ticket 54 G16 | 作息页三项保存部分成功 | 周模板保存失败、作息设置成功 | 前端按对象分别显示结果 | 待 `/to-spec` | Unverified |
| F7 | ticket 50 验证 Unverified 项 | 31 天有效作息的计算耗时；`confirmReviewPass` 并发与幂等；`TaskCompletionParticipant` 在 task 事务内开启和作废序列 | 真实数据 | 实测通过 | 待 `/to-spec` | Unverified |

## G. 统计与变更历史

ticket 51 补充四提到的「第二轮清单 I」无法追溯（ticket 51 及其 git 历史中都没有原文），停止使用该引用。本组的验收基线为可定位的条款：ticket 51 第二轮 Q15–Q23、补充一至补充四与第三轮。这不表示那份未知清单已被逐项核对覆盖（ticket 20 Q13）。

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| G1 | ticket 51 第三轮必测 1–5；`stats-audit.md`「验收用例」 | 不完整周期、完整周期无记录、非法参数、删除目标清空规则范围 | 见来源 | 见来源逐条 | 待 `/to-spec` | Unverified |
| G2 | ticket 51 补充四 | 同耗时不同时段都计入；一个时段归属三个目标全局只计一次；有计划但筛选为空与无正式计划的区别；复习达标确认与撤销的历史；恢复规则后 `CURRENT` 变化；最新条目为提议时 `CURRENT` 指向生效版本；作息例外删后重建历史不混淆；永久删除后历史不泄露；同一 operation 多数据源不重复 | 见来源 | 见来源逐条 | 待 `/to-spec` | Unverified |
| G4 | ticket 51 第三轮第 6 条 | 真实数据量下的统计查询、变更历史分页、索引使用与查询性能；`pending_change.resolved_operation_id` 是否加索引 | 真实数据量 | 实测后决定 | 待 `/to-spec` | Unverified |
| G5 | ticket 20 Comments（ticket 51） | `FieldValue` 的 `type` 与字段块一致；`HistoryField` 与 `FieldValueType` 对应表 | 契约验收测试 | 全部字段一致 | 待 `/to-spec` | Unverified |
| G6 | ticket 20 第二轮 Q10 | 不写变更历史的写入（`saveWeekTemplate`、`updateBusinessDaySettings`、`updateSnapshotSettings`、`useExistingPlanningSpace`） | 执行这些写入 | `listEntityHistory` 中没有对应条目；其余写入都能映射到 `HistoryOperationType` | 待 `/to-spec` | Unverified |

## H. 初始化、设置、快照与 AI 集成

| 编号 | 来源 | 场景 | 前置条件 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|---|
| H1 | ticket 52 必测 1–20 | 并发初始化、中断恢复、目录只读检查、已初始化拒绝、待生效日界变更、预览过期、快照失效并存与生成互斥、残留与移除、启动方式切换、AI 安装冲突、健康检查、数据库升级与临时备份 | 见来源逐条 | 见来源逐条 | 待 `/to-spec` | Unverified |
| H2 | ticket 52 第一轮 Q6 | 永久删除后的快照刷新流程（事务外生成、失败不回滚删除、串行化、`invalidation_seq`、启动恢复、重放不重复删除） | 有快照文件 | 见来源 | 待 `/to-spec` | Unverified |
| H3 | ticket 52 第三轮 | 快照刷新触发清单以 `schema.md` `snapshot_state` 对照表为唯一来源 | 新增永久删除 operation | 同步该表 | 待 `/to-spec` | Unverified |

## I. 数据库与运行时（来源中整体标为 Unverified 的项）

| 编号 | 来源 | 场景 | 预期结果 | 切片 | 状态 |
|---|---|---|---|---|---|
| I1 | ticket 14 Answer「Unverified（实现切片验收项）」 | 全部 Service 与 Mapper 逻辑；递归 CTE 在 Spring `IMMEDIATE` 事务中的原子性、并发与回滚；触发器与部分唯一索引违例的业务错误映射等 | 逐项通过 | 待 `/to-spec` | Unverified |
| I2 | ticket 13 第二轮、第六轮 Q34 的 Unverified 项 | MSW 3 兼容、`codex mcp add` 冲突检测与幂等、递归 CTE 经 MyBatis XML 的同事务执行等 | 逐项通过 | 待 `/to-spec` | Unverified |
| I3 | ticket 47「实现必须携带的配置」 | 生成器、Jackson、异常处理、Orval、Codex 配置 | 实现携带全部配置 | 待 `/to-spec` | Unverified |
