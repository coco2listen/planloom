# S2 验收对账

对照[实现阶段验收清单](../planloom-clarify/assets/implementation-acceptance.md)的切片列。覆盖标注 S2 或跨业务片的 45 行，并补记 A1、A4、G6 的公共验证。箭头后续切片的验证单独记录。**Verified** 对应该行列出的 S2 可观察结果，**Failed** 表示实测未达门槛，**Unverified** 表示尚无满足条件的产品入口、数据或取证。完整场景及合同口径见 [实施票](issues/)和 [API 覆盖记录](../planloom-clarify/assets/api-coverage/)。行文指名的 JSON 均可在 [Playwright 期望快照](../../web/tests/expected/)中定位。隔离 SQLite 的只读取证仅补充公开响应未声明的物化和修订字段，DDL 与独立 SQL 探针只作参考。

## 打包主链与门禁

本轮以集成提交 `c8167525` 的产品代码构建 JAR，并运行含 19 号票新增验收的测试。上一轮 `792f5fed` 产品代码的日志仍保留。

- **Verified** · [S2 打包主链](../../web/tests/s2-journey.spec.ts)和[期望快照](../../web/tests/expected/s2-packaged-journey.json)。同一独立 `PLANLOOM_HOME` 的 JAR 进程从未初始化走到已初始化，健康检查的 PID 与子进程相同，规划空间位置、数据库位置及应用目录均归同一隔离实例。MCP Bearer 创建目标、阶段、里程碑、父子任务并提交阶段切换。用户在 Web 将提议由 `PENDING` 确认到 `APPLIED`，徽标由 1 消失，再在次日草稿新增任务并发布第 1 版。时钟推进后以浏览器开启计时并组合完成。任务与执行记录均完成，计时停止，当次有效投入 900 秒，子任务仍为 `TODO`。任务详情显示进行中的复习序列，五轮间隔为 1、3、7、14、30 天。目标为 1 / 2 项已完成。规则与决策页分别读回当日生效的临时规则和已确认的决策结论。所有动作走实际 HTTP 或浏览器，取证直接来自 JAR 响应和渲染页面。
- **Verified** · [认证及渠道快照](../../web/tests/expected/operation-channel-matrix.json)。独立手写清单有 58 条 S1 独占行及 79 条 S2 行，其中 S2 行含 S1 清单既有但在 S2 扩展的入口。S2 含 42 个 Web 专属、24 个共享和 13 个 MCP 专属入口，各 79 条无效 Bearer、错误 Host、错误 Origin、跨站 Fetch Metadata，以及 158 个合法凭据的 Web/MCP 渠道组合均符合预期。未初始化探针观察允许渠道抵达初始化门槛，各票用初始化实例验证实际业务读写与共享 DTO 的字段防护。另以冻结契约静态核对 79 / 79 个路由及渠道。运行时和测试均独立于 YAML。
- **Verified** · JDK 25 `clean verify` 通过 28 项测试、Spotless 和 p3c。Web 构建通过。Vitest 通过 1 项。契约静态和负例门禁通过。真实 JAR 常规 Playwright 通过 88 项。构建日志在本次工作目录上一级的 `19-final-maven.log`、`19-final-build.log`、`19-final-vitest.log`、`19-final-contract.log` 和 `19-final-full.log`。
- **Failed** · 严格视觉使用 1440×900 和 1366×768、macOS 27.2.1、Playwright 1.65.1 / Chromium Headless 159.0.8154.6、DPR 1、`zh-CN`、`Asia/Shanghai`。全部含 `PLANLOOM_ENFORCE_FORMAL_VISUAL` 的文件与目标空态、待确认卡回归合跑，35 条中 26 条通过，9 条失败。失败含 S1 已有的作息默认画板差异一条。具体像素、未实现的混合状态和已通过的子场景见下表。阈值及失败项的期望快照保持原值。13 的布局校正只更新 `goals-visual.json` 的实际侧栏几何，空态对照和双视口零溢出期望保持。日志和画面、差异图、像素计数保留在本次工作目录上一级的 `19-final-strict.log` 和 `19-final-strict/`。

## 清单逐项核对

| 清单 | S2 状态 | 主入口及可观察结果 |
|---|---|---|
| A1 | Verified | 打包 HTTP。79 条 S2 operation 均为 401 `MCP_TOKEN_INVALID`，带 `WWW-Authenticate: Bearer`。MCP `isError` 转换交 S4。 |
| A2 | Verified | 打包 HTTP。真实 Bearer 对全部 S2 Web 专属方法返回 403 `CHANNEL_FORBIDDEN`。 |
| A3 | Verified | 打包 HTTP。同源 Web 对全部 S2 MCP 专属方法返回 403 `CHANNEL_FORBIDDEN`。 |
| A4 | Verified | 打包 HTTP。79 条 S2 operation 的错误 Host、错误 Origin、跨站 Fetch Metadata 各自被拒绝。各票另验已初始化 Web 写入的缺 CSRF 和跨站拒绝，健康检查例外由 S1 的 `request-protection.json` 验证。 |
| A5 | Verified | 打包 HTTP。共享方法两个合法渠道均通过渠道层，`goal-edit-http.json`、`goal-lifecycle-channel.json`、`task-detail-status.json`、`rule-channels.json` 分别记录共享入口的业务结果及越权字段、显式 null 的 400。MCP 读模型专属动作裁剪见 01、03、06 等票。 |
| A6 | Verified · S2；Unverified · S4 | 打包 HTTP。Web 提交 `aiNote` 或 `supersedesPendingChangeId`、MCP 提交 `previewBasis` 均按渠道拒绝。MCP 工具 schema 与真实适配待 S4。证据见 `goal-edit-http.json`、`goal-lifecycle-channel.json`、`rule-channels.json`。 |
| B2 | Verified | 打包 HTTP。阶段、里程碑删除同键 200，无重复删除。普通写入与清理主目标提议的写入重放 410。快照类删除待 S5。见 `goal-deletion.json`。 |
| C2 | Verified | 打包 HTTP。被替换反馈版本已变、已作废分别返回 409 `VERSION_CONFLICT`、`RECORD_VOIDED`。后续读取仍为故障前的反馈和版本。见 `task-feedback-switch.json`。 |
| C3 | Verified | 打包 HTTP。运行中计时与执行状态在组合失败时原样保留，成功时同时提交计时结束、执行和任务完成。单独完成执行保留任务待办。见 `task-completion-combo.json`。 |
| D1 | Verified | 打包 HTTP。相关任务只改预计耗时，原目标完成预览仍可用。见 `goal-completion-http.json`。 |
| D2 | Verified | 打包 HTTP。已完成和已取消的任务均使原目标预览返回 409 `PREVIEW_OUTDATED`。见 `goal-completion-http.json`。 |
| D3 | Verified | 打包 HTTP。关联任务新增和移除使影响范围变化，确认均返回 409，目标保持原状态。永久删除相关边界待 S5。见 `goal-completion-http.json`。 |
| D4 | Verified | 打包 HTTP。目标直接版本变化使预览过期，确认返回 409。见 `goal-completion-http.json`。 |
| D5 | Verified | 打包 HTTP。过期确认 200 写入 `INVALIDATED`、原因、操作和幂等记录。同键返回相同结果，无新修订。MockMvc 在确认中途注入故障，相关结果一起回滚。见 `pending-change-http.json` 和 `GoalTransactionTest.pendingConfirmationRollsBackRouteRevisionsAndResolutionTogether`。 |
| D6 | Verified | 打包 HTTP。Web 暂停目标后确认阶段切换返回 409 `GOAL_STATUS_CONFLICT`，提议仍为 `PENDING`。正式恢复后同意实际切换。见 `goal-lifecycle-http.json`。 |
| D7 | Verified | 打包 HTTP。改名与延期混合返回 422 `POSTPONE_NOT_COMBINABLE`，名称及提议数保持。见 `pending-change-http.json`。 |
| D8 | Verified · S2；Unverified · S5 | 打包 HTTP。取消目标或里程碑时相关提议失效并说明原因，目标徽标减少。整笔故障回滚见 `GoalTransactionTest.cancellingGoalRollsBackStatusRevisionAndPendingInvalidationTogether`。目标永久删除预览待 S5。 |
| D9 | Verified | 打包 HTTP。长期规则 202，待确认前排除于规划结果且计入导航。Web 确认后规则及提议的真实主目标 ID 读回。临时规则 201，匹配含首尾日期并去重。真实 Codex 规划待 S4。见 `rule-create.json`。 |
| D10 | Verified | Playwright。实际 200 `INVALIDATED` 显示失效原因且无成功 Toast，待确认徽标清空；有效确认显示成功。见 `pending-change-browser.json`、`rules-browser-invalidated.json`。 |
| E1 | Verified | 打包 HTTP 与同库最小取证。缺 `clearOwnAttributions` 返回 422。显式移动后整棵子树统一切换并保留旧区间时段。故障后旧状态、关系、版本与修订均保持。见 `task-current-attribution.json`、`task-historical-attribution.json` 和 `TaskTransactionTest.movingAttributedRootRollsBackAllWritesAfterRecordingRevisions`。 |
| E3 | Verified | 打包 HTTP。撤销完成后任务待办、序列 `VOIDED`、引用证明 `TASK_NOT_COMPLETED`，已达成里程碑状态保留。后续序列与历史读取待 S3。见 `task-completion-http.json`、`outcome-evidence-http.json`。 |
| E4 | Verified · S2；Unverified · S5 | 真实 Spring 打包 JAR 从健康检查和 Flyway 初始化到实际确认、开启序列、组合完成与撤销。生产配置未开启循环依赖。受控故障证明来自 MockMvc 正式 Flyway 与真实 SQLite 的 `GoalTransactionTest` 和 `ExecutionContractTest.completionAndRollbackKeepRepetitionAndExecutionInOneImmediateTransaction`。任务、执行、计时和序列在一个 `IMMEDIATE` 连接，无重复 `BEGIN`，失败后原键可重试。打包 HTTP 的业务冲突也保留原状态。完整产品 Bean 图与目标永久删除待 S5。 |
| E5 | Verified · 近期聚合；Unverified · 完整历史与真实 MCP 上下文 | 打包 HTTP。9 个有事实日期仅返回最新 7 个，含子任务累计 6,600 秒及记录形状，Playwright 附件实测 HTTP 200，响应 6,831 字节。评审回归在 1 与 24 条执行事实时各记录 25 次查询，在一个只读连接内。完整分页与大数据量性能待 S3，MCP 上下文待 S4。见 `task-execution-facts.json`、`TaskTransactionTest.executionDetailReadsInOneSnapshotAtDifferentVolumes`。 |
| F6 | Verified · 交互；Failed · 全正文视觉 | Playwright 中周模板及作息设置成功、复习间隔失败，保留失败输入，只重试间隔。结果区域 3,404 / 3,404 像素，完整正文 15,381 / 13,089，双视口横向溢出为 0。两对象部分保存沿用 S1 快照。见 `schedule-partial-repetition-save.json`、`schedule-partial-repetition-visual.json`。 |
| F7 | Verified | 正式 Spring/SQLite 故障注入。序列开启和作废在 task 写事务执行；同一个 `IMMEDIATE` 连接，无重复 `BEGIN`。MCP 达标并发和幂等交 S3。见 E4。 |
| G1 | Verified · 恢复回读；Unverified · 真实删除触发及历史 | 票 16 在隔离 SQLite 准备合法的 `GOAL_SCOPE_EMPTIED` 状态，以真实 HTTP 验证未重新选择目标拒绝恢复，以及指定目标后恢复。实际目标永久删除触发待 S5，历史标签待 S3。见 `rule-empty-scope.json`、`rule-lifecycle.json`。 |
| G2 | Verified · 当前写入及目标详情；Unverified · 全局统计和跨片历史 | 一个时段通过真实 HTTP 物化为三个目标且目标键各出现一次。全局统计去重待 S3。规则恢复产生有效范围修订，后续提议不会替换当前有效写入，`CURRENT` 历史标签待 S3。阶段/里程碑删除后的目标详情近期历史和提议引用匿名，跨片历史隐私待 S3。见 `task-historical-attribution.json`、`rule-lifecycle.json`、`goal-deletion.json`。 |
| G6 | Verified · 样例审计写入；Unverified · 跨模块读取 | 打包 HTTP 与同库最小取证记录目标、任务、提议、规则、决策、执行与归属的代表性审计和修订。全 operation 与 `HistoryOperationType` 的跨模块读取对账待 S3。 |
| H3 | Unverified | 打包 HTTP 已观察 `TASK` 发布、新增和调整的正式计划版本，见 `formal-task-http.json`。HTML 快照刷新和触发顺序按 schema 对照表交 S5 联验。 |
| I1 | Verified · 已取证子场景；Unverified · 全量约束错误翻译 | 图约束、有效路径、实际依赖、`TASK` 草稿和发布、归属区间与更正、状态转换、字段冲突、提议、阶段和里程碑删除均有正式入口快照，见 01–09、14–18。图与并发取证见 I2/J7。SQLite 约束到 Problem 的全量强制故障矩阵未取证，见 J5。 |
| I2 | Verified | MockMvc、正式 Flyway、真实 SQLite 与生产 XML。阶段前驱、任务父子、任务依赖、决策依赖的递归 CTE 和写入共享同一事务连接。并发取证见 `GoalTransactionTest`、`TaskTransactionTest` 和 `DecisionTransactionTest`。 |
| J2 | Verified | 打包 HTTP。发布前重新计算最新任务状态与真实前置完成。暂停/取消后不生成计划，正式完成前置后解除冲突。见 `published-task-http.json`、`draft-task-http.json`。`REVIEW` 待 S3。 |
| J3 | Verified · 任务执行与归属；Unverified · 统计和跨片历史 | 打包 HTTP 及同库取证。实际时段、关联活动和子任务派生开始及累计，跨日开始时刻物化归属，作废恢复保持归属。见 `task-execution-facts.json`、`task-historical-attribution.json`。去重与历史统计读回待 S3。 |
| J5 | Verified · 四类实测因果；Unverified · 完整故障矩阵 | 打包 HTTP 通过生产 DDL 分别触发归属区间重叠、待确认主目标唯一索引、阶段自环 CHECK 和无法归类的外键，实际得到 422 `ATTRIBUTION_INVALID`、409 `PENDING_CHANGE_EXISTS`、422 `GRAPH_INVALID` 和 500 `INTERNAL_ERROR`。同一目标的值与版本在事务回滚后保持原值。见 `s2-constraint-problems.json`。其余底层约束尚无逐条强制故障矩阵。 |
| J7 | Verified | 四种图的递归校验、批量失败、并发边及具体状态错误见 I1、I2。普通阶段创建只能加新节点，模拟竞态采用同一生产 Mapper/Service seam；实际可加阶段先后边的路线 proposal 由 05 验证。跨目标依赖的实际 HTTP 并发由 `updateTask` 验证。 |
| J8 | Verified | 打包 HTTP。前置实际完成才解除，已取消有专门标记。发布重新读任务状态，PATCH 越权字段及延期组合按合同拒绝。见 `draft-task-http.json`、`published-task-http.json`、`goal-edit-route-http.json`、`task-detail-status.json`、`rule-channels.json`。 |
| J9 | Verified | 打包 HTTP、实际 Web 预览与同库最小取证。区间切换、历史物化、更正到已有目标或空归属、后续补录、旧计划保持、失效与顺序均有期望。见 `task-historical-attribution.json`、`task-attribution-correction.json`、`task-attribution-correction-browser.json`。统计待 S3。 |
| J10 | Verified | 打包 HTTP、实际 Web 预览与 MockMvc 回滚。阶段或里程碑残留有限匹配，过期须重预览，删除按引用阻断并清除结构化修订。匿名占位与资源不存在分开表示。见 `goal-deletion.json`、`goal-deletion-browser.json`。 |
| J11 | Verified · 目标、任务和规则批读 | MockMvc 中，2／24 个阶段的目标详情各 23 次查询，1／25 条任务关系的详情各 20 次查询，1／24 条任务执行事实的详情各 25 次查询，1／24 条按日期及目标匹配的规则各 8 次查询。各请求均在同一 `DEFERRED/false/true` 只读连接内观察。目标详情跨边界的业务日期取样、输出及关联规模见 `GoalTransactionTest`，执行事实见 `TaskTransactionTest`。 |
| J12 | Verified | 打包 HTTP。目标和任务依据复核直接版本与实质影响，忽略无关预计耗时；规则范围/启停及提议复验见对应 HTTP 快照。确认在真实写事务内，预览写前后审计和版本保持。见 D1–D6、`task-completion-combo.json`、`rule-proposal-revalidation.json`。 |
| J13 | Verified · 字段版本与冲突；Unverified · 跨片历史聚合 | 两渠道共享版本，横跨目标、任务、规则和决策的互不相涉写入可合并，同字段冲突返回双方值与来源。删后重放见 B2。冻结历史聚合及去重待 S3。见 `goal-edit-http.json`、`task-detail-status.json`、`rule-lifecycle.json`、`decisions-fields.json`。 |
| J14 | Verified | 打包 HTTP 与 Playwright 核对动作可用性、阻断原因与写入重查。浏览器覆盖目标/规则审核回读、跨业务日规则状态更新、外部计时开始和停止后保留任务筛选、组合完成后任务和目标回读。见 `pending-change-browser.json`、`rules-day-refresh.json`、`task-timer-refresh.json`、`s2-packaged-journey.json`。 |
| J15 | Verified · S2 | 手写 DTO/VO 和唯一 `Result<T>`，真实 200/201/202 与 Problem；字段限制、非法空值和渠道拒绝可观察。Redocly、反向夹具、契约静态校验通过。历史生成器措辞按 ADR 0014，MCP 适配结果待 S4。 |
| J16 | Verified · 构建和局部结构；Unverified · 全量审查 | Web/JVM 构建、Spotless、p3c、分离的 Vitest/Playwright、JAR 启动及 `git diff --check` 通过。S2 范围为手写业务模块与冻结契约分离。集成分支两轴审查另有工作记录，全量 S5 容器不在本次。 |
| J17 | Failed · 视觉；Verified · 双视口溢出；Unverified · 混合 REVIEW 画板 | 见下方逐画板结果。严格视觉存在实测超门槛；涉及尚未交付的 `REVIEW` 项和跨片状态，保持未验证。 |
| J18 | Verified · 已有交互；Unverified · 逐变体动效与全量侧栏 | 打包 Playwright 核对目标、任务、规则及日计划的回焦、防重复、未保存输入、选中项与返回位置，目标和任务详情在两个视口以 100 px 滚轮步长取证。短栏吸顶，在页面中部展开后长栏吸底、反向移动并吸顶，边界、连续性和溢出检查通过。见 `goals-visual.json`、`task-detail-browser.json`。全部新增浮层动效时长与逐变体边界留待后续联验。 |
| J20 | Verified | 打包 Playwright。新提议单独显示，既有规则提议就地显示，`INVALIDATED` 报真实结果。见 `rules-browser.json`、`rules-browser-scope.json`、`rules-browser-invalidated.json`。标签已有 S1 证据，统计交 S3。 |
| J29 | Unverified · HTML 快照 | S2 已通过正式 `TASK` 发布与修改。单文件生成、窗口、转义、离线渲染及隐私开关均需要 S5 正式快照入口。见 J2、H3。 |

## 画板和视觉残余

数值顺序为 1440×900 / 1366×768，均为 Chromium 对应验收区域的不同像素数。目标、任务、规则与计划回归保留横向溢出 `0` 的快照。原生 [OpenPencil 文件](../../docs/design/frontend/planloom.fig) 与各票 API 覆盖记录给出节点、Components 和比较区域。

| 画板或组件 | 状态 | 实测结果及比对条件 |
|---|---|---|
| 目标列表空态、目标详情空态 | Verified | 目标列表 3,556 / 3,556，详情 6,529 / 6,529，均低于 7,000。原有空态和几何快照见 `goals-visual.json`。 |
| 目标详情的成果证明、待确认卡与阶段/里程碑删除 | Verified · 已测区域 | 成果证明记录 4,569 / 4,570、撤回 4,508 / 4,532、失效 3,370 / 3,370。待确认卡各状态通过对应区域快照。阶段删除拒绝 5,144 / 5,135，里程碑删除预览 6,804 / 6,805。 |
| 目标详情生命周期、暂停过期、取消 | Failed | 暂停 73,890 / 66,841、过期 78,163 / 67,693、取消 85,292 / 110,427。交互、重新预览与回焦在普通快照中通过。 |
| 目标详情完成、过期与已完成 | Failed | 普通目标详情 71,328 / 62,527，完成确认 74,238 / 62,509，待办展开 74,222 / 63,162，已完成 57,353 / 43,064，夹具的历史投入也与画板有差异。 |
| 任务列表 | Failed · 1440；Verified · 1366 | 7,824 / 6,730，宽屏超出 824。原样重拍差 0，1 px 平移达 31,110 / 26,826。保留两个视口均预期通过的严格门槛。 |
| 任务详情默认、历史归属 | Failed | 详情 20,579 / 13,653。更正弹窗 55,545 / 45,146，宽屏提议和失效分别为 49,436、48,937。 |
| 规则页 | Failed · 规则；Verified · 决策区域 | 规则 9,092 / 8,224，决策 6,779 / 6,779。票 16 的 DPR 2 缩放诊断测得 1,714 / 1,682，正式门禁仍为 DPR 1。 |
| 日计划组合完成弹窗 | Verified | 4,343 / 4,343，向右平移 4 px 的对照均为 19,445。 |
| 无作息的 TASK 草稿 | Verified | 同日期、同两项 TASK 的导航下正文 5,822 / 5,794。日计划与草稿的完整混合 `REVIEW` 画板待 S3。 |
| 含 TASK 的正式日计划 | Failed · 现有严格比较；Unverified · 完全同数据比较 | 63,787 / 60,245。既有测试对未来日正式画板同日期、五个 TASK 和相同选中项比较，参考还包含 `REVIEW` 项及未配齐的备注/反馈。保留失败快照和门槛，完整比较待 S3 及对应真实数据。任务导航返回日期、选中项、滚动的普通快照通过。 |
| 作息三项保存部分成功 | Failed · 全正文；Verified · 保存结果区 | 见 F6。另有 S1 默认作息画板已知严格失败，在本次复跑为 18,305 / 18,124。 |

## 合同及工作状态

- 普通阶段 PATCH 多传阶段关系或状态为 400。`ROUTE_CHANGE_REQUIRED` 对已声明的路线受保护字段给出 422。阶段先后边按删除矩阵清理，约束引用才阻断。删除预览以 `deletable`、`blockers`、`removedPrecedences` 为准，业务错误用 `deletionBlockers`。
- 任务归档适用已完成和已取消；组合完成任务版本冲突是 `TASK_CHANGED`，执行版本冲突是 `VERSION_CONFLICT`，缺少必填依据是 400，格式合法但过期为 `PREVIEW_OUTDATED`。上游票正文的措辞与快照差异保留在 11 的 Comments。
- 作息读取只声明间隔和版本，来源见真实版本冲突响应。当前任务关系变更限 MCP，Web 只读；历史更正的同一路由按渠道执行或提议。逐时段物化目标的公开读回及跨片历史待后续切片。
- 目标与任务永久删除、HTML 快照、完整产品 Bean 图归 S5，`REVIEW`、复盘、任务执行历史分页、去重统计与规则历史 `CURRENT` 归 S3，MCP 工具发现与实际 Codex 归 S4。已通过普通业务验收和发布门禁的严格结果以各自记录为准。

## 评审修复与证据

| 评审发现 | 状态与验证 |
|---|---|
| 规格 · 任务同字段版本冲突 | **Verified**。打包 JAR 中，MCP 同时修改两个字段后，Web 保留两份草稿值，按字段分别保留本页和当前值，以新基准提交已检查字段，原有不冲突字段完整合并。见 `task-detail-conflict.json`。 |
| 规格 · 阶段切换审核的退出条件 | **Verified**。目标详情的当前条件和成果证明直接进入审核卡。用真实 Web 请求修改和补齐证明后重验，显示新版证明，确认动作由阻断转为可用，阶段实际完成。见 `pending-phase-evidence.json`。画板检查使用 `goal-detail` 0:5979、0:8455 与已有成果证明行。 |
| 规格 · 聚合刷新 | **Verified**。规则随业务日变化重新读取，任务列表在外部计时开始和停止后更新并保留筛选，待确认审核及相关写入的成功和冲突刷新关联查询。见 J14 与既有组合完成、提议、目标及任务编辑回归。 |
| 规格 · SQLite 原因翻译 | **Verified · 评审列出的类型**。真实 DDL 触发公开 HTTP 的三类 Problem 和未知外键分支，见 J5。 |
| 规范 · 每条查询最多两张业务表 | **Verified**。PendingChange、Goal、Task、Rule 与 DayPlan 以同一事务批读键、当前实体、事实和来源，再组合响应。待确认预览按类型批量还原引用。静态检查剩余的 `DecisionMapper.linkNames` 和 `RouteDeletionMapper.previewReferences` 为互斥 MyBatis 分支，实际每条语句分别读一张和两张业务表。查询规模和连接证据见 J11。 |
| 规范 · 完成及达成日期字段修订 | **Verified**。`outcome-evidence-http.json` 记录 `achievedAt`、`completedAt` 及撤销达成后清空时间，旧值和新值精确匹配测试时钟。目标详情仍按唯一操作分组，既有历史快照通过。 |
| 规范 · 侧栏滚动 | **Verified**。按 100 px 实际滚动，两个视口各有短栏吸顶、展开后长栏吸底、反转及长栏向上吸顶。横向和侧栏内部溢出均为 0，见 J18。 |
| 规范 · 目标、阶段、里程碑常规读取 | **Verified**。主键通过 `selectById`，对应存在性和计数经类型化 BaseMapper。原有生命周期、编辑、成果证明、路线与删除回归使用正常入口。 |
| 规范 · Service 接口及实现目录 | **Verified**。`RuleService`、`GoalLifecycleService`、`PendingChangeService` 的普通入口通过接口和 `service/impl`，打包 Spring 容器与写事务回滚快照通过。 |
| 规范 · 待确认变更 Controller 注解 | **Verified**。5 个 `@Operation` 的摘要和说明与 OpenAPI 逐字核对，类级前缀为 `/api`。渠道矩阵和正式路由读取通过。 |
| 规范 · 共享状态徽标 | **Verified · 样式规则**。目标和任务列表与页头复用同一徽标，按 `status-badge.md` 的语义色调和尺寸，详情暂停使用 Warning Solid。OpenPencil 来源为 Components 0:20、目标暂停 0:5221 和任务暂停 0:6177。全页正式视觉的现存差异见上表。 |
| 规范 · 规则表单 | **Verified**。规则正文和重大变更使用 React Hook Form、模块 Zod schema 和统一 HTTP 层，正文、无效输入、范围预览、重新选目标、停用和恢复通过打包浏览器回归。设计节点为规则正文 0:5889、校验错误 0:6232、范围 0:6918、范围校验错误 0:7293。 |
| 判断项 · 阶段切换版本依据 | **Verified**。`PhaseSwitchExecutor` 和提议观察共用排除状态及归档字段的版本查询，D6 真实 HTTP 验证暂停阻断、恢复后实际确认。 |

按数据库 §4.6，普通幂等重放读取资源当前表示。规格评审已经撤回该项发现。


评审复验以产品提交 `f84d9a72` 构建 JDK 25 JAR，SHA-256 为 `1148e8b2f32bf3023e7cb66bdb4b989b5c4a46b0ce585e01a6792dae1dd8a31b`。Java `clean verify` 通过 29 项测试、Spotless 和 p3c，Web 构建、Vitest 与契约门禁通过。同一 JAR 的普通 Playwright 92 项全部通过。严格 Playwright 37 项中 28 项通过，9 项超过原定门槛，均属于前轮严格视觉失败场景。上表记录本轮像素实测，横向溢出快照均为 `0`。证据在工作目录上一级的 `review-final-normal.log`、`review-final-strict.log`、`review-final-strict/`、`review-final-verify.log`、`review-final-build.log`、`review-final-vitest.log` 和 `review-final-contract.log`。
