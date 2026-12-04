# 写入结果的业务读回

迁移范围以 #72 已合流的 V28 `220abb6f805beae94dc9a23e4b89024d2e470950` 为组合基线，对账 Spring 路由、OpenAPI、Web 调用和 stdio MCP 注册。#74 实施起点为 V27 `5773abc149f56bdb2a8b713f728630dd424aa99e`。业务规则见 [产品需求](../product/requirements.md) 和 [API 约定](../contracts/conventions.md)。

V28 有 203 项 HTTP operation，比 V27 多两项只读预览，预览合计 20 项。写入范围仍为 122 项，包括 107 项使用旧键的写入、10 项无服务端请求键的业务写入、5 项无键运行操作。另有 29 项旧回执，写入与旧回执合计 151 项。#72 扩展原有复习确认的覆盖范围，继续使用同一写入入口，并保留旧键和回执语义。V28 的 MCP 共有 70 项工具，其中 42 项写入工具和 3 项只读回执仍发送旧头，包含服务端未使用该头的 8 项新写入。#74 新增执行删除和作息模板版本两条只读 HTTP operation，并开放已有计划版本读取的 MCP 渠道，合流后共有 205 项 HTTP operation 和 73 项 MCP 工具。已发布的第三方消费者以 HTTP 契约为兼容边界。

每行记录负责迁移的批次，旧键表沿用表头的批次及末列证据索引。#75–#77 切换各自的客户端和服务调用，#78 在对账后清理使用旧键的基础设施。版本、业务唯一约束、预览、审批、原子提交、删除历史与权限继续适用。

## 处理边界

- 业务读回分别记录「目前目的已达成」「观察到不同状态或后续改动」「证据不足」。同值、相似对象或有类似历史只说明观察到的事实。没有结果也不足以判定未执行。已知不同渠道的可归因历史可说明渠道与业务事实，两个相同请求仍未必可辨。告知用户当前事实及重复、覆盖风险，保留 Web 草稿。有明确未执行证据时按原因读回并处理。未知结果停止重发，仅获得明确授权后从最新状态发起一个独立操作，沿用预览、渠道、版本、锁及审批。
- `local/src/mcp/http.ts` 的 `requestPlanloomWrite` 单次发送，区分已知未执行、业务拒绝和 `RESULT_UNVERIFIED`。`write.ts` 仍注入 UUID，若输入有 `requestId` 则覆盖；`plan.ts` 仍有 3 个只读回执工具。`sameConnection` 同时用于显式只读请求的传输重试和写失败后的只读查询保护。保留实有只读重试和同空间保护。退役旧键时保留只读重试和未决读回的连接检查。改变连接后需先核对工作空间，再消费业务事实。
- Web `lib/http.ts` 分类传输错误。若已分派并遇到 500/超时或非法响应，先按未知处理，结合具体业务契约确认哪些拒绝确实发生于写之前。现有 `useWriteReadBack` 通常在读取成功后清标记，不能据此判定目的已经达成。任务字段编辑有对所提交字段逐一匹配的反馈，MCP 的 `update_task` 有同类读回；其余入口须逐一查。旧 `useIdempotencyKey` 的同载荷缓存和 `write-with-receipt.ts` 的 + `/result` 原载荷查询需按批次处理。
- 所有批次共用 `GET /api/history/{entityType}/{entityId}` 的业务历史。支持 GOAL、TASK、RULE、ACTIVITY_TAG、SCHEDULE_EXCEPTION、REVIEW_SEQUENCE、DECISION、ITEM_COLLECTION、COLLECTION_ITEM，以及用 `current` 定位的 SCHEDULE_SETTING 和 REPETITION_SETTING。目标历史含阶段、里程碑、成果证明，任务历史含父子迁移和归属更正，详情 `recentHistory` 只是最近两条。历史有限页、永久删除清理字段内容、范围及版本域各异。已知 ID 读到 410 可说明有永久删除记录；该接口不支持用任意类型查询。
- Web 在业务请求前核对当前规划空间和进程，携带旧进程 PID 被明确拒绝时记为未分派。MCP 使用本机端口和令牌认证。自动核实前后对照原连接的端口、令牌与配置中的规划空间。旧配置没有规划空间时按仍可观察的连接字段比较。跨空间命中相同的业务日期、对象或正文没有归因价值。
- 业务操作 ID 有审计与关联价值。计划版本、作息模板版本和审批的操作 ID、归属更正、复习确认与撤销、字段修订、删除记录都应保留。与重放绑定的 HTTP `Operation-Id` 头及工具输出字段逐一检索调用端，公开业务历史中的 ID 应继续可读。预览 `previewBasis` 与旧请求指纹服务于不同的业务约束。

## #75 目标、任务与归属

| 索引 | 当前业务读回 | 证据限制与后续操作 |
| --- | --- | --- |
| G1 创建目标和任务 | `GET /api/goals`、`GET /api/tasks` 用宽筛选找候选，按可用事实读候选详情与创建历史。Web 根任务候选展示当前版本、工作范围与归属路径，打开候选后可返回原草稿。保留已知父任务、目标归属、路线路径和返回的对象 ID。 | 相同名称、内容或同一窗口新增均可能来自独立操作。无返回 ID 时缺少强归因证据。候选吻合先停并按已知目标和任务范围核对候选；无确证仍需要一次独立创建时，重新检查归属、父任务和重复风险。 |
| G2 字段、路线、阶段、里程碑 | `GET /api/goals/{goalId}` 的字段、版本、当前阶段、阶段/里程碑 ID 和版本及达成状态，加 GOAL 历史、pending 列表；任务字段见 `GET /api/tasks/{taskId}`，同时核字段的实际提交集合和版本。 | 版本变化可能是并发其他字段，字段后来变化不代表原提交失败。增设阶段／里程碑须比对完整路线和变更历史，避免重复创建。路线、切换和重大字段变更查看候选待审提议与其真实批准效果。独立新操作时取最新版本、仅带变更字段，按权限使用新预览或待审流程。 |
| G3 生命周期、完成、证据、归档 | 目标／任务详情的状态、版本、归档和已完成事实；里程碑达成、成果证明记录与撤回从目标详情/历史按 ID 查询；任务完成同时看复习序列及被更新对象。 | 当前状态可能由另一渠道达成或已逆转。归档通常要用包含归档对象的读范围。丢响应后取消原重放选择；新指令按最新状态检查撤销/恢复/完成权限、预览或重大审批。 |
| G4 归属、依赖与父任务、归属更正 | 任务详情的当前归属、父子关系、前置/后继依赖及外部等待，GOAL/TASK 历史，任务执行历史及历史更正后的目标归属／统计。Web 保存预览的受影响时段 ID，按原任务和日期范围从 `GET /api/tasks/{taskId}/attribution-corrections` 读取当前物化归属，并独立展示最近相关更正。MCP 提议可读其候选状态及历史，时段统计归属由 Web 核对。MCP `update_task` 比对所改字段、父任务、完整前置集合及明确提交的原因，并返回当前归属和版本。 | 当前目标归属不能证明过去执行已更正、或更正由本次请求完成。历史更正需核对具体所选时段/日期及目标，跨对象读回失败留待核实。新操作重作预览、保留集合版本和不可解除最后归属约束。 |
| G5 删除 | 目标删除将目标和专属任务移出当前工作并保留历史，见 `GoalDeletionServiceImpl` 和 V9 的 `deleted_at`；单独删除任务及阶段/里程碑采用相应永久删除规则。查目标/任务详情或所属目标路线、GOAL/TASK 历史的删除证据及所属对象删除条目。Web 按稳定 ID 在原规划空间读取详情和删除历史。目标详情消失时还核对预览中的共享任务、剩余归属，以及规则和决策引用。 | 路线成员消失和普通 404 只能说明查询不到。永久删除所清理的内容无须复原。普通 404 与精确对象已有删除记录的 410 分别展示。已知目标仍存在且有新授权时，重新读版本、影响、阻断与残留再确认。 |

本批 42 个此前要求旧键的写入支持默认无键。客户端提交后只凭业务读取核实，服务端继续允许带旧键的调用和两条归档兼容查询。无键写入继续保存业务操作、字段修订和删除记录。条目集合及任务备注原已接受无键，MCP 同步停止附加旧头。

Web 入口位于 `features/goal/api/{goals,lifecycle,archive,outcome-evidence,route-deletion}.ts`、`GoalEditDialog`、`useGoalTransition`、`useRouteDeletionSession`，以及 `features/task/api/{tasks,attribution-correction}.ts`、`CreateRootTaskDialog`、`TaskEditDialog`、`TaskCompletionDialog`、`TaskAttributionCorrection`、`TaskDetailPage`。MCP 写入口是 `local/src/mcp/{goal-tools,task}.ts`。动态注册 `${action}_goal`、`${action}_milestone`、`${action}_task` 在这两文件中。没有独立的合并或拆分接口。通过目标路线变更提交继续任务的局部编辑、显式取消、拆分后新增任务和关系变更。共享条目与备注的无键接口单列在后文。

## #76 日计划、执行与复习

日计划、计时、执行反馈、日期备注和复习的 Web 与 MCP 写入在 #76 切换。普通写入的旧请求头现在可选，缺省时不查写 `idempotency_record`。旧版 HTTP 回执仍要求真实旧键，匹配调用继续按原规则重放。新 MCP 没有专用计划回执工具。

连接中断时，新客户端只读取当前业务数据和既有的历史。正式计划比较同一业务日、计划项和版本中的整组变化。执行核对已知时段或承载对象，计时停止后仍可查实际起止，永久删除查保留的对象标识。多范围复习确认按任务历史的同一次操作核对所有范围。撤销按原确认操作 ID 和原覆盖组核对，另报之后重新达标的轮次和业务日。联合任务完成核对 TASK 历史中同一操作实际写入的计划项、已结束时段及所开复习序列。证据只说明观察到的状态。相符的新增项和计划外活动是候选，输入继续保留。自动核实沿稳定游标最多检查五页历史。超过范围时，可从正式计划版本或任务历史继续查阅，缺少证据仍待核实。复习间隔、追加及每日备注草稿按原空间和对象保留在当前浏览器会话，用户明确结束核实或完成新保存后清除。


| 索引 | 当前业务读回 | 证据限制与后续操作 |
| --- | --- | --- |
| D1 正式首版 | `GET /api/days/{businessDate}` 的 formalPlan、当前计划项及业务日期。Web 与 MCP `GET /api/days/{businessDate}/plan-versions`（`list_plan_versions`） 逐页读 `versionNo=1` 的完整项、来源、时间和 diff。正式首版按业务日期唯一。 | 当前版本可能已经更新，只有首版历史可描述初始内容。首版同时提供实际发生渠道和操作 ID。拿不到已知操作 ID 时依日期、项集合、时段、确认过的延后休息、工作意图和保存内容核对业务目的。若已有首版，按最新方案另提授权调整；若未读到，保留确认内容并仅在明确授权下重新判断是否可保存。 |
| D2 指定项、整天重排和 Web 单项 | 当前项按稳定 ID、计划版本和时间区间核对；计划版本含 `changes`、全量 `items` 和来源。整天重排核同一个版本中的全部增删移、已确认的延后休息和工作意图，对照当前其他渠道的变化和执行事实。 | 当前状态一致仍可能由另一渠道达到，单项命中无法证明整组成功。对照同版本的业务差异，保留执行和未触及项。新操作需用最新版本，按业务动作保留基准、组内原子性和必要预览/授权。 |
| D3 执行字段、状态、与任务同时完成 | 日计划的执行字段、独立执行版本、状态、备注、有效时段；同时完成用任务详情、TASK 历史和执行聚合辨别任务副作用。 | 当前完成状态不证明该次完成结束计时或完成对应任务。核对明确的 segment ID 和两对象事实，新写入需重新通过任务完成预览和双版本。 |
| D4 计时与执行时段 | `GET /api/app-shell`、当天聚合的 runningTimer；日计划、当天 review、任务执行历史内已停止段、时段状态与版本。开始时按承载对象和计划外/作息来源，停止时按原 segment ID 和结束时刻。 | 没有 runningTimer 也可能已经开始后结束、作废、删除。已知时段 ID 时查询具体段及日期；永久删除按 D5 查询。后续新计时检查已存在计时和重叠边界。丢补录响应避免新增疑似重复实体；新操作按当前状态、时间和权限执行。客户端需持有准确业务日期和承载对象 ID。 |
| D5 计划外、作息活动、快捷反馈、处置、备注 | 业务日期聚合、`getDayReview`、任务执行历史，按活动／反馈 ID、版本、状态、时长、备注和时段对照。作息活动按业务日及 slot 来源识别。处置意愿对照承载对象版本及变更来源。永久删除查询 `GET /api/days/{operationAffectedBusinessDate}/execution-deletions?targetType=…&targetId=…`（MCP `get_execution_deletion`）。查询覆盖活动、时段、快捷反馈及两类备注。 | 新建未知 ID 可能出现相同题名及时间。删除查询证明精确对象的已有永久删除事实，以及整个操作影响该日期的记录。返回 `operationAffectedBusinessDate`、操作 ID 和来源。同一活动的跨日连带删除中，某时段可按另一时段的实际日期找到同一次操作。时段实际日期应由仍有的执行聚合或此前读到的时段归属核对。缺少该归属证据时其日期保持未知。错 ID、日期未命中或旧行缺少操作日期均保留原请求待核实。作废、普通清空、活动与其备注分别判断。执行聚合只给当前事实，通用历史无执行活动、时段及备注类型。保留输入，加载最新数据，重新预览或明确授权一次合法修改。 |
| D6 复习轮次／序列 | `GET /api/tasks/{taskId}` 的 review 序列、各轮和版本，`GET /api/review-rounds/due` 可读候选，`GET /api/history/REVIEW_SEQUENCE/{id}` 查确认与撤销。 | 到期列表缺席可能由日期／状态过滤或后续复习引起。用序列、轮次及实际日期判断，区分只分段投入及正式达标。独立新操作按最新轮次／状态重验用户确认。学习事实的主题与实际学习日独立可读。跨日分段读取承载同一轮次的执行事实，核实正式确认时同时查询轮次及 (REVIEW_SEQUENCE) 历史。 |
| D7 休息提示音 | `BreakTimer.tsx` → `dayplan.ts:playBreakTimerChime` → `BreakTimerServiceImpl.playChime`，macOS 音响是一次性外部效果。进程内最近 128 个键的播放结果是旧缓存，没有持久业务历史可查。 | 超时不能证明没响，不能从新 GET 猜出是否出现了提示音。允许未知结果停在该次提醒，须独立的明确操作才能再次播放。#78 清进程内旧键缓存时核对同一到期事件的 Web 自发触发行为。 |

Web 计划入口为 `features/dayplan/pages/DayPlanPage.tsx`、`components/DayDialog.tsx` 及 `api/dayplan.ts`。执行分发为 `features/execution/hooks/useExecutionCommands.ts`、`components/{ExecutionDetails,UnplannedActivityDeletion}.tsx` 与 `api/execution.ts`。复习由 `TaskReviewPanel`、`review-sequences.ts` 和日视图接入。MCP 正式计划及处置意愿工具集中在 `local/src/mcp/plan.ts`。日回顾、执行删除及到期轮次是 `read-context.ts` 的只读工具。

## #77 作息、偏好、规则、决策、审批与接入

本批 21 项写入共用业务事务、公开版本和审批状态。Web 与默认 MCP 写入不携带旧键，读回调用使用 GET。带旧键的 HTTP 写入和 4 条旧回执暂时保留。`update_rule_text` 的显式旧 `requestId` 过渡入口沿用原语义。真实确认由 Web 完成。规则正文沿用普通编辑，重大规则提交继续按当前版本检查预览依据。旧键清理后需要保留业务日期设置的单调修订号，用于编辑版本与待生效配置转为实际生效时的冲突检测。

| 索引 | 当前业务读回 | 证据限制与后续操作 |
| --- | --- | --- |
| S1 作息模板、例外 | `GET /api/schedule/template-versions`（MCP `list_schedule_template_versions`）按最近保存倒序逐页读取完整版本和操作来源。可按已知 `versionId` 精确读回全部基础格、星期覆盖（含空覆盖）、保存和生效时刻、操作 ID 与来源。并看 `GET /api/schedule` 的最新模板和 `GET /api/schedule/effective` 的按日实际适用模板版本、例外与时段。例外有 `SCHEDULE_EXCEPTION` 历史。 | 同正文只构成候选。通过稳定版本 ID 区分先前保存与后来更新，当前生效日也许受例外覆盖。ADR 0017 退役的配置历史路由继续返回 404。历史比较用标签 ID，显示名称取自当前引用。仍待生效的旧版本可能随日界设置重算生效时刻，保存时刻及来源仍可独立核对。#77 在同一规划空间消费历史并切换 Web 读回，保留草稿和后续保存，基于最新版本和授权处理后续差异。 |
| S2 偏好和标签 | 作息页返回 schedule/repetition settings，设置历史用 `SCHEDULE_SETTING/current`、`REPETITION_SETTING/current`。活动标签列表按需包含停用项，按 ID、版本、类别和历史核对。 | 单个有效值不可证明哪笔设置提交，停用标签从默认列表消失也不证明删除。比较提交字段与当前差异，必要时查询历史后再经明确授权写入。 |
| S3 业务日设置 | `GET /api/settings/business-day` 返回 `current`、`lastSaved`、`version`、当前和下一业务日；现有保存结果还暴露受影响日期与生效分类。 | 当前配置可能已进入生效、被替换或取消。V8 的旧写入回执 `day_boundary_write` 保存 `outcome`、`effective_from_date` 和 `revision`，关联原操作。长期业务历史来自实际保留的 `day_boundary_setting` 和已固化业务日。用 `current.effectiveFromDate`、`lastSaved.effectiveFromDate` 和计划中的业务日时区区间区分已生效与待生效。如果旧提议被取消或替换，公开业务读取缺少该次提议的完整配置时，其提交和实际配置保持待核实。新提议须保留输入，基于当前日界、revision 与预览。 |
| S4 规则、决策 | `GET /api/rules` 包含相关范围、状态、时间和版本，按需扩展过滤到停用/过期，从 RULE 历史和 pending 查询重大操作；`GET /api/decisions` 核正文、状态、links、dependsOn 和版本，DECISION 历史。 | 新规则或新决策的类似内容只构成候选。已批准提议与目标规则效果分别读回，如规则后来改变则显示历史批准和当前结果。新指令处理已存在的提议、最新作用域和链路，重大操作沿真实 Web 确认。 |
| S5 待确认变更 | `GET /api/pending-changes` 依状态、目标和游标定位，`GET /api/pending-changes/{id}` 读状态、提议影响和解决区块，另从目标业务渠道验证最终效果。 | confirm 返回 200 仍可能是 INVALIDATED；revalidate 可以仍是 PENDING，后者可能没有独有可归因效果。根据实际状态和允许操作继续，若影响变化须重作提议/预览，保留拒绝原因及批准、业务提交原子性。MCP 对本批审批只读。读取提议的 `proposedOperationId` 和 `resolvedOperationId`，联合实体历史的 `viaPendingChange` 与目标版本；联系到提议的业务操作可以辨认，但不能从相似提议归因丢失的客户端请求。 |
| S6 无旧键的接入及运行时操作 | `GET /api/integrations` 查安装目标/配置现状，`GET /api/settings/planning-space` 查可用规划空间和搬迁安排，`GET /api/settings/runtime`、`GET /api/health` 查启动模式和进程。 | 现状只说明诊断时的实际条件。未知外部安装结果时重新核实明确目标，保持 installer 串行化与目标复验。搬迁或重启边界检查进程和规划空间身份。接口原有自然重复条件和权限沿用。 |

Web 入口为 `features/schedule/api/schedule.ts`、`useScheduleTemplateDraft`、`usePreferenceGroup`、`TagManager`、日计划 `ExceptionEditor`、设置 `BusinessDayPanel`、规则 `RuleActionDialog`／`RuleTextDialog`、待审批 `usePendingReviewSession`，以及 `features/{integration,setup,settings}/api/`。决策 Web 仅有列表读取。MCP 规则和决策写路径在 `local/src/mcp/{rule,rule-create,decision}.ts`，审批查询在 `pending-change.ts`。复习间隔设置归本批，单个序列和达标操作归 #76。

## 旧键 HTTP operation 对账

从 OpenAPI 的 `IdempotencyKey` 参数引用和 Spring 控制器参数按 method、path 对账。136 项包括 107 项写入和 29 项旧回执查询。URL 省略 `/api` 前缀，最后一列指向对应的业务读回、证据限制和后续动作。

### #75 目标、任务与归属（42 项写入，2 项回执）

| HTTP 路由 | operationId | Web 入口／MCP 工具 | 控制器 → Service | 证据 |
| --- | --- | --- | --- | --- |
| `PATCH /goals/{goalId}` | `updateGoal` | `GoalEditDialog` · `update_goal` | `GoalEditController` → `edits.updateGoal` | G2 |
| `DELETE /goals/{goalId}` | `deleteGoal` | `useRouteDeletionSession` | `GoalDeletionController` → `service.delete` | G5 |
| `POST /goals` | `createGoal` | `create_goal` | `GoalController` → `goals.create` | G1 |
| `POST /goals/{goalId}/pause` | `pauseGoal` | `useGoalTransition` · `pause_goal` | `GoalLifecycleController` → `lifecycle.goal` | G3 |
| `POST /goals/{goalId}/resume` | `resumeGoal` | `useGoalTransition` · `resume_goal` | `GoalLifecycleController` → `lifecycle.goal` | G3 |
| `POST /goals/{goalId}/cancel` | `cancelGoal` | `useGoalTransition` · `cancel_goal` | `GoalLifecycleController` → `lifecycle.goal` | G3 |
| `POST /goals/{goalId}/complete` | `completeGoal` | `useGoalTransition` | `GoalCompletionController` → `completion.complete` | G3 |
| `POST /goals/{goalId}/undo-completion` | `undoGoalCompletion` | `useGoalTransition` | `GoalCompletionController` → `completion.undo` | G3 |
| `POST /goals/{goalId}/archive` | `archiveGoal` | `useGoalArchive` | `GoalLifecycleController` → `lifecycle.archive` | G3 |
| `POST /goals/{goalId}/unarchive` | `unarchiveGoal` | `useGoalArchive` | `GoalLifecycleController` → `lifecycle.archive` | G3 |
| `POST /goals/{goalId}/phases` | `createPhase` | `create_phase` | `GoalEditController` → `edits.createPhase` | G2 |
| `PATCH /phases/{phaseId}` | `updatePhase` | `update_phase` | `GoalEditController` → `edits.updatePhase` | G2 |
| `DELETE /phases/{phaseId}` | `deletePhase` | `useRouteDeletionSession` | `RouteDeletionController` → `deletion.deletePhase` | G5 |
| `PATCH /phases/{phaseId}/info` | `updatePhaseInfo` | `GoalEditDialog` | `GoalEditController` → `edits.updatePhaseInfo` | G2 |
| `POST /goals/{goalId}/phase-switches` | `switchPhase` | `switch_phase` | `GoalEditController` → `changes.switchPhase` | G2 |
| `POST /goals/{goalId}/route-changes` | `changeGoalRoute` | `change_goal_route` | `GoalEditController` → `changes.route` | G2 |
| `POST /goals/{goalId}/milestones` | `createMilestone` | `create_milestone` | `GoalEditController` → `edits.createMilestone` | G2 |
| `PATCH /milestones/{milestoneId}` | `updateMilestone` | `update_milestone` | `GoalEditController` → `edits.updateMilestone` | G2 |
| `DELETE /milestones/{milestoneId}` | `deleteMilestone` | `useRouteDeletionSession` | `RouteDeletionController` → `deletion.deleteMilestone` | G5 |
| `PATCH /milestones/{milestoneId}/info` | `updateMilestoneInfo` | `GoalEditDialog` | `GoalEditController` → `edits.updateMilestoneInfo` | G2 |
| `POST /milestones/{milestoneId}/pause` | `pauseMilestone` | `useGoalTransition` · `pause_milestone` | `GoalLifecycleController` → `lifecycle.milestone` | G3 |
| `POST /milestones/{milestoneId}/resume` | `resumeMilestone` | `useGoalTransition` · `resume_milestone` | `GoalLifecycleController` → `lifecycle.milestone` | G3 |
| `POST /milestones/{milestoneId}/cancel` | `cancelMilestone` | `useGoalTransition` · `cancel_milestone` | `GoalLifecycleController` → `lifecycle.milestone` | G3 |
| `POST /milestones/{milestoneId}/achieve` | `achieveMilestone` | `outcome-evidence` | `OutcomeEvidenceController` → `evidence.achievement` | G3 |
| `POST /milestones/{milestoneId}/undo-achievement` | `undoMilestoneAchievement` | `outcome-evidence` | `OutcomeEvidenceController` → `evidence.achievement` | G3 |
| `PUT /outcome-conditions/{conditionId}/evidence` | `recordOutcomeEvidence` | `outcome-evidence` | `OutcomeEvidenceController` → `evidence.record` | G3 |
| `POST /outcome-conditions/{conditionId}/evidence/withdraw` | `withdrawOutcomeEvidence` | `outcome-evidence` | `OutcomeEvidenceController` → `evidence.withdraw` | G3 |
| `PATCH /tasks/{taskId}` | `updateTask` | `update_task` | `TaskController` → `tasks.update` | G2/G4 |
| `DELETE /tasks/{taskId}` | `deleteTask` | `useRouteDeletionSession` | `TaskDeletionController` → `service.delete` | G5 |
| `POST /tasks` | `createTask` | `create_task` | `TaskController` → `tasks.create` | G1 |
| `POST /tasks/root` | `createRootTask` | `CreateRootTaskDialog` | `TaskController` → `tasks.createRoot` | G1 |
| `PATCH /tasks/{taskId}/details` | `updateTaskDetails` | `TaskEditDialog` | `TaskController` → `tasks.updateDetails` | G2/G4 |
| `PUT /tasks/{taskId}/attributions` | `updateTaskAttributions` | `update_task_attributions` | `TaskController` → `tasks.updateAttributions` | G4 |
| `POST /tasks/{taskId}/pause` | `pauseTask` | `TaskDetailPage` · `pause_task` | `TaskController` → `tasks.transition` | G3 |
| `POST /tasks/{taskId}/resume` | `resumeTask` | `TaskDetailPage` · `resume_task` | `TaskController` → `tasks.transition` | G3 |
| `POST /tasks/{taskId}/cancel` | `cancelTask` | `TaskDetailPage` · `cancel_task` | `TaskController` → `tasks.transition` | G3 |
| `POST /tasks/{taskId}/restore` | `restoreTask` | `TaskDetailPage` · `restore_task` | `TaskController` → `tasks.transition` | G3 |
| `POST /tasks/{taskId}/complete` | `completeTask` | `TaskCompletionDialog` | `TaskController` → `completion.complete` | G3 |
| `POST /tasks/{taskId}/undo-completion` | `undoTaskCompletion` | `TaskCompletionDialog` | `TaskController` → `completion.undo` | G3 |
| `POST /tasks/{taskId}/archive` | `archiveTask` | `TaskDetailPage` | `TaskController` → `completion.setArchived` | G3 |
| `POST /tasks/{taskId}/unarchive` | `unarchiveTask` | `TaskDetailPage` | `TaskController` → `completion.setArchived` | G3 |
| `POST /tasks/{taskId}/attribution-corrections` | `correctTaskAttributionHistory` | `TaskAttributionCorrection` · `correct_task_attribution_history` | `TaskController` → `attributionCorrections.correct` | G4 |
| `POST /goals/{goalId}/archive/result` | `getArchiveGoalResult` | `useGoalArchive` | `GoalLifecycleController` → `lifecycle.archiveResult` | G3（回执） |
| `POST /goals/{goalId}/unarchive/result` | `getUnarchiveGoalResult` | `useGoalArchive` | `GoalLifecycleController` → `lifecycle.archiveResult` | G3（回执） |

### #76 日计划、执行与复习（44 项写入，23 项回执）

| HTTP 路由 | operationId | Web 入口／MCP 工具 | 控制器 → Service | 证据 |
| --- | --- | --- | --- | --- |
| `POST /break-timers/chime` | `playBreakTimerChime` | `BreakTimer` | `DayPlanController` → `breakTimer.playChime` | D7 |
| `POST /days/{businessDate}/plan` | `createDayPlan` | `create_day_plan` | `DayPlanController` → `service.createDayPlan` | D1 |
| `POST /days/{businessDate}/plan-item-changes` | `applyPlanItemChange` | `apply_plan_item_change` | `DayPlanController` → `service.applyPlanItemChange` | D2 |
| `POST /days/{businessDate}/plan-replans` | `applyDayPlanReplan` | `apply_day_plan_replan` | `DayPlanController` → `service.applyDayPlanReplan` | D2 |
| `POST /days/{businessDate}/plan-items` | `createPlanItem` | `DayPlanPage、DayDialog` | `DayPlanController` → `service.createPlanItem` | D2 |
| `PATCH /plan-items/{planItemId}` | `updatePlanItem` | `DayPlanPage、DayDialog` | `DayPlanController` → `service.updatePlanItem` | D2 |
| `DELETE /plan-items/{planItemId}` | `deletePlanItem` | `DayPlanPage、DayDialog` | `DayPlanController` → `service.deletePlanItem` | D2 |
| `PATCH /plan-items/{planItemId}/execution` | `updatePlanItemExecution` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `planItemExecution.updateNote` | D3 |
| `PATCH /plan-items/{planItemId}/disposition` | `updatePlanItemDisposition` | `update_plan_item_disposition` | `ExecutionController` → `planItemExecution.updateDisposition` | D5 |
| `POST /plan-items/{planItemId}/execution/status` | `updatePlanItemExecutionStatus` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `planItemExecution.updateStatus` | D3 |
| `POST /plan-items/{planItemId}/execution/complete-with-task` | `completePlanItemWithTask` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `planItemExecution.completeWithTask` | D3 |
| `POST /plan-items/{planItemId}/timer` | `startPlanItemTimer` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.startPlanItemTimer` | D4 |
| `POST /unplanned-activities/{unplannedActivityId}/execution-result` | `recordActivityResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.recordActivityResult` | D5 |
| `POST /unplanned-activities/{unplannedActivityId}/timer` | `startUnplannedActivityTimer` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.startActivityTimer` | D4 |
| `POST /execution-segments/{segmentId}/stop` | `stopTimer` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.stopTimer` | D4 |
| `POST /plan-items/{planItemId}/execution-segments` | `createPlanItemExecutionSegment` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.createPlanItemSegment` | D4 |
| `POST /unplanned-activities/{unplannedActivityId}/execution-segments` | `createUnplannedActivityExecutionSegment` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.createActivitySegment` | D4 |
| `PATCH /execution-segments/{segmentId}` | `updateExecutionSegment` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.updateSegment` | D4 |
| `DELETE /execution-segments/{segmentId}` | `deleteExecutionSegment` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.deleteSegment` | D4 |
| `POST /execution-segments/{segmentId}/void` | `voidExecutionSegment` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.setSegmentVoided` | D4 |
| `POST /execution-segments/{segmentId}/restore` | `restoreExecutionSegment` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.setSegmentVoided` | D4 |
| `POST /days/{businessDate}/schedule-activities` | `ensureScheduleActivity` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.ensureScheduleActivity` | D5 |
| `POST /days/{businessDate}/unplanned-activities` | `createUnplannedActivity` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.createUnplannedActivity` | D5 |
| `PATCH /unplanned-activities/{unplannedActivityId}` | `updateUnplannedActivity` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.updateUnplannedActivity` | D5 |
| `DELETE /unplanned-activities/{unplannedActivityId}` | `deleteUnplannedActivity` | `UnplannedActivityDeletion` | `ExecutionController` → `activityDeletion.delete` | D5 |
| `PATCH /unplanned-activities/{unplannedActivityId}/disposition` | `updateUnplannedActivityDisposition` | `update_unplanned_activity_disposition` | `ExecutionController` → `execution.updateUnplannedActivityDisposition` | D5 |
| `POST /unplanned-activities/{unplannedActivityId}/void` | `voidUnplannedActivity` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.setActivityVoided` | D5 |
| `POST /unplanned-activities/{unplannedActivityId}/restore` | `restoreUnplannedActivity` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.setActivityVoided` | D5 |
| `POST /plan-items/{planItemId}/quick-feedback` | `createQuickFeedback` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.createQuickFeedback` | D5 |
| `PATCH /quick-feedback/{quickFeedbackId}` | `updateQuickFeedback` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.updateQuickFeedback` | D5 |
| `DELETE /quick-feedback/{quickFeedbackId}` | `deleteQuickFeedback` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.deleteQuickFeedback` | D5 |
| `POST /quick-feedback/{quickFeedbackId}/void` | `voidQuickFeedback` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.setQuickFeedbackVoided` | D5 |
| `POST /quick-feedback/{quickFeedbackId}/restore` | `restoreQuickFeedback` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.setQuickFeedbackVoided` | D5 |
| `POST /plan-items/{planItemId}/execution/note/void` | `voidPlanItemNote` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `planItemExecution.setNoteVoided` | D5 |
| `POST /plan-items/{planItemId}/execution/note/restore` | `restorePlanItemNote` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `planItemExecution.setNoteVoided` | D5 |
| `DELETE /plan-items/{planItemId}/execution/note` | `deletePlanItemNote` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.deletePlanItemNote` | D5 |
| `POST /unplanned-activities/{unplannedActivityId}/note/void` | `voidUnplannedActivityNote` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.setActivityNoteVoided` | D5 |
| `POST /unplanned-activities/{unplannedActivityId}/note/restore` | `restoreUnplannedActivityNote` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.setActivityNoteVoided` | D5 |
| `DELETE /unplanned-activities/{unplannedActivityId}/note` | `deleteUnplannedActivityNote` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.deleteActivityNote` | D5 |
| `POST /review-sequences/{sequenceId}/rounds/{round}/pass` | `confirmReviewPass` | `TaskReviewPanel、日视图` | `ReviewPassController` → `passes.confirm` | D6 |
| `POST /review-sequences/{sequenceId}/rounds/{round}/pass/undo` | `undoReviewPass` | `TaskReviewPanel、日视图` | `ReviewPassController` → `passes.undo` | D6 |
| `POST /review-sequences/{sequenceId}/pause` | `pauseReviewSequence` | `TaskReviewPanel` | `ReviewSequenceController` → `sequences.pause` | D6 |
| `POST /review-sequences/{sequenceId}/resume` | `resumeReviewSequence` | `TaskReviewPanel` | `ReviewSequenceController` → `sequences.resume` | D6 |
| `PATCH /review-sequences/{sequenceId}/intervals` | `updateReviewSequenceIntervals` | `TaskReviewPanel` | `ReviewSequenceController` → `sequences.updateIntervals` | D6 |
| `POST /days/{businessDate}/plan/result` | `getCreateDayPlanResult` | `get_create_day_plan_result` | `DayPlanController` → `service.readCreateDayPlanResult` | D1（回执） |
| `POST /days/{businessDate}/plan-item-changes/result` | `readPlanItemChangeResult` | `read_plan_item_change_result` | `DayPlanController` → `service.readPlanItemChangeResult` | D2（回执） |
| `POST /days/{businessDate}/plan-replans/result` | `readDayPlanReplanResult` | `read_day_plan_replan_result` | `DayPlanController` → `service.readDayPlanReplanResult` | D2（回执） |
| `POST /days/{businessDate}/plan-items/result` | `readCreatePlanItemResult` | `DayPlanPage、DayDialog` | `DayPlanController` → `service.readCreatePlanItemResult` | D2（回执） |
| `POST /plan-items/{planItemId}/update/result` | `readUpdatePlanItemResult` | `DayPlanPage、DayDialog` | `DayPlanController` → `service.readUpdatePlanItemResult` | D2（回执） |
| `POST /plan-items/{planItemId}/delete/result` | `readDeletePlanItemResult` | `DayPlanPage、DayDialog` | `DayPlanController` → `service.readDeletePlanItemResult` | D2（回执） |
| `POST /plan-items/{planItemId}/execution/result` | `readUpdatePlanItemExecutionResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D3（回执） |
| `POST /plan-items/{planItemId}/execution/status/result` | `readUpdatePlanItemExecutionStatusResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D3（回执） |
| `POST /plan-items/{planItemId}/timer/result` | `readStartPlanItemTimerResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readStartPlanItemTimerResult` | D4（回执） |
| `POST /unplanned-activities/{unplannedActivityId}/execution-result/result` | `readRecordActivityResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D5（回执） |
| `POST /unplanned-activities/{unplannedActivityId}/timer/result` | `readStartUnplannedActivityTimerResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readStartActivityTimerResult` | D4（回执） |
| `POST /execution-segments/{segmentId}/stop/result` | `readStopTimerResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readStopTimerResult` | D4（回执） |
| `POST /plan-items/{planItemId}/execution-segments/result` | `readCreatePlanItemExecutionSegmentResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D4（回执） |
| `POST /unplanned-activities/{unplannedActivityId}/execution-segments/result` | `readCreateUnplannedActivityExecutionSegmentResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D4（回执） |
| `POST /execution-segments/{segmentId}/result` | `readUpdateExecutionSegmentResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D4（回执） |
| `POST /days/{businessDate}/unplanned-activities/result` | `readCreateUnplannedActivityResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D5（回执） |
| `POST /unplanned-activities/{unplannedActivityId}/result` | `readUpdateUnplannedActivityResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D5（回执） |
| `POST /plan-items/{planItemId}/quick-feedback/result` | `readCreateQuickFeedbackResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D5（回执） |
| `POST /quick-feedback/{quickFeedbackId}/result` | `readUpdateQuickFeedbackResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D5（回执） |
| `POST /quick-feedback/{quickFeedbackId}/void/result` | `readVoidQuickFeedbackResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D5（回执） |
| `POST /quick-feedback/{quickFeedbackId}/restore/result` | `readRestoreQuickFeedbackResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D5（回执） |
| `POST /plan-items/{planItemId}/execution/complete-with-task/result` | `readCompletePlanItemWithTaskResult` | `ExecutionDetails、useExecutionCommands` | `ExecutionController` → `execution.readWriteResult` | D3（回执） |
| `POST /review-sequences/{sequenceId}/rounds/{round}/pass/result` | `readConfirmReviewPassResult` | `TaskReviewPanel、日视图` | `ReviewPassController` → `execution.readWriteResult` | D6（回执） |

### #77 作息、规则、决策与其余调用方（21 项写入，4 项回执）

| HTTP 路由 | operationId | Web 入口／MCP 工具 | 控制器 → Service | 证据 |
| --- | --- | --- | --- | --- |
| `POST /pending-changes/{pendingChangeId}/confirm` | `confirmPendingChange` | `usePendingReviewSession` | `PendingChangeController` → `changes.review` | S5 |
| `POST /pending-changes/{pendingChangeId}/reject` | `rejectPendingChange` | `usePendingReviewSession` | `PendingChangeController` → `changes.review` | S5 |
| `POST /pending-changes/{pendingChangeId}/revalidate` | `revalidatePendingChange` | `usePendingReviewSession` | `PendingChangeController` → `changes.review` | S5 |
| `POST /decisions` | `createDecision` | `create_decision` | `DecisionController` → `decisions.create` | S4 |
| `PATCH /decisions/{decisionId}` | `updateDecision` | `update_decision` | `DecisionController` → `decisions.update` | S4 |
| `PUT /schedule/template` | `saveScheduleTemplate` | `useScheduleTemplateDraft` | `ScheduleController` → `schedule.saveTemplate` | S1 |
| `POST /schedule/exceptions` | `createScheduleException` | `ExceptionEditor` | `ScheduleController` → `schedule.createException` | S1 |
| `PUT /schedule/exceptions/{exceptionId}` | `updateScheduleException` | `ExceptionEditor` | `ScheduleController` → `schedule.updateException` | S1 |
| `DELETE /schedule/exceptions/{exceptionId}` | `deleteScheduleException` | `ExceptionEditor` | `ScheduleController` → `schedule.deleteException` | S1 |
| `POST /activity-tags` | `createActivityTag` | `TagManager` | `ScheduleController` → `schedule.createTag` | S2 |
| `PATCH /activity-tags/{tagId}` | `updateActivityTag` | `TagManager` | `ScheduleController` → `schedule.updateTag` | S2 |
| `POST /activity-tags/{tagId}/disable` | `disableActivityTag` | `TagManager` | `ScheduleController` → `schedule.setTagEnabled` | S2 |
| `POST /activity-tags/{tagId}/enable` | `enableActivityTag` | `TagManager` | `ScheduleController` → `schedule.setTagEnabled` | S2 |
| `PATCH /schedule/settings` | `updateScheduleSettings` | `usePreferenceGroup` | `ScheduleController` → `schedule.updateSettings` | S2 |
| `POST /rules` | `createRule` | `create_rule` | `RuleController` → `rules.create` | S4 |
| `PATCH /rules/{ruleId}` | `updateRuleText` | `RuleTextDialog` · `update_rule_text` | `RuleController` → `rules.update` | S4 |
| `PUT /rules/{ruleId}/scope` | `changeRuleScope` | `RuleActionDialog` · `change_rule_scope` | `RuleController` → `rules.scope` | S4 |
| `POST /rules/{ruleId}/disable` | `disableRule` | `RuleActionDialog` · `disable_rule` | `RuleController` → `rules.disable` | S4 |
| `POST /rules/{ruleId}/enable` | `enableRule` | `RuleActionDialog` · `enable_rule` | `RuleController` → `rules.enable` | S4 |
| `PATCH /repetition/settings` | `updateRepetitionSettings` | `usePreferenceGroup` | `RepetitionController` → `repetition.updateSettings` | S2 |
| `PUT /settings/business-day` | `updateBusinessDaySettings` | `BusinessDayPanel` | `SettingsController` → `settings.update` | S3 |
| `POST /schedule/template/result` | `readScheduleTemplateResult` | `useScheduleTemplateDraft` | `ScheduleController` → `schedule.readTemplateResult` | S1（回执） |
| `POST /schedule/settings/result` | `readScheduleSettingsResult` | `usePreferenceGroup` | `ScheduleController` → `schedule.readSettingsResult` | S2（回执） |
| `POST /repetition/settings/result` | `readRepetitionSettingsResult` | `usePreferenceGroup` | `RepetitionController` → `repetition.readSettingsResult` | S2（回执） |
| `POST /settings/business-day/result` | `readBusinessDaySettingsResult` | `BusinessDayPanel` | `SettingsController` → `settings.readUpdateResult` | S3（回执） |

## 无服务端请求键的业务写入（10 项）

下表的所有 HTTP 服务端和 Web 调用均无旧请求键。MCP 栏每个实际工具仍隐式发送旧头。

| 归属 | HTTP · operationId | 现用入口 | 读证据 | 证据限制及合法下一步 |
| --- | --- | --- | --- | --- |
| #75 · #64 | `POST /api/item-collections` · `createItemCollection` | Web `ItemCollectionDialog → createCollection`，MCP `create_item_collection` | `GET /api/item-collections?taskId=…` 读取任务的集合 ID 和名称，必要时读集合详情。创建及首条关联在同一事务，集合历史 `GET /api/history/ITEM_COLLECTION/{collectionId}` 可查看渠道与初始关联。 | 同名集合允许并存，MCP 提供候选且保持待核实，Web 保留输入。用户核对候选并决定是否另建，另建之前重读任务和关联。 |
| #75 · #64 | `PUT /api/tasks/{taskId}/item-collections/{collectionId}` · `linkTaskItemCollection` | Web `ItemCollectionDialog → linkCollection`，MCP `link_task_item_collection` | 精确任务下的集合列表按集合 ID 核对，V24 约束唯一 `(task_id, collection_id)`。 | 已存在关系即当前目的达成。关系历史可查可信渠道和操作，但当前关联无法归因原请求。缺失时核对两对象仍可操作，再凭明确授权重新关联。 |
| #75 · #64 | `POST /api/item-collections/{collectionId}/items` · `createCollectionItem` | Web `ItemCollectionDialog → saveCollectionItem` 新增分支，MCP `create_collection_item` | 集合详情按集合 ID 列出当前条目 ID、标题、正文、版本。 | 同值只给候选，后续可能已被修订。用户核对后仍需新增时，确认共享集合目标及新重复风险。 |
| #75 · #64 | `PATCH /api/item-collections/{collectionId}/items/{itemId}` · `updateCollectionItem` | Web `ItemCollectionDialog → saveCollectionItem` 编辑分支，MCP `update_collection_item` | 读当前集合和条目，逐字段比较实际提交的标题、正文，保留省略与显式 null 区别，版本随实际变更递增。 | 当前相同只说明当前目的达成。从 `GET /api/history/COLLECTION_ITEM/{itemId}` 可读字段修订和可信渠道。当前版本变化可能是其他字段，之后改写不能证明原编辑失败。重新编辑前读取当前值和共享范围，仅提交获授权字段。 |
| #75 · #64 | `POST /api/item-collections/{collectionId}/items/{itemId}/processing-records` · `recordItemProcessing` | Web `ItemCollectionDialog → recordItemProcessing`，MCP `record_item_processing` | 处理记录按集合、条目、来源任务 ID 隔离，可读记录 ID、源名称快照、业务日期、实际正文、记录时间、总计及游标。MCP 返回一页范围候选与游标，Web 检查所选来源及业务日期的分页记录。条目历史中 `ITEM_PROCESSING` 引用实际处理记录 ID，以原业务记录读内容。 | 总数或同日同文仅构成候选，首屏未命中应检查同条件的后续页。未知结果先展示输入与证据，重写仅限用户确认一个新的实际处理事实，仍要求来源任务已关联、业务日期非未来。 |
| #75 · #69 | `PUT /api/tasks/{taskId}/notes` · `updateTaskNote` | Web 任务详情 `NotesSection → saveTaskNote`，MCP `update_task_note` | `GET /api/tasks/{taskId}/notes` 按任务/子任务、精确归一化阶段名和 kind 比较正文、清空结果、更新时间。 `GET /api/history/TASK/{taskId}` 读 `TASK_NOTE` 字段差异及可信渠道。 | 相同正文或当前无记录只说明已读当前状态，任务 version 可与备注操作相同，不宜用它确认某次备注写。永久删除后备注正文与对应修订一并清除。遇差异保留草稿，按正确范围核对并获授权后写新内容。 |
| #76 · #69 | `PUT /api/days/{businessDate}/notes` · `updateDayNote` | Web `DayNotesSection → saveDayNote`，MCP `update_day_note` | 精确业务日 GET 的 kind、正文和更新时间，非未来可在日复盘聚合一并观察。已有操作元数据，公开业务历史未提供日期备注逐字段轨迹。 | 无记录或同文不能归因。草稿继续留存；独立写入应重新验证日期和种类，未来仅允许写入 `DATE_REQUIREMENT`，原计划版本属于另一事实。 |
| #76 · #71 | `PUT /api/tasks/{taskId}/learning-completion` · `recordTaskLearningCompletion` | MCP `record_task_learning_completion`。HTTP 同时允许 Web CSRF，`web/src` 未发现写入调用，Web 任务详情可读。 | 任务详情中的 sequenceId、标准化主题或整项、实际业务日期、正文和版本，`REVIEW_SEQUENCE` 历史的学习事实修订。服务定义同一事实回到同一序列，不加写入。 | 当前事实匹配可说明学习目的已达成，与任务完成、计时或复习达标无必然关系。取消任务后相同事实仍可读；不同已存在事实须尊重锁定，新事实须在允许的任务、主题及实际日期上明确授权。 |
| #76 · #71 | `POST /api/review-sequences/{sequenceId}/append-round` · `appendReviewRound` | Web `TaskReviewPanel → appendReviewRound`，只有 Web HTTP 权限 | 同一任务详情下读 sequenceId、目标轮次及间隔、轮次数、版本、状态，并查 `REVIEW_SEQUENCE` 的轮次/数量修订；自然结束可回到 ACTIVE。 | 新一轮或同一间隔可能来自其他操作。对准该轮和原序列，后续版本已变需重读最新并重新确认，沿用 `baseVersion`。已有轮次和有效达标须保留。 |
| #76 · #71 | `POST /api/review-sequences/{sequenceId}/end` · `endReviewSequence` | Web `TaskReviewPanel → endReviewSequence`，只有 Web HTTP 权限 | 任务详情核对同一序列的结束状态、版本、Web 可用动作和旧轮次/达标；历史核结束操作和状态变化。 | 自然 ENDED 与主动结束可有相同状态，应结合允许动作和结束历史。以后有新变化须按当前 ACTIVE/PAUSED 条件和版本重新确认。 |

## 条目、备注与执行检索的读取入口（7 项）

均不依赖旧键。前三组 #64 来自 `ItemCollectionController` 和 `local/src/mcp/item-collections.ts`，#69 来自 `TaskNoteController`、`DayNoteController`、`TaskController` 和 `local/src/mcp/notes.ts`。

| 归属 | HTTP · operationId | 实际消费者及证据边界 |
| --- | --- | --- |
| #75 | `GET /api/item-collections` · `listItemCollections` | Web `TaskItemCollections/ItemCollectionDialog`、MCP `list_item_collections`，查全部或给定任务链接，已知集合路径以 ID 为准。 |
| #75 | `GET /api/item-collections/{collectionId}` · `getItemCollection` | Web `TaskItemCollections/ItemCollectionDialog`、MCP `get_item_collection`，当前条目/版本，处理追加另读。 |
| #75 | `GET /api/item-collections/{collectionId}/items/{itemId}/processing-records` · `listItemProcessingRecords` | Web `TaskItemCollections/ItemCollectionDialog`、MCP `list_item_processing_records`，分页游标限定条目和来源过滤。 |
| #75 | `GET /api/tasks/{taskId}/notes` · `listTaskNotes` | Web 任务详情及 MCP `list_task_notes`。省略阶段可读所有阶段，写入时省略阶段仅表示任务本身。 |
| #76 | `GET /api/days/{businessDate}/notes` · `getDayNotes` | Web `DayNotesSection`、MCP `get_day_notes`，可读没有正式计划的日期。 |
| #76 | `GET /api/day-notes` · `searchDayNotes` | MCP `search_day_notes`，HTTP 同时向 Web 暴露，`web/src` 未发现内置调用。跨日日期或字面文本候选无默认最近天数限制，不能用文本匹配替代精确目标。 |
| #76 | `GET /api/tasks/{taskId}/execution-facts` · `searchTaskExecutionFacts` | 实际 MCP `search_task_execution_facts`，源码与契约均仅 MCP。关键词或起止日期可读计划内外实际执行，超出任务详情最近七天。作废正文隐藏，永久删除/无匹配时无法从这条查询判断原写。 |

## 无请求键的运行操作（5 项，均归 #77）

| HTTP · operationId | 实际入口 | 业务读回、局限与下一步 |
| --- | --- | --- |
| `POST /api/integrations/install` · `installIntegrations` | Web `IntegrationPanel → installIntegrations`，无 MCP 工具 | 读 `GET /api/integrations?directory=…` 的真实目录、各客户端/项目配置和状态。同名而指向他处必须维持冲突，外部文件可能由其他进程安装。保留 installer 锁和目录二次校验，先检查每项与实际目标，再让用户确认需处理的项目。 |
| `PUT /api/settings/runtime/launch-mode` · `updateLaunchMode` | Web `RuntimePanel → updateLaunchMode`，无 MCP 工具 | 读 `GET /api/settings/runtime` 的实际 launchd 模式，和当前进程分开。实际模式 UNKNOWN 表示证据未得，当前模式一致可结束。经新批准更新需使用最新 expectedMode。 |
| `POST /api/settings/runtime/restart` · `restartLocalService` | Web `PlanningSpacePanel → useRestartLocalService`，无 MCP 工具 | 读 `GET /api/health` 的 PID 和健康，联合规划空间读取确认目标和搬迁状态。重启的请求响应只说明已准备，PID 变化也可能源自另一次重启。丢响应先查这些证据，仍需重启时核对目标 PID 与搬迁 ID。 |
| `POST /api/settings/planning-space/relocation` · `schedulePlanningSpaceRelocation` | Web `PlanningSpacePanel → scheduleRelocation`，无 MCP 工具 | 读 `GET /api/settings/planning-space` 的 pendingRelocation ID、路径、模式。排队不说明目录已迁移，执行后要联合读实际路径、失败信息和 PID。新的安排须遵守互斥检查，NEW 保留原有明确确认。 |
| `DELETE /api/settings/planning-space/relocation` · `cancelPlanningSpaceRelocation` | Web `PlanningSpacePanel → cancelRelocation`，无 MCP 工具 | 对准原 PID、搬迁 ID，读 pending、现路径和失败记录。pending 消失可能已取消、已执行或被另一方处理。继续操作须基于新读到的空间与搬迁身份。 |

V28 的 20 条无键预览属于读取业务影响和确认依据，列入对应提交保护。#75 的 14 个为目标 pause/resume/cancel/complete/deletion-preview、阶段 deletion-preview、里程碑 pause/resume/cancel/deletion-preview、任务 complete/undo-completion/deletion-preview，另有任务 attribution-corrections/preview（合计 14）。#76 为计划外活动 deletion-preview 与下表两项复习试算（3），#77 为规则 scope/disable/enable 的 preview（3）。预览结果只说明读取时的约束，沿既有 keyless 预览校验及相应提交版本，禁止当作已写凭据。

| HTTP 路由 | operationId | 渠道及用途 |
| --- | --- | --- |
| `POST /api/review-sequences/{sequenceId}/rounds/{round}/pass/preview` | `previewReviewPassDate` | Web 试算实际完成业务日，用于确认前核对承载和时段。 |
| `GET /api/review-sequences/{sequenceId}/rounds/{round}/placement-preview` | `previewReviewRoundPlacement` | Web 和 MCP `preview_review_round_placement` 试算次日安排与剩余投入，可提供暂缓或分段选择。 |

## 保持原入口的变化

| 归属 | 固定提交已有入口 | 覆盖文档需补入的事实与限制 |
| --- | --- | --- |
| #75 · #63/#65 | `POST /api/tasks`／`POST /api/tasks/root`，`PATCH /api/tasks/{taskId}`／`PATCH /api/tasks/{taskId}/details`，`PUT /api/tasks/{taskId}/attributions` | 原路由接受无键写入，提供的旧键继续采用过渡语义。结合 `GET /api/tasks?includeScope=true&goalIds=…` 核候选，包含相关目标、范围和状态，详情读根任务、目标/阶段/里程碑整组路径、前置原因。#65 MCP `update_task_attributions` 比较完整集合、版本和是否继承。一致只有当前目的意义。新授权以当前版本处理整组，并保留历史归属及至少一条关系。 |
| #75 · #66，审批 #77 | `POST /api/goals/{goalId}/route-changes`、待审批 GET/POST | 无独立 merge/split HTTP 或 MCP 工具。MCP `change_goal_route` 可在原路由提议修订继续任务、显式取消旧任务、新建拆分项和其它原子路线变更。丢提议回执查询该目标最新待审及已终态，现有 MCP 限最近 10 条后按 `ROUTE_CHANGE` 过滤，只提供候选。已知提议 ID 优先逐项查状态及操作关联，再读真实任务字段、父子/依赖、阻断后代与当前决定。Web 审批沿用提议与执行审计、审批预览、版本检查、`INVALIDATED` 及整组回滚。 |
| #76 · #68/#71 | `create_day_plan`、`apply_plan_item_change`、`apply_day_plan_replan` 及原 Web 单项编辑 | 原写和回执键保持。确认和历史比较需覆盖 `workIntent`、请求 `confirmedDelayedRest` 与实际 `delayedRest`、复习轮次、项目 ID、时段及同版本的变化。MCP 的 `get_day_plan` 只能读当前聚合。Web 与 MCP 可读相同的历史 `GET /api/days/{businessDate}/plan-versions` 和操作 ID，当前聚合与历史按各自语义使用。有关联执行的项和未列项仍按既有规则保留。 |
| #76 · #69/#71/#72 | 计划内外单次备注及执行、复习达标/撤销/间隔、暂停/恢复 | 全部保留旧路由和键。任务执行事实搜索可辅助跨日期查实际载体和分段，永久删除用 D5 记录的对象类型、ID 和删除操作影响的业务日核对。保留已观察的时段实际日期。确认可能包含同一承载上的多个实际覆盖范围。核实确认/撤销时须结合任务详情、REVIEW_SEQUENCE 历史、分段和实际达标日，检查同一操作下的各轮次及整组结果。第六轮起也可能已排程或已有事实，历史计划版本内的冻结到期日与实时复习到期日各有意义。 |
| #77 · #68 | `PATCH /api/schedule/settings`、旧设置回执及作息 GET | 键不变。读回应包括 `requireOnTimeRest` 和作用范围，值为 false 可能省略。对照当前设置、`SCHEDULE_SETTING/current` 历史及既有已确认休息事实。 |
| #77 | `PUT /api/settings/business-day`、旧设置回执 | 当前公开 GET 返回 `current`、`lastSaved`、当前和下一业务日及 version。先用这些区分仍待生效与实际生效，V8 的 `day_boundary_write` 保留原结果类别、生效日期和修订号，长期生效历史以 `day_boundary_setting` 与已固化业务日为据。已取消或被替换的旧配置，缺少完整事实时保持待核实。 |

## 共同缺口及清理

- #77 使用 S1 的完整模板版本及 S3 的生效配置核实写入。已取消或被替换的中间日界提议没有完整业务事实时保持待核实。
- 休息声音是一次性系统效果。#76 保留未知的结论，#78 清理旧进程内键缓存时检查单次到期事件仍只触发一次。
- #75 核对条目和目标任务候选，#76 核对计划历史、执行对象及复习事实，#77 核对审批与设置。受保护动作读回同版本或实际解决状态后仍按最新状态校验。查询不完整时保留输入和已观察到的事实。
- #78 清理 `Idempotency-Key`、原载荷回执、请求指纹和专用元数据时保留 `operation_record`、`field_revision`、`deletion_record`、受影响业务日、正式计划历史、审批、历史归属和领域事实。通过旧库升级验证留存业务数据、鉴权和只读行为。本次数据库沿用已有表与约束，旧键接口在迁移期间继续提供。
