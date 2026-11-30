# server · AI 主观审查

每个小节对应一个独立盲审批次，保留原始评分、理由和全部发现。跨维度可能命中同一根因。附有复核说明的条目以复核结论为准，原始评分供对照。

## 01 · 跨模块架构（81/100，3 条）

维度 `cross_module_architecture`。

新成员可以沿着待确认服务找到事务与状态转换，再沿着执行器找到具体业务写入。边界在读取和预览路径上较难预测：阶段切换的阻断规则分属两个包，目标与任务也在两个方向上依赖对方的持久层细节。

整体接近 80 分所描述的情况：修改一条阶段切换规则或调整任务归属的存储表示，都有具体、可定位的跨模块检查成本。执行器和任务归属写入服务已经把重要职责集中起来，证据支持反复出现的局部边界问题，尚不足以判定结构性阻力遍布整个代码库。

### server-AI-01.01 · 阶段切换的列表展示与确认执行分别维护同一套阻断规则

原始标识 `server/1/phase_switch_block_policy_split`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java>)、[server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java>)、[server/src/main/java/com/planloom/pendingchange/service/PendingChangeExecutor.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/PendingChangeExecutor.java>)。

证据

- PendingChangeServiceImpl.views 按 PHASE_SWITCH 筛选记录，将通用预览强制转换为目标模块的 ProposalVO，并读取待完成阶段的证据。phaseSwitchBlock 先判断目标是否 ACTIVE，再判断证据是否有效。
- PhaseSwitchExecutor.prepare 独立读取同类证据，并按相同优先级返回 GOAL_NOT_ACTIVE 或 EVIDENCE_MISSING。新增阻断条件时，只改执行器会使列表展示与实际确认结果可能不一致。

建议　让 PhaseSwitchExecutor 持有唯一的阻断判定，并通过现有按类型分组的批量预览流程返回每条记录的阻断原因。保留按阶段批量读取证据的行为，让 PendingChangeServiceImpl 只消费结果。

### server-AI-01.02 · 目标归属查询把 Mapper 嵌套类型暴露给三个任务侧调用者

原始标识 `server/1/goal_attribution_mapper_types_escape`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/goal/service/GoalAttributionService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalAttributionService.java>)、[server/src/main/java/com/planloom/goal/mapper/GoalAttributionMapper.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/mapper/GoalAttributionMapper.java>)、[server/src/main/java/com/planloom/task/service/impl/TaskServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/service/impl/TaskServiceImpl.java>)、[server/src/main/java/com/planloom/task/service/impl/TaskQueryServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/service/impl/TaskQueryServiceImpl.java>)、[server/src/main/java/com/planloom/task/service/AttributionCorrectionExecutor.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/service/AttributionCorrectionExecutor.java>)。

证据

- GoalAttributionService 明确用于跨模块批量读取，但 References 的三个 Map 值类型均定义在 GoalAttributionMapper 内。
- TaskServiceImpl 第 587–589 行和 TaskQueryServiceImpl 第 734–736 行直接使用三个 Mapper 记录。AttributionCorrectionExecutor 还把 GoalRow 写入方法签名。即使查询返回的业务事实保持一致，重组 Mapper 也会牵动任务包。

建议　把这三个只读记录移到 GoalAttributionService 的归属查询契约旁，让 Mapper 直接返回同一组记录，并更新任务侧导入。这样可以保留当前批量查询及字段，无需增加转换层。

### server-AI-01.03 · 目标路线删除依赖任务归属表的物理列名

原始标识 `server/1/route_deletion_reads_task_storage`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/goal/service/impl/RouteDeletionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/RouteDeletionServiceImpl.java>)、[server/src/main/java/com/planloom/task/service/TaskRouteAttributionService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/service/TaskRouteAttributionService.java>)。

证据

- RouteDeletionServiceImpl.tasks 根据删除对象直接选择 phase_id 或 milestone_id，从 TaskGoalLinkMapper 取出任务标识，再通过 TaskMapper 批量读取任务并排序。修改任务归属存储时，需要同时检查目标删除预览的阻断清单。
- TaskRouteAttributionService 已经持有这两个 Mapper，并负责里程碑移动时查询和更新同类任务归属。

建议　把按阶段或里程碑查询关联任务引用的逻辑移到现有 TaskRouteAttributionService，保留批量读取和稳定排序。让 RouteDeletionServiceImpl 使用返回的引用计算删除影响。

## 02 · 高层设计（82/100，2 条）

维度 `high_level_elegance`。

多数业务能力有可预测的归属。尤其是待确认变更，开发者可以分别定位“提议何时结束”和“目标实际如何变更”的代码。边界较弱的地方集中在日计划对外暴露的操作，以及公共错误对象对领域详情的直接持有。

整体接近 80 分的“扎实但不均衡”。按业务划包和统一的提议生命周期让常见修改容易定位，但一个复盘读取方需要依赖整套计划写入接口，多个领域也要在同一公共类型扩展错误契约。这两处摩擦都影响后续功能的归属判断，尚未达到 90 分所代表的稳定程度。

### server-AI-02.01 · 日复盘读取计划时依赖了包含草稿审批和正式计划写入的完整接口

原始标识 `server/2/dayplan_reader_depends_on_authoring_surface`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/dayreview/service/impl/DayReviewServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayreview/service/impl/DayReviewServiceImpl.java>)、[server/src/main/java/com/planloom/dayplan/service/DayPlanService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- `DayReviewServiceImpl.java:64` 注入 `DayPlanService`，其唯一调用是第 73 行的 `readForReview`。
- `DayPlanServiceImpl` 同时实现 `readForReview`（第 232 行）、`publish`（第 697 行）、`reject`（第 754 行）和 `deletePlanItem`（第 884 行）。复盘所需的跨包契约无法从这一接口边界辨认。

建议　在 `dayplan.service` 定义仅含 `readForReview` 的读取接口，由现有实现提供，让 `DayReviewServiceImpl` 依赖它。保留现有计划写入入口和事务边界，此项修复无需拆分整套实现。

### server-AI-02.02 · 公共错误响应同时承担协议字段和多个业务域的错误详情

原始标识 `server/2/common_problem_owns_feature_details`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [server/src/main/java/com/planloom/common/exception/Problem.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/Problem.java>)、[server/src/main/java/com/planloom/common/exception/BusinessException.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/BusinessException.java>)、[server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java>)、[server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java>)。

证据

- `Problem` 直接引用 `QuickFeedbackVO`、`CoverageIssueVO` 和嵌套在 `TaskDetailVO` 中的 `PredecessorVO`，并为每类详情提供可写字段。
- `ExecutionServiceImpl.java:868` 调用 `setConflictingQuickFeedback`，`ScheduleServiceImpl.java:1258` 调用 `setCoverageIssues`。`BusinessException` 用 `Consumer<Problem>` 接收这些写入，因此新增同类业务详情需要扩展公共类型的字段和访问器。

建议　让 `Problem` 持有稳定的协议字段，将业务专属扩展属性交给所属领域的类型构造。可先迁移执行反馈和作息覆盖这两类详情，用序列化测试固定现有顶层 JSON 字段名，再逐步移除对应的公共访问器。

**复核结论**　common 直接引用业务 VO 和枚举的依赖方向，以及新增详情需要编辑公共 Problem 的维护成本有证据。单一手写 Problem、保留现有顶层属性与强类型扩展是 ADR 0012 已批准的接口决策。建议可以要求把业务侧详情构造集中于所属模块，继续用手写 Problem。若进一步改变 JSON 形状、改用 map 或多个包装器，需先改已批准规范。

复核位置 [server/src/main/java/com/planloom/common/exception/Problem.java:3](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/Problem.java:3>)、[server/src/main/java/com/planloom/common/exception/Problem.java:37](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/Problem.java:37>)、[docs/adr/0012-result-wrapper-and-api-model-naming.md:3](</Users/silas/workspace/planloom/docs/adr/0012-result-wrapper-and-api-model-naming.md:3>)、[docs/adr/0012-result-wrapper-and-api-model-naming.md:20](</Users/silas/workspace/planloom/docs/adr/0012-result-wrapper-and-api-model-naming.md:20>)。

## 03 · 约定一致性（92/100，1 条）

维度 `convention_outlier`。

领域包、控制器和响应对象的命名能帮助开发者从目标功能直接找到对应的任务功能。两个列表控制器甚至在空值与重复值的处理上都很接近，唯独布尔参数的缺省语义需要阅读实现才能确定。

整体符合 90 分附近的锚点：从一个模块学到的约定可以迁移到同类模块，已确认的例外局限于一个私有辅助方法的命名。当前任务列表已显式处理可空值，因此该发现影响维护时的可预测性，没有证据表明现有请求会触发拆箱异常。

### server-AI-03.01 · 两个列表控制器的 flag 对缺失参数有不同的返回约定

原始标识 `server/3/nullable_task_flag_name`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [server/src/main/java/com/planloom/task/controller/TaskController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java>)、[server/src/main/java/com/planloom/goal/controller/GoalController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java>)。

证据

- GoalController.java:147 的 flag 返回 boolean，参数缺失时得到 false；includeArchived 和 includeDependencyBlockers 直接使用返回值。
- TaskController.java:483 的 flag 返回 Boolean，参数缺失时返回 null。任务列表用 Boolean.TRUE.equals 处理 includeArchived，却将 schedulable 的返回值原样传入 TaskListQueryDTO，因此三态语义需要保留。

建议　将 TaskController 的私有方法改名为 nullableFlag，并同步更新该文件内的调用点。保留 schedulable 的 null 和其他开关现有的缺省值。

**复核结论**　盲审证据已确认 schedulable 缺失保留 null，其他布尔查询开关可默认 false。区别承载业务筛选语义，并无接口约定不一致的缺陷。待保留条目的焦点只能是两个私有 helper 函数同名但空值行为不同。

复核位置 [server/src/main/java/com/planloom/goal/controller/GoalController.java:147](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java:147>)、[server/src/main/java/com/planloom/task/controller/TaskController.java:483](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java:483>)。

## 04 · 错误处理一致性（85/100，3 条）

维度 `error_consistency`。

业务层通常能让调用方区分预期冲突与基础设施故障，启动恢复路径也为宽泛捕获提供了明确的后续动作。最难预测的是 HTTP 边界：同一个处理器既能还原嵌套业务异常，也会把有明确状态的框架异常归入内部错误。

领域异常传播和数据库冲突转换都可沿调用链验证，整体优于 80 分锚点所描述的同类路径经常混用策略。HTTP 状态误分类会影响客户端决策，未知故障又缺少服务端诊断线索，因此尚未达到 90 分锚点所要求的仅有偶发、轻微的不一致。

### server-AI-04.01 · 不支持的 HTTP 方法或媒体类型会被全局兜底处理为内部错误。

原始标识 `server/4/mvc_status_collapsed_to_500`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java>)。

证据

- `unexpected(Exception e)` 接管未专门映射的异常，只检查 `BusinessException` 和 `SQLException`，随后固定返回 `500 INTERNAL_ERROR`。`HttpRequestMethodNotSupportedException` 和 `HttpMediaTypeNotSupportedException` 均会走到该分支，原有的 405、415 状态及相关响应头随之丢失。

建议　在未知异常兜底前保留 Spring `ErrorResponse` 的状态码和响应头，并按现有 `Problem` 格式生成响应。通过 MVC 入口分别验证错误方法返回 405 和 `Allow`，错误媒体类型返回 415。

**复核结论**　请求通过 LocalRequestFilter 与 CSRF 后，未被指定 ExceptionHandler 接管的 MVC 异常进入 catch-all，后者没有保留 ErrorResponse 的状态与响应头。已先被来源、渠道或 CSRF 层拒绝的请求应保留原判定，不能泛化为所有方法不受支持的请求都会得到 500。

复核位置 [server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:133](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:133>)、[server/src/main/java/com/planloom/config/SecurityConfig.java:184](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java:184>)、[server/src/main/java/com/planloom/config/SecurityConfig.java:241](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java:241>)、[docs/engineering/code-structure.md:95](</Users/silas/workspace/planloom/docs/engineering/code-structure.md:95>)。

### server-AI-04.02 · 未知故障返回 500 时，服务端日志只留下最外层异常类名。

原始标识 `server/4/unexpected_failure_loses_cause`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java>)。

证据

- `unexpected` 遍历原因链后，以 `e.getClass().getSimpleName()` 作为唯一日志参数。两个来自不同调用点、具有不同底层原因的同类包装异常会留下相同记录，而客户端收到的也都是通用错误。

建议　保留通用客户端详情，在服务端错误日志中把 `e` 作为 throwable 参数传入，以记录抛出位置和原因链。

**复核结论**　服务端记录最外层异常简单类名的证据准确，客户端返回通用安全详情是既有设计。建议用可关联事件 ID、业务操作和允许公开的根异常类等结构化字段补足本机排障，并始终避免输出 SQL 参数、令牌和数据库路径。避免把通用 JSON 错误详情本身列为缺陷。

复核位置 [server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:146](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:146>)、[docs/engineering/code-structure.md:95](</Users/silas/workspace/planloom/docs/engineering/code-structure.md:95>)。

### server-AI-04.03 · 同一查询参数的格式错误能定位字段，范围错误却只标记为 `request`。

原始标识 `server/4/request_validation_loses_field`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java>)、[server/src/main/java/com/planloom/audit/controller/EntityHistoryController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/controller/EntityHistoryController.java>)。

证据

- `EntityHistoryController` 的 `limit` 是带 `@Min(1)`、`@Max(200)` 的整数。`invalidRequest` 从 `MethodArgumentTypeMismatchException` 提取参数名，却将 `HandlerMethodValidationException` 和 `ConstraintViolationException` 一律映射为单个 `FieldError("request", ...)`。因此无法解析的 `limit` 能标出字段，解析成功但越界的值则丢失字段位置。

建议　从方法校验结果或 constraint violation 的属性路径提取参数名，为每个失败参数生成现有的 `FieldError`。用同一 `limit` 的非整数和越界值验证两次响应都指向 `limit`。

## 05 · 命名质量（89/100，3 条）

维度 `naming_quality`。

目标删除和日计划发布流程中，开发者可以从调用点判断操作会预览、提交还是读取结果。目标生命周期服务的两个写入口偏离了这一习惯，日计划草稿编辑流程中也有个别名称只交代处理对象，省略了关键动作。

整体接近 90 分所描述的“多数名称准确，少数需要复查”。公共生命周期方法隐藏写入语义，比普通局部变量命名含糊更影响判断，但已核对的删除、发布和结果查询流程都有清楚的动作边界，不符合 80 分所描述的经常性阻碍。

### server-AI-05.01 · `goal` 和 `milestone` 两个公共方法没有表达提交生命周期动作的含义

原始标识 `server/5/lifecycle_write_methods_named_as_entities`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/goal/service/GoalLifecycleService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalLifecycleService.java>)、[server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java>)、[server/src/main/java/com/planloom/goal/controller/GoalLifecycleController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalLifecycleController.java>)。

证据

- `GoalLifecycleServiceImpl.java:107` 和 `:141` 定义的两个入口在首次请求时会创建待确认提议，或调用 `plan.execution().apply(operation)` 并写入审计记录。`goal` 和 `milestone` 都只指明实体。

建议　将服务入口分别改为 `submitGoalAction` 和 `submitMilestoneAction`，同步接口、实现和调用点。`submit` 可以涵盖直接执行和创建提议两条路径。

### server-AI-05.02 · `draftItemTag` 看似返回标签，实际返回经过标签校验和名称调整的草稿项

原始标识 `server/5/draft_item_tag_returns_item`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- 第 634 行把结果赋给 `Item verified`。第 644 行的实现对变化后的标签调用 `availableTag`，对非任务类条目用 `tag.name()` 重建 `Item`，其余路径返回原条目。

建议　将 `draftItemTag` 改为 `resolveDraftItemAfterTagChange`，使调用点直接说明返回对象和调整缘由。

### server-AI-05.03 · `active` 混淆了活动草稿查询与写入前置校验

原始标识 `server/5/active_hides_draft_precondition`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- 第 1475 行的 `active` 内部才调用真正按业务日期查询的 `drafts.active(...)`。外层方法还要求指定草稿仍是当前草稿、匹配可选版本且尚未过期，否则抛出异常。第 550、595、671 行均写作 `Draft active = active(draft, null)`。

建议　将外层方法改为 `requireActiveDraft`，参数 `id` 和 `expected` 改为 `draftId` 和 `expectedVersion`。保留底层查询名称。

## 06 · 抽象适切性（82/100，2 条）

维度 `abstraction_fitness`。

待确认变更的执行器让多个业务域复用提议与执行流程，计划项查询服务也能替调用方承担真实的版本选择和数据转换。抽象质量较弱的地方集中在两个边界：执行结果查询要求控制器掌握审计回放的匹配规则，生命周期预览则要求构造者掌握六个位置参数的排他关系。

整体略高于 80 分所代表的扎实但不均衡：跨模块契约已经展示了具体的复用收益，单实现的 Spring 服务也有承担业务策略的实例。回放契约的缺口重复出现在 11 个调用点，预览模型又允许构造出读取方法无法一致解释的状态，这两处降低了开发者仅凭类型正确调用接口的能力。

### server-AI-06.01 · 执行结果查询让控制器自行配对操作名、作用域和请求类型

原始标识 `server/6/execution_replay_identity_leaks`。置信度 `high`。复核分类 **证据成立，原结论已修正**。

涉及文件 [server/src/main/java/com/planloom/execution/controller/ExecutionController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java>)、[server/src/main/java/com/planloom/execution/service/ExecutionService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/ExecutionService.java>)、[server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java>)。

证据

- ExecutionService.java:48 声明 readWriteResult(String operationId, Object scope, String key, Object request)。ExecutionServiceImpl.java:219 直接将这些值交给 audit.replay，再把是否命中转换成 committed。
- ExecutionController.java:143 为 createUnplannedActivity 传入 target，第 187 行为 updateUnplannedActivity 传入 id(target)。包括执行片段和快速反馈在内的 11 处调用都在控制器中选择操作字符串。配错名称或作用域仍可编译，并可能把已提交操作显示为未提交。

建议　让每个受支持的写入操作与其结果查询共享一个带作用域类型和请求类型的回放定义，复用现有持久化操作名。控制器选择该定义并传入类型化参数，审计调用继续集中在服务内。

**复核结论**　11 处控制器的操作字符串与当前写入实现一致。新增或修改时存在对错 scope 或操作名的维护风险，但对于原幂等键已存在的操作，AuditServiceImpl 先按该键查记录，指纹不匹配会抛 422 IDEMPOTENCY_KEY_REUSED，并不会回复 committed=false。false 对应按键未命中。保留架构问题，修正错误结果描述。

复核位置 [server/src/main/java/com/planloom/execution/controller/ExecutionController.java:143](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:143>)、[server/src/main/java/com/planloom/execution/controller/ExecutionController.java:887](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:887>)、[server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:218](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:218>)、[server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:78](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:78>)。

### server-AI-06.02 · 生命周期预览模型将六选一约束交给构造者维护

原始标识 `server/6/lifecycle_preview_unchecked_variants`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [server/src/main/java/com/planloom/goal/model/vo/LifecycleProposalVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/model/vo/LifecycleProposalVO.java>)、[server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java>)。

证据

- GoalLifecycleExecutors.java:84–86 和 102–104 每次向构造器传入一个预览与五个 null。同一目标的暂停、恢复、取消字段类型相同，位置互换能够通过编译。
- LifecycleProposalVO.previewBasis() 在全部为空时抛出异常，在多项有值时只读取第一项。references() 经 mapRefs() 遍历所有有值的字段，因此两个方法对同一非法实例的解释不同。

建议　保留已持久化的六个 JSON 字段，在 record 的规范构造器中校验恰有一项非空。将按动作选择字段的构造逻辑收进目标和里程碑各自的命名工厂，使执行器直接传动作和对应类型的预览。

**复核结论**　源码所有新品构造点当前均选择一个非空字段；六个位置的内部不变量缺少强制校验。已批准接口按动作暴露相应顶层字段，历史已保存预览依赖这些字段，不能为内部结构风险直接换成不同 JSON 形状。带名称工厂或校验能保留外部契约。

复核位置 [server/src/main/java/com/planloom/goal/model/vo/LifecycleProposalVO.java:21](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/model/vo/LifecycleProposalVO.java:21>)、[server/src/main/java/com/planloom/goal/model/vo/LifecycleProposalVO.java:28](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/model/vo/LifecycleProposalVO.java:28>)、[server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java:84](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java:84>)、[docs/contracts/openapi.yaml:16558](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:16558>)。

## 07 · 依赖健康（92/100，1 条）

维度 `dependency_health`。

主要框架依赖的版本集中管理，分页、迁移和可空字段处理都能追溯到具体生产行为。最明显的冗余是 Hutool，其实际用途集中在两个可以逐调用点核对语义的基础操作上。

依赖选择符合 90 分档描述的整体健康、存在局部体积问题。Hutool 的使用范围有限，可以独立清理；本次检查没有发现足以影响主要框架演进的版本冲突。

### server-AI-07.01 · 四个生产服务仅为相等比较和一次整数校验引入约 1.5 MiB 的 `hutool-core`。

原始标识 `server/7/hutool_for_equality_and_long_check`。置信度 `high`。复核分类 **符合已批准设计**。

涉及文件 [server/pom.xml](</Users/silas/workspace/planloom/server/pom.xml>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)、[server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java>)、[server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java>)、[server/src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java>)。

证据

- `BusinessDayServiceImpl.java:142` 用 `ObjectUtil.notEqual` 比较日期。其余三个服务也使用该工具比较标识、记录或变更前后的字段值。
- `DayPlanServiceImpl.java:509` 使用 `NumberUtil.isLong(rawTag)` 校验，随后在同一分支使用 `Long.valueOf(rawTag)`。这是生产代码中唯一的 `NumberUtil` 调用。

建议　逐处核对比较值的实际类型，对语义一致的调用使用 `Objects.equals` 或其取反，尤其确认动态字段是否涉及特殊数值相等规则。将 `rawTag` 解析一次，保持空值、非法输入和溢出时现有的 HTTP 400 响应，再移除 `hutool-core` 及其版本属性。

**复核结论**　ADR 0005:20 和代码结构规范:200 明确规定语义匹配时优先 Hutool（至少 hutool-core）。体积是已批准技术选型的可复核成本，不应直接建议移除。且 NumberUtil 除 isLong(rawTag) 外，DayPlanServiceImpl.java:484 另有 NumberUtil::isLong。

复核位置 [docs/adr/0005-backend-runtime-and-persistence.md:20](</Users/silas/workspace/planloom/docs/adr/0005-backend-runtime-and-persistence.md:20>)、[docs/engineering/code-structure.md:200](</Users/silas/workspace/planloom/docs/engineering/code-structure.md:200>)、[server/pom.xml:87](</Users/silas/workspace/planloom/server/pom.xml:87>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:484](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:484>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:509](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:509>)。

## 08 · 局部实现（84/100，2 条）

维度 `low_level_elegance`。

时间校验和删除限制计算的内部结构清楚，读者可以分别核对边界条件和结果的修改范围。较费力的地方集中在冲突计算的数据准备，以及非计划活动视图对操作权限的多次改写。

整体介于 80 分的「扎实但不均衡」和 90 分的「仅有孤立粗糙处」之间。冲突重载的问题局限在两个可直接删除的中间层，但活动视图中的覆盖顺序影响计时、作废、复习和 MCP 多种情况，维护成本比一次多余跳转更高。

### server-AI-08.01 · 两个只被上一层调用的 conflicts 重载分散了数据准备步骤

原始标识 `server/8/conflict_overload_ladder`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- 第 385、713 行调用双参数入口，第 1080、1354 行直接传入全部五个参数。三参数和四参数版本仅在第 1699、1704 行被上一层调用，每层只补充一次查询结果。

建议　保留双参数和五参数入口。在双参数版本中按现有顺序取得 lookupTags、draftTaskFacts、planningFacts 的结果，再调用五参数版本，删除两个中间重载。

### server-AI-08.02 · activityView 多次改写已选操作，操作优先级依赖语句顺序

原始标识 `server/8/activity_actions_rewritten_after_selection`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java>)。

证据

- 第 1668 行开始的 activityView 根据 voided 和 running 添加 DELETE、VOID 或 TIMER_RUNNING。activityReviewPassActions 随后删除 DELETE、VOID 和原有的 VOID 阻止原因，并写入 CARRIES_REVIEW_PASS。
- MCP 对 START_TIMER 的限制位于计时分支内部，对其他操作的限制位于方法末尾的两次 removeIf。读者需要查看两个位置才能确定该模式返回的操作。

建议　把操作计算从视图构造中提取出来。先处理 MCP 仅展示 EDIT_DISPOSITION 的规则；在普通模式下，直接按 carried、voided、running 的现有优先级计算 VOID 和 DELETE 的最终状态。保留当前输出顺序，并核对携带复习通过记录且计时中的组合。

## 09 · 模块协作（81/100，3 条）

维度 `mid_level_elegance`。

普通 HTTP 操作容易沿着控制器追踪到业务服务，待确认变更也有清楚的事务和状态边界。需要同时维护写入与回读、列表与确认、提交与重算时，开发者必须跨文件核对操作身份、业务条件和数据类型。

整体接近 80 分的“扎实但不均衡”：常规委托直接，审核流程的状态推进也能从一处读懂。三处需要调用方自行维持的一致性约定都涉及成对演进的生产路径，摩擦程度超过 90 分锚点所指的少数轻微问题。

### server-AI-09.01 · 回执查询要求控制器复述写入服务使用的审计操作名和作用域。

原始标识 `server/9/execution_receipt_identity`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [server/src/main/java/com/planloom/execution/controller/ExecutionController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java>)、[server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java>)。

证据

- `readCreateUnplannedActivityResult` 传入 `"createUnplannedActivity"` 和 `LocalDate`，`readCreatePlanItemExecutionSegmentResult` 传入 `"createPlanItemExecutionSegment"` 和解析后的数字 ID。对应写入分别在 `ExecutionServiceImpl` 第 432、1128 行独立指定相同的操作名和作用域。
- `readWriteResult(String operationId, Object scope, String key, Object request)` 把这些参数直接传给 `audit.replay`。当前样例配对一致，但修改任一端时，编译器无法发现操作名或作用域配对错误。

建议　沿用同一服务中 `readStartPlanItemTimerResult` 的做法，给控制器提供按业务操作命名、目标和请求类型明确的回读入口。让写入和对应回读在服务内共用操作名，保留已有审计记录使用的字符串值。

**复核结论**　两条共用 readWriteResult 协议，本批明确记录正确现状。保留此更谨慎的佐证与上一批的修正，已有幂等键指纹错误实际是 422。 关联 `server/6/execution_replay_identity_leaks`。

复核位置 [server/src/main/java/com/planloom/execution/controller/ExecutionController.java:143](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:143>)、[server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:84](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:84>)。

### server-AI-09.02 · 阶段切换的审核列表和确认操作各自实现阻断规则。

原始标识 `server/9/phase_switch_block_policy_split`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java>)、[server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java>)。

证据

- `PendingChangeServiceImpl.views` 按 `PHASE_SWITCH` 筛选提议，把通用预览强转为 `ProposalVO`，提取待完成阶段并批量读取证据。`phaseSwitchBlock` 再检查目标状态和证据有效性。
- `PhaseSwitchExecutor` 第 92–111 行在准备执行时再次检查这些条件，同样按顺序产生 `GOAL_NOT_ACTIVE` 或 `EVIDENCE_MISSING`。变更阻断优先级需要同步修改两处，否则页面可用动作和确认结果可能分歧。

建议　在阶段切换业务代码中保留一个纯判定函数，输入目标是否活跃及相关证据是否有效，返回阻断原因。列表继续批量读取证据，确认继续在事务内读取最新事实，两条路径共用判定函数。

**复核结论**　同一组待确认列表派送和实际执行器的重叠规则。当前阻断判定与优先级一致，仅保存一项维护风险。 关联 `server/1/phase_switch_block_policy_split`。

复核位置 [server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java>)、[server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java:92](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java:92>)。

### server-AI-09.03 · 提交提议时，调用方必须手动配对变更类型、参数记录和预览类型。

原始标识 `server/9/proposal_payload_executor_pairing`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/pendingchange/service/PendingChangeService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/PendingChangeService.java>)、[server/src/main/java/com/planloom/pendingchange/service/PendingChangeExecutor.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/PendingChangeExecutor.java>)、[server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java>)、[server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java>)。

证据

- `PendingChangeExecutor<P,V>` 已经声明参数和预览的对应关系，但 `PendingChangeService.propose(Proposal, Record, Prepared<?>, Instant)` 丢失了这层关系。`GoalLifecycleServiceImpl.propose` 分别提供 `action.type(goal)`、新建的 `Payload` 和传入的 `Prepared<?>`。
- 保存时按 `proposal.type()` 选择执行器并转换预览，却直接序列化 `payload`。直到 `assess` 才用所选执行器的 `payloadType()` 反序列化。接入新提议时，错配的参数记录可以通过提交接口的编译检查。

建议　让提交方法接收对应的 `PendingChangeExecutor<P,V>`、`P` 和 `Prepared<V>`，直接从执行器取得变更类型并保存预览。这样调用方少传一个独立的类型选择，编译器也能在提交处检查参数与预览的配对。

## 10 · 测试策略（85/100，3 条）

维度 `test_strategy`。

开发者修改计划、任务或工作空间恢复逻辑时，有跨越 HTTP、服务和 SQLite 的用例检查用户最终看到的数据。保障程度在安装器边界明显下降，少数并发与时钟测试还会因保持行为不变的实现重构而失效。

真实数据库上的失败注入、竞争写入和重启恢复使整体表现优于 80 分所描述的水平。安装器协议的成功与失败路径均缺少仓库内验证，加上两个测试同步点依赖实现细节，尚未达到 90 分所要求的仅有轻微策略缺口。

### server-AI-10.01 · 安装器进程返回的数据如何映射为服务端结果，缺少契约测试

原始标识 `server/10/installer_process_contract_uncovered`。置信度 `high`。复核分类 **证据成立，原结论已修正**。

涉及文件 [server/src/main/java/com/planloom/integration/controller/IntegrationController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/integration/controller/IntegrationController.java>)、[server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java>)。

证据

- status() 对无法解析的安装器结果返回 UNKNOWN；install() 对同类失败抛出 INTEGRATION_INSTALLER_UNAVAILABLE。install() 还过滤未请求或状态不一致的条目，并在 finally 中释放并发安装标记。
- 在 src/test 的 Java 用例和运行时脚本中未找到调用安装接口、IntegrationService 或断言安装器失败结果的用例。其他模块的 MCP 请求使用已有令牌，不经过安装流程。

建议　在临时应用目录放置可控制输出的安装器替身，通过 IntegrationController 的 HTTP 入口验证有效结果、无效输出和混入未请求条目的结果。让一次安装失败后再提交一次有效请求，检查失败后的重试契约。

**复核结论**　不能表述为安装 HTTP/进程契约没有测试。整库已有 Playwright 真打包 JAR 的直接 HTTP 快照，覆盖 UNKNOWN/安装器不可用、真实安装结果、并发拒绝、非法请求，以及客户端 CLI 执行失败和 UNCONFIRMED。可进一步核对指定异常输入，例如安装器 stdout 无效 JSON、额外/状态不符回执、finally 后下一次安装是否可用；没有在已读快照中看到这些分支的明确用例。保留现有跨包测试，不重复写覆盖同一行为的 Java 测试。

复核位置 [web/tests/integrations.spec.ts:11](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:11>)、[web/tests/integrations.spec.ts:114](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:114>)、[web/tests/integrations.spec.ts:376](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:376>)、[web/tests/expected/integration-http-unavailable.json:35](</Users/silas/workspace/planloom/web/tests/expected/integration-http-unavailable.json:35>)、[web/tests/expected/integration-http-install.json:59](</Users/silas/workspace/planloom/web/tests/expected/integration-http-install.json:59>)、[server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:142](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:142>)。

### server-AI-10.02 · 阶段图并发测试用递归查询的 CTE 名称识别同步点

原始标识 `server/10/phase_race_depends_on_cte_name`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/test/java/com/planloom/goal/GoalTransactionTest.java](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/goal/GoalTransactionTest.java>)。

证据

- PHASE_GRAPH_SQL 固定为 `with recursive edges`。测试用 startsWith(PHASE_GRAPH_SQL) 选择被观测语句、触发并发协调，并将匹配语句标记为图校验。
- 仅重命名 CTE 就会使同步条件失配，即使事务模式、环路判断和最终持久化结果完全相同。

建议　用第一个请求已取得 SQLite 写锁和第二个写连接进入 busy handler 作为并发同步点。继续断言请求结果、最终图无环及事务连接身份，使等价的递归查询重写也能通过。

### server-AI-10.03 · 打包版请求时钟测试依赖服务实现类名和 JVM 方法签名

原始标识 `server/10/clock_contract_depends_on_jdi_signature`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/test/runtime/ClockSampleBreakpoint.java](</Users/silas/workspace/planloom/server/src/test/runtime/ClockSampleBreakpoint.java>)、[server/src/test/runtime/setup_http.py](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py>)、[server/src/main/java/com/planloom/settings/service/impl/BusinessDaySettingsServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/BusinessDaySettingsServiceImpl.java>)。

证据

- ClockSampleBreakpoint 通过 JDI 筛选 BusinessDaySettingsServiceImpl，仅在进入名为 read 且签名以 `(Z)` 开头的方法时发出 `PAUSED CLOCK`。setup_http.py 等待该信号后才切换测试时钟。
- 若把 read(boolean) 拆成两个入口，HTTP 响应和每请求采样一次的行为均可保持，脚本却无法到达切换时钟的步骤。

建议　把请求中途变更时间的验证移到可注入时钟的请求集成测试，令时钟在连续采样时跨过业务日边界，同时断言采样次数和响应日期。打包版脚本保留通过时钟文件验证相邻请求读取新时间的断言。

## 11 · API 接口一致性（87/100，2 条）

维度 `api_surface_coherence`。

开发者可以在多个模块沿用相同的成功响应和幂等键处理方式。待确认变更的 HTTP 接口还清楚描述了并发状态变化，但底层服务把三个动作合并成一个方法，丢失了 HTTP 入口原本清晰的参数约束。

整体接近 90 分的“多数接口一致”档，尤其是确认操作明确区分了 HTTP 成功与业务变更实际生效。两个缺陷集中在特定边界：服务调用者需要自行保证动作与参数匹配，客户端也无法在两个相似的筛选接口上复用完整的字段错误处理。

### server-AI-11.01 · review 允许传入 REJECT 和 null，执行拒绝时会解引用空对象

原始标识 `server/11/pending_review_action_dependent_input`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [server/src/main/java/com/planloom/pendingchange/service/PendingChangeService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/PendingChangeService.java>)、[server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java>)、[server/src/main/java/com/planloom/pendingchange/controller/PendingChangeController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/controller/PendingChangeController.java>)。

证据

- PendingChangeService.java:99 的 review(long id, PendingChangeAction action, RejectPendingChangeDTO input, String key) 对三个动作公开同一组参数。控制器在确认和重新校验时显式传 null，只有拒绝时传 DTO。
- PendingChangeServiceImpl.java:230 在 REJECT 分支直接调用 input.reason()。拒绝理由本身允许为空，但传入空 DTO 引用会导致 NullPointerException。现有 HTTP 控制器传入必需的请求体，风险位于公开的 Java 服务入口。

建议　把服务入口拆成 confirm(id, key)、revalidate(id, key) 和 reject(id, input, key)，在 reject 入口明确要求 input 非空。三个方法可以继续复用现有的私有执行逻辑。

**复核结论**　允许 null 的统一 Java 服务入口表达不出拒绝动作需要 DTO。正常 HTTP 拒绝已提供必需请求体，不存在本报告证实的客户端触发 NPE 或越权。应保持确认、重检与拒绝原有的服务权限与请求 DTO 契约。

复核位置 [server/src/main/java/com/planloom/pendingchange/service/PendingChangeService.java:99](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/PendingChangeService.java:99>)、[server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java:230](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java:230>)。

### server-AI-11.02 · 相同的目标筛选参数缺失时，两个列表接口返回不同的字段错误信息

原始标识 `server/11/paired_filter_error_shape`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/decision/controller/DecisionController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/decision/controller/DecisionController.java>)、[server/src/main/java/com/planloom/pendingchange/controller/PendingChangeController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/controller/PendingChangeController.java>)。

证据

- DecisionController.java:72 根据缺失的是 targetType 还是 targetId 调用 invalid，后者通过 fieldErrors 标明字段。
- PendingChangeController.java:65 把缺少配对参数与 status 无效合并为同一分支，两种情形都只返回“待确认变更筛选条件无效”。即使客户端只漏传 targetId，也无法从该响应读出应修正的字段。

建议　在 listPendingChanges 中分别处理配对参数缺失和状态列表无效，沿用 DecisionController 的 FieldError 结构，保留现有 HTTP 400 与 VALIDATION_FAILED。

## 12 · 授权一致性（95/100，1 条）

维度 `authorization_consistency`。

开发者可以从控制器注解判断路由允许哪个渠道调用，并沿同一个已校验的渠道标志追踪共享操作。在目标和里程碑生命周期中，提议、确认与实际写入的边界一致。执行域有一处权限说明已落后于实际路由。

集中校验凭据、从处理方法提取权限，以及在业务层保留 Web 确认边界，使整体表现高于 90 分的「大体一致」锚点。已确认的问题局限于一处会误导权限审查的接口说明，静态审查未发现这两项处置写入之间存在运行时授权冲突。

### server-AI-12.01 · 执行域接口说明将计划项处置列为唯一 MCP 写操作，遗漏计划外活动处置。

原始标识 `server/12/stale_execution_mcp_write_contract`。置信度 `high`。复核分类 **文档问题**。

涉及文件 [server/src/main/java/com/planloom/execution/controller/ExecutionController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java>)。

证据

- `updatePlanItemDisposition` 的 `@Operation` 使用了 “the only execution-side write MCP may perform”，该方法标注 `@McpTool(value = "update_plan_item_disposition", mcpOnly = true)`。
- `updateUnplannedActivityDisposition` 同样标注 `mcpOnly = true`，其说明也明确要求 MCP 渠道。它调用 `execution.updateUnplannedActivityDisposition` 写入关联任务的活动处置意愿。

建议　删除 `updatePlanItemDisposition` 说明中的唯一性断言，保留该方法的 MCP 专属限制、计划项适用范围和版本冲突语义。

**复核结论**　过时的 only execution-side write 是 Controller 的 @Operation 以及 OpenAPI:1278 的文字错误。已批准 API 草案明确允许处置意愿写入计划项或关联任务的计划外活动；后者在 OpenAPI:2786 也明确登记 MCP-only。因此修复应校正两处说明，保留两个明确授权写接口的运行时权限边界。

复核位置 [server/src/main/java/com/planloom/execution/controller/ExecutionController.java:202](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:202>)、[server/src/main/java/com/planloom/execution/controller/ExecutionController.java:346](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:346>)、[docs/contracts/openapi.yaml:1278](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:1278>)、[docs/contracts/openapi.yaml:2786](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:2786>)、[.scratch/planloom-clarify/issues/15-api-draft.md:15](</Users/silas/workspace/planloom/.scratch/planloom-clarify/issues/15-api-draft.md:15>)。

## 13 · 机械生成式冗余（89/100，2 条）

维度 `ai_generated_debt`。

审计接口把版本边界和幂等重放语义写得具体，生命周期执行器也能用短小的注册方法表达业务差异。阅读负担主要集中在执行回执接口：连续读几个方法时，最需要辨认的目标资源反而藏在路由注解里。

整体符合 90 分附近的“主体清晰、局部存在样板”锚点。回执模板在一个控制器内出现 11 次，日计划又有一处跨层复制的错误映射，足以影响局部维护，但在核查的审计和生命周期代码中，开发者可以直接读到业务规则。

### server-AI-13.01 · 11 个回执查询重复描述通用参数，却省略了各接口最重要的目标资源差异

原始标识 `server/13/receipt_lookup_template_hides_target`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [server/src/main/java/com/planloom/execution/controller/ExecutionController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java>)。

证据

- 第 770 行和第 805 行的 Javadoc 都写着“@param target 原请求的路径参数”。readCreateQuickFeedbackResult 接收 planItemId，readUpdateQuickFeedbackResult 接收 quickFeedbackId，两个方法体都只显示 id(target)。
- 同一句 @param target 在该文件共出现 11 次。共用的 RESULT_DESCRIPTION 已经解释客户端须提交原始目标、幂等键和请求体。

建议　让各方法的 Java 形参沿用已有路径变量名，例如 planItemId 和 quickFeedbackId，并保留现有路由、校验及 OpenAPI 说明。删减重复的通用参数注释，只在回执语义有差异时补充方法说明。

**复核结论**　该发现针对说明未明确区分 11 个回执目标，和 server/6/execution_replay_identity_leaks 共享入口但关注 Javadoc 而非类型耦合。主报告可作为同一执行回执主题的注释证据，保留独立原始 ID。

复核位置 [server/src/main/java/com/planloom/execution/controller/ExecutionController.java:770](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:770>)、[server/src/main/java/com/planloom/execution/controller/ExecutionController.java:805](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:805>)。

### server-AI-13.02 · 日计划控制器和服务各自维护同一段 ID 解析与错误映射

原始标识 `server/13/dayplan_duplicate_id_error_mapping`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/dayplan/controller/DayPlanController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/controller/DayPlanController.java>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- 两处 id(String raw) 均调用 Long.parseLong(raw)，捕获 NumberFormatException，并返回 HTTP 400、VALIDATION_FAILED 和“ID 超出有效范围”。控制器第 478 行直接构造 BusinessException，服务第 2341 行通过 error 构造同一异常。

建议　让两组调用点复用一个日计划 ID 解析方法，保留现有校验、状态码、业务码和错误文案，使错误契约只需维护一次。

## 14 · 迁移完整性（98/100，0 条）

维度 `incomplete_migration`。

目标生命周期代码为新提议提供单一写入格式，并在复核时识别历史数据。执行记录中最显眼的 `legacy` 调用保留了具体的 HTTP 响应行为，调用方和契约测试都能解释它为何存在。

新旧提议格式的分界可从代码直接判断，旧响应标题也有契约证据支撑，整体接近 100 分所代表的示范水平。评分保留少量余地，因为现有证据对旧标题各调用点的覆盖有限；本次未确认需要清理的迁移残留。

## 15 · 包与目录组织（81/100，3 条）

维度 `package_organization`。

查找某项功能时，一级领域包通常能直接给出入口；定位到领域内部后，草稿历史、排程冲突和生命周期执行等变更的文件范围就较难从目录判断。最明显的跨域例外是错误响应，维护一个领域的错误详情还需要了解 common 对业务类型的引用。

整体接近 80 分的“结构可靠但局部不均衡”锚点。领域入口和命名足以支持日常导航，问题集中在几个增长较快的目录和一个共享契约；但目标生命周期的两条执行路径及五个领域对错误响应的影响，已经超出 90 分所指的零星放置偏差。

### server-AI-15.01 · 目标生命周期的事务入口和执行规则没有共同的实现目录

原始标识 `server/15/goal_lifecycle_split_by_implementation_role`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java>)、[server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java>)、[server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java>)、[server/src/main/java/com/planloom/goal/service/impl/GoalCompletionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalCompletionServiceImpl.java>)。

证据

- goal/service 有 22 个直接文件，另有 8 个类位于 impl。GoalLifecycleServiceImpl 调用 GoalLifecycleCore.requireVersion；处理待确认操作的 GoalLifecycleExecutors 也依赖同一个 core，却与服务接口放在一起。追踪直接执行和提议执行是否使用相同版本校验，需要跨两个目录。
- GoalCompletionServiceImpl 和 OutcomeEvidenceServiceImpl 也使用 GoalLifecycleCore。移动生命周期代码时，这两个调用方仍需要能访问共享校验。

建议　先保留 goal/service 中面向调用方的接口，把 GoalLifecycleCore、GoalLifecycleReferences 和 GoalLifecycleExecutors 一起移入 goal/service/lifecycle；再移动 GoalLifecycleServiceImpl 和对应的预览实现。用 IDE 的 Move Package/Class 同步更新 package、普通 import 和嵌套类型 import，再用 `rg -n 'GoalLifecycle(Core|References|Executors|ServiceImpl|PreviewService)' src` 核对剩余引用。每阶段执行 `./mvnw -Dtest=GoalTransactionTest test`，最后执行 `./mvnw test`。

**复核结论**　查找生命周期共享逻辑时确实跨越多个辅助类和 impl，但项目明确要求普通 Service 实现放在 service/impl。盲审建议把 GoalLifecycleServiceImpl 移到同级 service/lifecycle 与约定冲突。应在现有实现目录下讨论内部职责或收拢辅助件，或先取得规范变更决定；作目录观察时保留实际跨多个用例的关系。

复核位置 [docs/engineering/code-structure.md:81](</Users/silas/workspace/planloom/docs/engineering/code-structure.md:81>)、[server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java:175](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java:175>)、[server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:118](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:118>)。

### server-AI-15.02 · 草稿历史、正式版本、排程冲突和删除预览只能靠文件名区分归属

原始标识 `server/15/response_model_families_share_flat_packages`。置信度 `medium`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/dayplan/model/vo/DraftHistoryPageVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/model/vo/DraftHistoryPageVO.java>)、[server/src/main/java/com/planloom/dayplan/model/vo/PlanVersionPageVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/model/vo/PlanVersionPageVO.java>)、[server/src/main/java/com/planloom/dayplan/model/vo/SchedulingConflictVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/model/vo/SchedulingConflictVO.java>)、[server/src/main/java/com/planloom/goal/model/vo/GoalDetailVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/model/vo/GoalDetailVO.java>)、[server/src/main/java/com/planloom/goal/model/vo/PhaseDeletionPreviewVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/model/vo/PhaseDeletionPreviewVO.java>)。

证据

- 在日计划的 36 个同级文件中，两个分页记录分别引用 DraftHistoryVO 和 PlanVersionVO；SchedulingConflictVO 则组合六种冲突明细。它们已经构成三组可从字段类型直接辨认的契约。
- 在目标的 30 个同级文件中，GoalDetailVO 聚合目标头、阶段、里程碑和进度；PhaseDeletionPreviewVO 描述删除阻断、将移除的前置关系和残留影响。查找一次删除预览涉及的类型时，目录给出的范围与整个目标读模型相同。

建议　先把 SchedulingConflictVO 及其六种明细一起移到 dayplan/model/vo/conflict，再分别把草稿历史和正式版本系列移到同级 draft、version 子包。随后将目标删除预览及仅用于删除的明细移到 goal/model/vo/deletion；保留跨用途引用类型原位。每组用 Java Move 重构更新 package 和所有引用，用 `rg -n 'import com\.planloom\.(dayplan|goal)\.model\.vo\.' src` 复核，执行 `./mvnw -Dtest=DayPlanContractTest,GoalTransactionTest test` 检查调用方编译和对外契约。

### server-AI-15.03 · 共享异常机制依赖具体领域的响应模型，领域专属错误详情也落在 common

原始标识 `server/15/common_error_contract_owns_feature_details`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [server/src/main/java/com/planloom/common/exception/Problem.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/Problem.java>)、[server/src/main/java/com/planloom/common/exception/BusinessException.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/BusinessException.java>)、[server/src/main/java/com/planloom/common/exception/LaunchModeFailure.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/LaunchModeFailure.java>)、[server/src/main/java/com/planloom/common/exception/ProblemActivityTagReferences.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/ProblemActivityTagReferences.java>)、[server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java>)、[server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java>)。

证据

- BusinessException 通过 Consumer<Problem> 填充错误详情。Problem 又直接导入 dayplan、execution、schedule、settings、task 的具体类型，其中还包括嵌套在任务详情响应里的 PredecessorVO。修改该嵌套类型时，共享异常包也成为编译期调用方。
- LaunchModeFailure 的生产源码引用只出现在它自身、Problem 和 LaunchConfiguration；ProblemActivityTagReferences 同样只出现在它自身、Problem 和 ScheduleServiceImpl。二者的业务维护位置可以从生产者明确判定。

建议　先用 Java Move 重构将 LaunchModeFailure 和 ProblemActivityTagReferences 分别放到 settings/model/vo 和 schedule/model/vo，并更新 import。随后从这两个生产者开始，将领域错误字段的组装移回对应领域，让共享响应只负责标准字段和扩展字段的扁平序列化；分批迁移其余字段后移除 Problem 对具体业务 VO 的 import。每批用 `rg -n '^import com\.planloom\.(settings|schedule|task|execution|dayplan)\.' src/main/java/com/planloom/common/exception/Problem.java` 核对剩余依赖，并用 `./mvnw test` 验证，重点比对错误 JSON 的字段名、层级和空值行为。

**复核结论**　与已记同一共享异常与领域耦合，多出两个可定位的详情类。迁移位置和字段构造须仍保留单一手写、类型化 Problem 以及既有 JSON 属性。ADR 0012 不允许以无约束扩展 map 或统一新包装器解决。 关联 `server/2/common_problem_owns_feature_details`。

复核位置 [server/src/main/java/com/planloom/common/exception/Problem.java:37](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/Problem.java:37>)、[server/src/main/java/com/planloom/common/exception/Problem.java:51](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/Problem.java:51>)、[docs/adr/0012-result-wrapper-and-api-model-naming.md:20](</Users/silas/workspace/planloom/docs/adr/0012-result-wrapper-and-api-model-naming.md:20>)。

## 16 · 初始化耦合（89/100，2 条）

维度 `initialization_coupling`。

主要启动依赖可从显式调用顺序读出，尤其是工作空间恢复、数据库检查和连接池激活。开发者在同一 JVM 中替换运行环境，或在迁移期间并存两个执行器实现时，仍需留意类加载时机和注册顺序。

整体接近 90 分的稳定档：正常启动路径明确，事务启动所需的临时状态也有可靠的清理边界。两处缺陷分别影响上下文隔离和执行器替换，均有具体触发条件，尚无证据表明常规启动需要普遍依赖人工排序。

### server-AI-16.01 · 工作空间路径展开和搬迁检查在不同时间读取用户主目录

原始标识 `server/16/workspace_home_class_snapshot`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java>)、[server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java>)、[server/src/main/java/com/planloom/config/LocalEnvironment.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/LocalEnvironment.java>)。

证据

- `PlanningSpaceServiceImpl.java:49` 在类初始化时保存 `USER_HOME`，随后用它计算默认工作空间、展开 `~/` 并缩短显示路径。
- `WorkspaceRelocation.java:50` 和 `:58` 在调用期间读取 `System.getProperty("user.home")`。即使在同一 JVM 内创建新的 Spring 上下文，先前加载的 `PlanningSpaceServiceImpl` 仍使用旧值。

建议　将 `LocalEnvironment` 构造函数已读取的用户主目录保存为实例字段，供路径展开、显示和搬迁检查共同使用。保留 `home()` 表示应用目录的现有语义，使 `PLANLOOM_HOME` 和用户主目录仍可分别配置。

**复核结论**　类初始化捕获 USER_HOME 与重定位实时读取 JVM 属性的区分成立。在获批的每用户本地服务、切换规划空间需启动新进程的入口，未确认 user.home 在 JVM 运行时被业务操作改变。保留对测试隔离与未来配置一致性的影响，不写成会搬迁/丢失用户数据。

复核位置 [server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:49](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:49>)、[server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java:50](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java:50>)、[server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java:58](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java:58>)、[docs/adr/0015-planning-space-auto-provisioning.md:12](</Users/silas/workspace/planloom/docs/adr/0015-planning-space-auto-provisioning.md:12>)。

### server-AI-16.02 · 重复注册同一待变更类型时，列表顺序决定实际执行器

原始标识 `server/16/pending_executor_registration_order`。置信度 `medium`。复核分类 **预防性改进**。

涉及文件 [server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java>)、[server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalLifecycleExecutors.java>)。

证据

- `GoalLifecycleExecutors` 通过多个 `@Bean` 方法注册按 `PendingChangeType` 区分的执行器。`PendingChangeServiceImpl.java:67` 接收执行器列表，`:281` 用 `filter(...).findFirst()` 选择处理者。
- 两个 Bean 声明相同类型时，后者会被静默忽略。这是注册契约的缺口；本次审查未确认当前部署存在重复注册。

建议　在构造 `PendingChangeServiceImpl` 时将注入列表转换为以 `PendingChangeType` 为键的只读映射，并在发现重复键时报告冲突类型和两个实现。后续分派直接按键查询。

**复核结论**　列表查找 first 表达对 Spring 发现顺序的隐式依赖，重复类型未做主动诊断。盲审也没有发现当前重复；可以在已知被选择的执行器上测试注册类型唯一，避免宣称目前错误权限或真实执行错位。

复核位置 [server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java:67](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java:67>)、[server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java:281](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java:281>)。

## 17 · 设计一致性（83/100，2 条）

维度 `design_coherence`。

任务依赖输入和待变更审核都给开发者提供了容易识别的业务边界。职责最难追踪的是日计划的草稿差异计算，而目标与任务列表的共同解析约定散落在两个控制器中。

整体接近 80 分的“扎实但不均衡”档。明确的输入类型和审核状态约束使主要调用路径容易理解，但修改草稿差异规则或公共查询约定时，仍需跨越本可分开的职责或同步两份实现。

**自动线索的盲审复核（原记录已列在机械附录）**

- [server/src/main/java/com/planloom/goal/model/dto/CreateGoalTaskDependencyDTO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/model/dto/CreateGoalTaskDependencyDTO.java>) · dismissed · CreateGoalTaskDTO 直接使用同包的 CreateGoalTaskDependencyDTO 表达嵌套依赖。
- [server/src/main/java/com/planloom/task/mapper/TaskGoalPeriodMapper.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/mapper/TaskGoalPeriodMapper.java>) · dismissed · TaskGoalPeriodMapper 带有 @Mapper，且两个生产服务直接引用它。
- [server/src/main/java/com/planloom/task/model/dto/TaskAttributionDTO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/dto/TaskAttributionDTO.java>) · dismissed · TaskRouteAttributionService 和 GoalServiceImpl 都使用 TaskAttributionDTO。
- [server/src/main/java/com/planloom/task/model/dto/TaskDependencyDTO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/dto/TaskDependencyDTO.java>) · dismissed · TaskServiceImpl.dependency 接收 TaskDependencyDTO 并构造持久化依赖边。
- [server/src/main/java/com/planloom/task/model/entity/TaskDependency.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/entity/TaskDependency.java>) · dismissed · TaskDependency 同时用于任务图处理和 TaskServiceImpl 的关系更新。
- [server/src/main/java/com/planloom/task/model/vo/TaskListVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/vo/TaskListVO.java>) · dismissed · TaskQueryService 与 TaskService 的列表接口显式返回 TaskListVO。
- [server/src/main/java/com/planloom/task/model/vo/TaskVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/vo/TaskVO.java>) · dismissed · TaskServiceImpl.create 和 createIndependent 的返回类型都是 TaskVO。

### server-AI-17.01 · 草稿差异的历史数据加载、字段比较和响应组装集中在一个方法里

原始标识 `server/17/draft_diff_mixes_loading_comparison_and_rendering`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- 第 1132 行的 draftDiff 先回溯 WEB 修订以确定基线，随后调用 draftSnapshots、historicalPlanFacts、planningFacts 和 lookupTags 准备展示所需的数据。
- 同一方法接着逐项比较时间、类型、任务、复习轮次与标签，一边更新 added、moved、changed 计数，一边创建 DraftItemChangeVO。删除项再走一次单独的组装循环。
- 例如 TASK 分支同时决定是否计为字段变更、查找变更来源，并把旧任务转换为展示引用。这三个决定的修改原因不同。

建议　以已加载的基线快照和当前快照为边界，提取只负责比较的函数，返回条目标识、变化种类和字段。按比较结果统计摘要，并在组装响应时补充来源、标签与任务引用。保留现有对移动项、字段变更次数和删除项的分别计数。

### server-AI-17.02 · 目标与任务列表分别维护相同的 HTTP 查询参数解析规则

原始标识 `server/17/goal_task_duplicate_query_grammar`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [server/src/main/java/com/planloom/goal/controller/GoalController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java>)、[server/src/main/java/com/planloom/task/controller/TaskController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java>)。

证据

- 从 GoalController 第 155 行及 TaskController 第 516 行开始，两处的 scalar 都拒绝重复或空标量，date 都先检查格式再解析日期，enumList 都拒绝重复值。
- 两处还分别实现 enumValue、fromEnum 和 invalid，最终都生成相同的 VALIDATION_FAILED 与字段错误。这是一套完整的请求解析约定，修改任意一份都会影响两个列表入口的一致性。

建议　将标量、日期和枚举解析及其字段错误构造放到一个共享的查询参数读取类。各控制器继续声明自己接受的字段、默认排序、筛选条件和标识符规则。

**复核结论**　两列表共享日期及查询参数解析的重复边界有代码证据。不能共享布尔缺失处理而改变 task/schedulable 的三态逻辑，见 server/3/nullable_task_flag_name。收敛等价原语即可。

复核位置 [server/src/main/java/com/planloom/goal/controller/GoalController.java:155](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java:155>)、[server/src/main/java/com/planloom/task/controller/TaskController.java:516](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java:516>)。

## 18 · 契约一致性（88/100，2 条）

维度 `contract_coherence`。

服务接口通常能让开发者预判查询结果和时间语义，复盘聚合与活跃草稿查询都遵循了各自声明的契约。偏差集中在调用方必须采取不同动作的分支，尤其是幂等重试和草稿从保存到发布的状态转换。

显式传递读取时刻、约定空值并沿调用链落实，使整体表现高于 80 分的“扎实但不均衡”锚点。两个已确认的例外都影响调用方控制流，其中幂等错误契约还跨越多个接口，因此略低于 90 分的“强且仅有小偏差”锚点。

### server-AI-18.01 · 幂等结果查询没有准确区分未使用的键、请求不匹配和资源已删除

原始标识 `server/18/replay_lookup_error_contract`。置信度 `high`。复核分类 **证据成立，原结论已修正**。

涉及文件 [server/src/main/java/com/planloom/dayplan/service/DayPlanService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)、[server/src/main/java/com/planloom/audit/service/AuditService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/service/AuditService.java>)、[server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java>)。

证据

- DayPlanService.readPublishResult 以及三个计划项结果查询都承诺“无匹配记录时为空”。DayPlanServiceImpl 将它们委托给 audit.replay；即使只是更换目标或请求体，只要键已有记录，查询就会抛出 IDEMPOTENCY_KEY_REUSED。
- AuditService.replay 的 @throws 写明了渠道或请求不同的情形。AuditServiceImpl 第 90 至 96 行还会检查 GOAL、TASK、PENDING_CHANGE 的删除记录；若资源由另一次操作永久删除，即使请求完全匹配也会抛出 HTTP 410 RESOURCE_DELETED。

建议　在 AuditService.replay 的 Javadoc 中列出未使用键返回 null、键复用抛出 422、适用资源已删除抛出 410 的条件。日计划结果查询将“无匹配记录”改为“该键尚无记录”，并引用共享接口的键冲突约定。

**复核结论**　同一已有键与请求指纹不匹配返回 422；四个 Javadoc 的“无匹配记录时为空”容易误读，真实 null 仅限该键无记录。通用 replay 对 GOAL/TASK/PENDING_CHANGE 的 410 也存在，但此四个日计划入口保存的资源类型是 DAY_PLAN 或 PLAN_ITEM，均不在 audit 的 DELETABLE_REPLAY_RESOURCES。应删去这些入口会因该检查返回 410 的推论，保留全局 replay 的正常 410。

复核位置 [server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:163](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:163>)、[server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:227](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:227>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:201](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:201>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:690](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:690>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:929](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:929>)、[server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:50](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:50>)、[server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:84](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:84>)。

### server-AI-18.02 · 替换草稿的异常契约遗漏了允许保存的时段冲突

原始标识 `server/18/draft_conflict_contract`。置信度 `high`。复核分类 **文档问题**。

涉及文件 [server/src/main/java/com/planloom/dayplan/service/DayPlanService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- DayPlanService.replaceDraft 的 @throws 将“排程有冲突”列为失败条件。DayPlanServiceImpl.replaceDraft 第 383 至 391 行先检查固定占用，再从冲突列表中排除 SLEEP_OR_FREE_TIME；单独出现该类冲突不会触发这里的拒绝分支。
- 同一实现的 publish 第 713 至 715 行检查完整冲突列表，非空即抛出 SCHEDULING_CONFLICTS_UNRESOLVED。调用方根据现有接口文档无法预判同一份草稿可以保存、随后却会被拒绝发布。

建议　修改 replaceDraft 的 @throws，写明仅有 SLEEP_OR_FREE_TIME 时允许保存，并在 publish 的说明中明确该冲突必须在发布前解决。

**复核结论**　replaceDraft 的 Javadoc 没描述允许保存的冲突与发布规则区别。ADR 0016 保留生活时段只提示及未解决冲突不准发布的决策。建议改接口说明，保留现有生活/固定占用/正式发布三类行为。

复核位置 [server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:107](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:107>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:383](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:383>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:713](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:713>)、[docs/adr/0016-schedule-base-template.md:12](</Users/silas/workspace/planloom/docs/adr/0016-schedule-base-template.md:12>)。

## 19 · 逻辑清晰度（87/100，2 条）

维度 `logic_clarity`。

日期筛选、同日重叠和空闲时段的边界大多可以直接从比较条件读出。最明显的不一致出现在跨日排程，同一个计划项在固定占用检查和可用时段检查中被检查了不同的日期范围。

明确的日期分支和一致的同日区间语义，使整体表现高于 80 分的“扎实但不均衡”锚点。跨日误报发生在明确支持的输入上，比局部重复空值判断更影响评分，也使实现与 100 分的示范水平有明显距离。

### server-AI-19.01 · 普通计划项跨越业务日时，连续可用的时段会被误报为容量不足

原始标识 `server/19/schedule_fit_stops_at_owner_day`。置信度 `high`。复核分类 **已按控制流核实**。

涉及文件 [server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- 第 2054 行说明计划项按开始时刻归属业务日，结束时刻可以跨越日界。第 2007 行把禁止跨日的条件限定为 `PlanItemKind.REVIEW`。
- `fixedOverlaps` 在第 1831 行检查当前业务日是否覆盖计划项终点，必要时继续读取次日。第 1799 行的 `fitsSchedule` 只遍历传入的 `effective.slots()`，游标到达日界但未到达计划项终点时直接返回 `false`。
- 取一个日界前后各占十分钟的普通任务，两天都已配置，日界两侧均为匹配标签的连续可用时段。固定占用检查通过，但第 1744 行的适配检查失败，随后生成 `CAPACITY_EXCEEDED`。此结果由静态控制流推导。

建议　让 `fitsSchedule` 在游标抵达当前业务日终点且计划项仍未结束时，继续检查次日时段。保留对真实空档和标签不匹配的提前返回。用跨日连续匹配和次日标签不匹配两个用例验证边界。

**复核结论**　ADR 0001 明确计划项跨日按开始业务日归属。普通项 resolve 只限定开始属于起始业务日。ScheduleServiceImpl 的日程切片截至 day.end，fitsSchedule 仅遍历起始日期切片，而 fixedOverlaps 已迭代受影响后的业务日期。因而配置连续相同标签时仍会落入容量冲突分支的推导成立。现有跨日计划测试标题实际验证执行计时而非跨日计划匹配，不能作此案例通过证明。未运行入口回归，宜写为静态已核实。

复核位置 [docs/adr/0001-business-day-boundary.md:3](</Users/silas/workspace/planloom/docs/adr/0001-business-day-boundary.md:3>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:1744](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:1744>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:1799](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:1799>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:2054](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:2054>)、[server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java:323](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java:323>)、[server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java:906](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java:906>)。

### server-AI-19.02 · 处置意愿视图的调用方重复判断转换函数已处理的空值

原始标识 `server/19/disposition_view_duplicate_null_branch`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java>)。

证据

- `dispositionViewIfPresent` 在第 1772 行开始读取活动记录，并以 `disposition == null ? null : dispositionView(disposition)` 返回。紧接着的 `dispositionView` 已对 `row == null` 返回 `null`，`dispositionChange` 也直接使用该转换。

建议　将 `dispositionViewIfPresent` 的方法体改为 `return dispositionView(activeDisposition(ownerColumn, id));`，让转换函数统一处理缺失记录。

## 20 · 类型安全（82/100，4 条）

维度 `type_safety`。

公开请求和响应通常能表达领域约束，例如启动配置区分可写入的模式和可确认的旧模式。类型信息在部分查询投影和服务边界丢失，开发者需要阅读实现，才能确认哪些参数允许为空、哪些字符串必须与枚举同名。

整体接近 80 分的“扎实但不均衡”锚点。具体 DTO 和枚举支撑了常规调用，但目标验收、草稿历史和执行冲突三个独立路径都存在编译器无法检查的状态转换，其中目标验收的字符串比较会直接影响业务判断。

### server-AI-20.01 · 同一项任务完成判定在成果证明读写路径使用两种类型

原始标识 `server/20/evidence_task_status_literal`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [server/src/main/java/com/planloom/goal/mapper/GoalMapper.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/mapper/GoalMapper.java>)、[server/src/main/java/com/planloom/goal/service/OutcomeEvidenceReadService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/OutcomeEvidenceReadService.java>)、[server/src/main/java/com/planloom/goal/service/impl/OutcomeEvidenceServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/OutcomeEvidenceServiceImpl.java>)、[server/src/main/java/com/planloom/task/model/enums/TaskStatus.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/enums/TaskStatus.java>)。

证据

- GoalMapper.java:414 将 EvidenceTaskRow.status 声明为 String。OutcomeEvidenceReadService.java:80 用 "COMPLETED".equals(task.status()) 判断证明是否有效，而同一方法对里程碑使用 Milestone.Status.ACHIEVED。
- OutcomeEvidenceServiceImpl.java:185 对任务使用 TaskStatus.COMPLETED。重命名枚举常量时，编译器能定位这个调用点，却会漏掉决定读取结果的字符串比较。

建议　将 EvidenceTaskRow.status 映射为 TaskStatus，并在 check 中使用 task.status() == TaskStatus.COMPLETED。通过现有 evidenceTasks 查询验证枚举映射。

### server-AI-20.02 · 草稿实体丢失状态类型，使同一值在业务分支和响应组装中得到不同处理

原始标识 `server/20/draft_status_string_roundtrip`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [server/src/main/java/com/planloom/dayplan/model/entity/Draft.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/model/entity/Draft.java>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)、[server/src/main/java/com/planloom/dayplan/model/vo/DraftRecordVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/model/vo/DraftRecordVO.java>)。

证据

- Draft.java:25 使用 String status。DayPlanServiceImpl.java:1076、1504 和 1507 分别将其与 ACTIVE、REJECTED、PUBLISHED 的 name() 比较。
- DayPlanServiceImpl.java:2220 和 2223 在组装同一条草稿记录时先比较字符串，再调用 DraftStatus.valueOf。无法识别的值在前者被当作非活动状态，在后者触发 IllegalArgumentException。

建议　在草稿持久化映射处将状态读为 DraftStatus，让业务判断和 DraftRecordVO 直接使用该值。验证现有持久化值的读写往返。

**复核结论**　映射与分支使用 String 缺乏静态约束。当前 DB 草稿表 CHECK 只接受 ACTIVE、PUBLISHED、REJECTED，未发现合法写入产生未识别值的当前业务路径。保留枚举维护和数据库兼容建议，勿描述为健康数据库已有崩溃。

复核位置 [server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:1504](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:1504>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:2220](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:2220>)、[server/src/main/resources/db/migration/V1__initial_schema.sql:496](</Users/silas/workspace/planloom/server/src/main/resources/db/migration/V1__initial_schema.sql:496>)。

### server-AI-20.03 · 执行冲突响应复制两套领域枚举，并依赖枚举同名转换

原始标识 `server/20/segment_conflict_enum_mirrors`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [server/src/main/java/com/planloom/common/exception/SegmentConflict.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/SegmentConflict.java>)、[server/src/main/java/com/planloom/execution/model/enums/SegmentState.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/model/enums/SegmentState.java>)、[server/src/main/java/com/planloom/execution/model/enums/SegmentOwnerType.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/model/enums/SegmentOwnerType.java>)、[server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java>)。

证据

- SegmentConflict.StateEnum 与 SegmentState 都定义 RUNNING、ENDED。OwnerTypeEnum 与 SegmentOwnerType 都定义 PLAN_ITEM、UNPLANNED_ACTIVITY。
- ExecutionServiceImpl.java:1579–1580 对两个字段分别调用 valueOf(view.…().name())。领域枚举新增成员后，这段代码仍可编译，却可能在构造冲突响应时抛出 IllegalArgumentException。

建议　让冲突响应和时段视图共享状态及归属类型，直接传递枚举值并保留现有 JSON 拼写。如果公共错误模型必须保持独立，则在转换处采用无 default 的穷尽 switch。

**复核结论**　valueOf 基于同名约定，新增 Java 枚举时可能失配。已批准 API 使用类型化 Problem；建议使用可穷举显式映射或核对语义后共享领域枚举，保留状态和来源的线上 JSON 字符串形状。

复核位置 [server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:1579](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:1579>)、[docs/adr/0012-result-wrapper-and-api-model-naming.md:3](</Users/silas/workspace/planloom/docs/adr/0012-result-wrapper-and-api-model-naming.md:3>)。

### server-AI-20.04 · 草稿历史查询的两个可空参数只在控制器签名中标注

原始标识 `server/20/draft_history_nullable_contract`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [server/src/main/java/com/planloom/dayplan/controller/DayPlanController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/controller/DayPlanController.java>)、[server/src/main/java/com/planloom/dayplan/service/DayPlanService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java>)。

证据

- DayPlanController.java:136–141 将 status 和 before 声明为可选且带 @Nullable 的查询参数，随后原样传给 service.draftHistory。
- DayPlanService.java:87 的两个对应参数都没有 @Nullable。实现第 952 行显式处理 status == null，并把 before 传入游标解析。直接使用服务接口的调用者无法从类型标注获知这两个合法输入。

建议　沿用控制器使用的 @Nullable，在 draftHistory 接口和实现签名中标注 status 和 before。

**复核结论**　Service 签名未标 @Nullable 的静态表达缺口成立，但该方法的两个 @param 已明确记录 null 的合法语义，不能写成接口没有给直接调用者说明。当前实现识别该值。补注解即可，保留现有 Javadoc 和默认行为。

复核位置 [server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:81](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:81>)、[server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:87](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:87>)、[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:951](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:951>)。

