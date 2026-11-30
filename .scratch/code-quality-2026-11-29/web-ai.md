# web · AI 主观审查

每个小节对应一个独立盲审批次，保留原始评分、理由和全部发现。跨维度可能命中同一根因。附有复核说明的条目以复核结论为准，原始评分供对照。

## 01 · 跨模块架构（79/100，4 条）

维度 `cross_module_architecture`。

业务时间类型和日命令恢复规则都有清楚的入口。开发者在追踪跨功能契约时则容易走回原模块，尤其是从执行模型追到日计划、从恢复钩子追到对话框，或从共享请求层追到设置功能时。

整体符合 80 分附近的锚点：边界问题在多个真实调用路径上重复出现，其中工作区访问规则的改动还需要协调 UI 和请求层。已核实的模型循环主要发生在类型层，设置路由的运行时循环也局限于两个文件，尚无证据支持 60 分所描述的广泛变更风险。

### web-AI-01.01 · 一次工作区访问状态变化，要由布局同时传递给设置功能和 HTTP 层。

原始标识 `web/1/workspace_admission_ownership`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)、[web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/features/settings/api/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts>)、[web/src/lib/useWriteReadBack.ts](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts>)。

证据

- `MainLayout.tsx:97` 调用 `setWorkspaceAdmission` 写入 HTTP 模块的 PID 和只读标志，`:222` 又通过设置功能定义的 `WorkspaceAdmissionContext` 向组件发布访问状态。
- `http.ts` 结合模块变量和 `app/providers` 的查询缓存决定请求能否发送。通用的 `useWriteReadBack.ts` 则经由设置功能的 `useOnServiceRecovery` 观察恢复。修改工作区切换规则时，开发者需要沿两条路径核对同一次状态变化。

建议　为工作区访问状态指定一个共享模块，由布局发布一次快照。让请求门禁从该模块读取 PID 和只读状态，让 React 恢复钩子订阅同一快照。保留现有健康查询和工作区身份核验。

### web-AI-01.02 · 执行和日计划的响应类型互相导入，执行模型还向目标删除 API 索取数据类型。

原始标识 `web/1/execution_dayplan_contract_cycle`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [web/src/features/dayplan/types/dayplan.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/types/dayplan.ts>)、[web/src/features/execution/types/execution.ts](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts>)、[web/src/features/goal/api/route-deletion.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts>)。

证据

- `dayplan.ts:4` 导入执行事实、执行片段等类型。反向上，`execution.ts:5` 导入日计划定义的 `TaskRefVO` 和 `ReviewRoundVO`，并将它们用于自身的响应字段。
- `execution.ts:4` 从目标删除 API 导入 `ResidualTextMatch`。该类型在 `route-deletion.ts:22` 只是四个字段的数据记录。以上导入均为 `import type`，确认的影响是契约归属和修改范围，未观察到由这些边导致的运行时初始化故障。

建议　将双方共用的任务和复习引用放进叶子类型模块，将 `ResidualTextMatch` 移出请求实现。保留日计划对执行结果类型的单向依赖。改完后，执行模型应能在不导入日计划聚合模型或目标 API 的情况下通过类型检查。

**复核结论**　主证据对应机械 12 文件循环的一组类型边（dayplan 执行类型 ↔ execution 引用类型），软件运行时错误未观察到。避免和删除对话框 runtime residueLabel 项在 ResidualTextMatch 类型证据上重复计数。

复核位置 [web/src/features/dayplan/types/dayplan.ts:4](</Users/silas/workspace/planloom/web/src/features/dayplan/types/dayplan.ts:4>)、[web/src/features/execution/types/execution.ts:4](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts:4>)。

### web-AI-01.03 · 恢复钩子和执行命令都要从 `DayDialog` 组件取得命令契约。

原始标识 `web/1/day_command_contract_owned_by_dialog`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)、[web/src/features/dayplan/hooks/useDayCommandRecovery.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayCommandRecovery.ts>)、[web/src/features/execution/hooks/useExecutionCommands.ts](</Users/silas/workspace/planloom/web/src/features/execution/hooks/useExecutionCommands.ts>)。

证据

- `DayDialog.tsx` 定义 `DayFields` 和 `DayForm`，并从恢复钩子导入 `DayRequest` 和恢复操作。钩子又从组件导入 `DayFields` 和 `DayForm`，用它们定义待恢复记录。
- `useExecutionCommands.ts:4` 同时从对话框模块导入 `DayForm` 和运行时函数 `errorMessage`。因此即使只追踪一次执行命令的错误处理，也会进入渲染模块。

建议　将 `DayFields`、`DayForm` 和 `DayRequest` 放在同一个日命令契约模块，让对话框、恢复钩子和执行命令直接使用。将 `errorMessage` 移到这些调用方可直接导入的非渲染模块。

**复核结论**　机械项 cycles::src/features/dayplan/components/DayDialog.tsx… 已包含同一依赖组。恢复钩子反向导入 DayFields、DayForm 用的是 import type，本路径下不会产生两个文件的运行时加载环；独立问题是契约仍归属于 UI 组件。

复核位置 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)、[web/src/features/dayplan/hooks/useDayCommandRecovery.ts:6](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayCommandRecovery.ts:6>)。

### web-AI-01.04 · 设置路由加载页面，页面又导入同一个路由实例读取和修改分类。

原始标识 `web/1/settings_route_page_cycle`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/routes/settings.tsx](</Users/silas/workspace/planloom/web/src/routes/settings.tsx>)、[web/src/features/settings/pages/SettingsPage.tsx](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx>)。

证据

- `routes/settings.tsx` 导入并渲染 `SettingsPage`。`SettingsPage.tsx:12` 反向导入 `Route`，在第 34–35 行调用 `Route.useSearch()` 和 `Route.useNavigate()`。两边都在运行时使用对方的导出。
- 路由已经负责校验 `category` 并兼容旧值 `data-snapshot`，但要追踪一次分类切换，还需进入页面查看它如何操作该路由实例。

建议　在路由组件中读取分类并创建切换回调，将 `category` 和 `onCategoryChange` 传给 `SettingsPage`。让路由继续负责查询参数校验和旧值兼容，页面即可独立渲染。

## 02 · 高层设计（87/100，2 条）

维度 `high_level_elegance`。

多数用户可见能力都能从路由追到同名功能目录，待审变更也展示了跨功能协议如何拥有独立归属。维护者较难定位的是应用级工作空间策略，以及多个删除流程共用的残留展示契约。

业务主干的归属容易向新成员解释，整体优于 80 分所描述的职责混杂。工作空间切换要求维护者同时理解布局、设置和功能草稿键，这一影响超过 90 分锚点所允许的轻微边界模糊。

### web-AI-02.01 · 工作空间切换与草稿保留策略缺少明确的应用级归属

原始标识 `web/2/workspace_admission_ownership`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)、[web/src/features/settings/api/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts>)、[web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/features/goal/api/archive.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts>)、[web/src/features/goal/components/RouteDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx>)。

证据

- `MainLayout` 根据服务 PID 和数据库路径计算工作空间身份、代次和只读状态。它发布的 `WorkspaceAdmissionContext` 却定义在设置功能的健康检查 API 中，同时还要调用 HTTP 层的 `setWorkspaceAdmission`。
- `MainLayout` 清理缓存时按 `goal-archive` 和 `route-deletion-write` 两个字符串识别应保留的草稿。这些键分别由归档 API 和路由删除对话框构造。新增同类草稿时，仅阅读该功能的代码无法发现布局中的保留条件。

建议　把现有准入上下文和工作空间切换逻辑集中到 `src/app` 下的工作空间模块，由布局挂载，HTTP 层继续执行请求约束。为按工作空间保留的草稿使用统一查询键前缀，让清理条件直接识别该前缀，并保留各草稿原有的工作空间标识。

**复核结论**　共同根因是 MainLayout 同时拥有应用级工作区准入以及跨 feature 的缓存保留策略。保留本批新增的 goal-archive、route-deletion-write 两个保留键作为附加证据。该观察无数据丢失或越权结论。 关联 `web/1/workspace_admission_ownership`。

复核位置 [web/src/layouts/MainLayout.tsx:26](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:26>)、[web/src/layouts/MainLayout.tsx:97](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:97>)、[web/src/layouts/MainLayout.tsx:222](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:222>)。

### web-AI-02.02 · 跨领域的删除残留展示契约由目标路由删除对话框对外提供

原始标识 `web/2/deletion_residue_owned_by_goal_dialog`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [web/src/features/goal/api/route-deletion.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts>)、[web/src/features/goal/components/RouteDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx>)、[web/src/features/goal/components/GoalDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalDeletionDialog.tsx>)、[web/src/features/execution/types/execution.ts](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts>)、[web/src/features/execution/components/UnplannedActivityDeletion.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx>)。

证据

- `UnplannedActivityDeletion` 从 `RouteDeletionDialog.tsx` 导入 `residueLabel`，其预览类型又从目标功能的 `api/route-deletion.ts` 导入 `ResidualTextMatch`。
- `GoalDeletionDialog` 同样从兄弟对话框导入 `residueLabel`。因此，调整三个删除场景共用的残留标签，需要修改其中一个具体对话框。

建议　将 `ResidualTextMatch` 和 `residueLabel` 一起移入一个共享的删除残留模块，让三个展示位置直接引用。各删除流程的请求、确认和恢复逻辑继续归各自功能维护。

**复核结论**　此条的跨领域运行时 residueLabel 导入有独立证据，适合保留。与 web/1/execution_dayplan_contract_cycle 共同提及 ResidualTextMatch 类型归属，避免把同一类型依赖当成第二个运行时环。web/1 的执行与日计划双向 import type 是另一静态归属问题。

复核位置 [web/src/features/execution/components/UnplannedActivityDeletion.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/UnplannedActivityDeletion.tsx>)、[web/src/features/goal/components/RouteDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/RouteDeletionDialog.tsx>)、[web/src/features/execution/types/execution.ts:4](</Users/silas/workspace/planloom/web/src/features/execution/types/execution.ts:4>)。

## 03 · 约定一致性（87/100，1 条）

维度 `convention_outlier`。

组件、Hook 和 API 操作的命名足以帮助开发者定位实现，目标和规则模块也沿用了相同的写入恢复机制。最明显的例外出现在同一目标的多个操作对话框中，开发者从删除流程学到的版本冲突处理规则，在完成和生命周期流程中失效。

整体接近 90 分档，抽查的主要模块具有可辨认且可复用的约定。确认阶段的差异会让用户重复提交过期版本，影响超过轻微风格差异，但证据集中于目标操作模块，未达到 80 分档所描述的跨主要区域反复偏离。

### web-AI-03.01 · 目标完成和生命周期对话框在确认遇到版本冲突后仍允许提交旧预览

原始标识 `web/3/goal_preview_version_conflict`。置信度 `high`。复核分类 **反证成立**。

涉及文件 [web/src/features/goal/components/GoalCompletionAction.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCompletionAction.tsx>)、[web/src/features/goal/components/GoalLifecycleActions.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx>)、[web/src/features/goal/components/GoalDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalDeletionDialog.tsx>)、[web/src/features/goal/api/lifecycle.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/lifecycle.ts>)。

证据

- GoalDeletionDialog.tsx:112 收到 VERSION_CONFLICT 后清空幂等键和预览，并标记需要刷新。GoalLifecycleActions.tsx:94 与 GoalCompletionAction.tsx:86 只对 PREVIEW_OUTDATED 执行对应步骤。
- 如果另一客户端在预览后修改目标，apply 返回 VERSION_CONFLICT 时，这两个对话框只设置错误。生命周期操作仍从 preview.version 取版本，确认完成仍从 target.version 取版本。两处的预览状态仍然存在，页脚继续提供确认按钮。
- lifecycle.ts 的 write 在 HTTP 409 后会使查询缓存失效，但对话框把用于提交的版本保存在本地状态。刷新查询不会替换该版本。

盲审原建议（已被下方复核纠正）　在两个对话框需要预览的操作中，将 apply 返回的 VERSION_CONFLICT 接入各自已有的 PREVIEW_OUTDATED 分支。清除旧预览和幂等键，让用户读取最新版本、重新查看影响后再确认。用“预览成功、其他客户端更新、确认返回版本冲突”的顺序验证两个入口，并保留撤销完成操作原有的免预览流程。

**复核结论**　证据中描述的是 Web 已预览确认，而这一场景在实际后端按预览失效返回 PREVIEW_OUTDATED。当 GoalCompletionServiceImpl 和 Web GoalLifecycleServiceImpl 检测版本不符时，GoalLifecycleCore.requireVersion 的 previewed 为 true。两个前端捕获该错误并清理预览。未带已确认预览的接口才可按此版本检查返回 VERSION_CONFLICT。对两个预览对话框添加 VERSION_CONFLICT 分支最多是应对契约外响应的健壮性建议。

复核位置 [server/src/main/java/com/planloom/goal/service/impl/GoalCompletionServiceImpl.java:84](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalCompletionServiceImpl.java:84>)、[server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:118](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:118>)、[server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:152](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:152>)、[server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java:175](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalLifecycleCore.java:175>)、[web/src/features/goal/components/GoalCompletionAction.tsx:86](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCompletionAction.tsx:86>)、[web/src/features/goal/components/GoalLifecycleActions.tsx:94](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalLifecycleActions.tsx:94>)。

## 04 · 错误处理一致性（84/100，3 条）

维度 `error_consistency`。

常规错误路径容易追踪：请求层负责分类，业务层根据问题码刷新状态，界面能为结果不确定的写入提供读回操作。可预测性主要在共享请求边界下降，同一次取消的发生时机、响应的媒体类型和 JSON 外形都会改变调用方观察到的失败。

集中分类、保留原异常和明确的读回流程，使整体表现略高于 80 分的“基本可靠但不均衡”锚点。三个例外都位于共用入口，会实际影响错误提示或恢复分支，因此尚未达到 90 分所描述的偶发且不造成困惑的程度。

### web-AI-04.01 · 取消请求时，调用方收到的错误取决于响应头是否已经到达

原始标识 `web/4/abort_during_body_read_changes_error`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/features/settings/api/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts>)。

证据

- `request` 第一次捕获 `fetch` 异常时检查 `init.signal?.aborted` 并原样抛出。之后读取问题响应与成功响应的两处 `response.json()` 均把所有拒绝包装为 `TransportError`。
- `getHealth(signal)` 将取消信号传入同一个入口。响应头到达后取消，读取响应体的异常就会变成带有“无法连接 Planloom 服务”消息的错误。

建议　在两处响应体读取失败分支应用与 `fetch` 相同的取消检查。用可延迟结束的响应体分别验证响应头到达前后取消时都保留原始取消原因。

**复核结论**　请求头前后的异常分类差异由 http.ts 直接证实。建议仅在只读或能够确认无写入的上下文保留取消原因，已经发出的写操作若被中止，服务端仍有可能提交，结果待核实机制需保留。

复核位置 [web/src/lib/http.ts:60](</Users/silas/workspace/planloom/web/src/lib/http.ts:60>)、[web/src/lib/http.ts:66](</Users/silas/workspace/planloom/web/src/lib/http.ts:66>)、[web/src/lib/http.ts:72](</Users/silas/workspace/planloom/web/src/lib/http.ts:72>)。

### web-AI-04.02 · 已收到的非问题格式 HTTP 错误会丢失状态码，并在读取请求中显示连接失败

原始标识 `web/4/received_http_failure_loses_status`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)。

证据

- `request` 收到非 `application/problem+json` 的失败响应时执行 `new TransportError(writes, undefined, true)`。例如 GET 返回 HTML 503 时，错误没有状态码，消息与 `fetch` 因断网而拒绝时相同。
- `serviceUnavailable` 又根据 `responseReceived` 将两者区分开来，因此错误对象的分类与面向用户的消息表达了不同含义。

建议　把实际 `response.status` 带入已有的响应失败分支，为已收到响应的读取失败生成对应消息，同时保留写操作的 `uncertain` 标记。

**复核结论**　收到非 Problem 格式错误时没有保留 HTTP status，且错误消息与连接失败相同。原生 API 契约要求标准 Problem，故障证据适用于非标准异常响应和服务环境，避免宣称所有 4xx/5xx 都丢失状态。

复核位置 [web/src/lib/http.ts:29](</Users/silas/workspace/planloom/web/src/lib/http.ts:29>)、[web/src/lib/http.ts:65](</Users/silas/workspace/planloom/web/src/lib/http.ts:65>)、[docs/adr/0012-result-wrapper-and-api-model-naming.md:3](</Users/silas/workspace/planloom/docs/adr/0012-result-wrapper-and-api-model-naming.md:3>)。

### web-AI-04.03 · 响应是合法 JSON 但信封无效时，请求可被当作成功，也可抛出裸 TypeError

原始标识 `web/4/invalid_json_envelope_escapes_classification`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/types/api.ts](</Users/silas/workspace/planloom/web/src/types/api.ts>)、[web/src/features/goal/api/lifecycle.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/lifecycle.ts>)。

证据

- 普通 JSON 分支将解析结果直接断言为 `Result<T>`。例如 HTTP 200 返回 `null` 时，`request` 正常兑现，而 `useGoalLifecycle.currentDetail` 随后读取 `.data.data` 才抛出 `TypeError`。
- 问题响应分支将解析结果直接断言为 `Problem`。若正文为 `null`，访问 `problem.code` 会抛出裸 `TypeError`；同一位置遇到语法无效的 JSON 却会抛出 `TransportError`。对于写请求，前者绕过 `isUncertainWrite` 的读回判断。

建议　在 `request` 返回或构造 `ProblemError` 前检查两种公共信封的必要字段，并将无效信封接入已有的响应解码失败分支。检查范围可限于公共信封，无需校验每种业务 DTO。

**复核结论**　客户端对无效公共信封的防御缺口成立。需要区分整个响应体为空值与有效 Result 的 data: null，后者是 ADR 0012 明确允许的 Void 成功响应。是否已发生写入仍应经原路径读回。

复核位置 [web/src/lib/http.ts:67](</Users/silas/workspace/planloom/web/src/lib/http.ts:67>)、[web/src/lib/http.ts:73](</Users/silas/workspace/planloom/web/src/lib/http.ts:73>)、[docs/adr/0012-result-wrapper-and-api-model-naming.md:6](</Users/silas/workspace/planloom/docs/adr/0012-result-wrapper-and-api-model-naming.md:6>)。

## 05 · 命名质量（90/100，2 条）

维度 `naming_quality`。

目标期限和执行计时相关的名称能让新成员快速判断计算目的和时间单位。阅读写入和冲突处理代码时，有两处名称容易造成具体误读，分别涉及请求参数的形状和点击回调的职责。

业务代码中的命名足以让读者直接跟踪主要操作，整体接近 90 分所代表的「普遍清楚，偶有偏差」，高于 80 分所描述的经常性阅读阻力。幂等请求方法的歧义跨越多个功能模块，距离 100 分所要求的示范水平仍有差距。

### web-AI-05.01 · `headers(payload)` 的名称让调用方误判请求头所在的层级。

原始标识 `web/5/idempotency_headers_return_options`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/lib/useIdempotencyKey.ts](</Users/silas/workspace/planloom/web/src/lib/useIdempotencyKey.ts>)、[web/src/features/goal/api/outcome-evidence.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/outcome-evidence.ts>)、[web/src/features/schedule/components/SchedulePreferencesDialog.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx>)、[web/src/features/settings/components/BusinessDayPanel.tsx](</Users/silas/workspace/planloom/web/src/features/settings/components/BusinessDayPanel.tsx>)。

证据

- `useIdempotencyKey.ts` 返回 `{ headers: { 'Idempotency-Key': last.current.key } }`。`outcome-evidence.ts` 和 `SchedulePreferencesDialog.tsx` 都用 `key.headers(payload).headers` 取出请求头。
- `BusinessDayPanel.tsx` 使用 `{ payload, ...key.headers(payload) }` 展开外层对象。这两个调用方式说明外层与内层的区别会影响实际用法。

建议　保留返回结构，将方法改名为 `requestOptionsFor(payload)`，同步更新调用点。需要请求头时写 `key.requestOptionsFor(payload).headers`，需要外层对象时可直接展开。

### web-AI-05.02 · 备注冲突处理回调 `useCurrent` 看起来像 React Hook，名称也省略了它会丢弃草稿。

原始标识 `web/5/discard_note_draft_named_like_hook`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [web/src/features/execution/components/ExecutionDetails.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx>)。

证据

- `InlineNote` 将 `useCurrent` 直接传给「使用当前值」按钮的 `onClick`。函数聚焦输入框并调用 `setDraft(undefined)`，让输入框重新显示已有值。
- 同文件的 `useLiveExecution` 和 `useCleanFieldReadback` 都是真正的 Hook，使 `useCurrent` 尤其容易误读。

建议　将回调及 `onClick` 引用改名为 `discardNoteDraft`，直接说明点击后的状态变化。

**复核结论**　使用当前值是备注冲突时的明确用户操作，主动舍弃本地草稿是控件既有语义。该意见仅关乎内部回调命名，不能从 setDraft(undefined) 推断意外丢稿或应改变交互。

复核位置 [web/src/features/execution/components/ExecutionDetails.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx>)。

## 06 · 抽象适切性（88/100，3 条）

维度 `abstraction_fitness`。

开发者可以从共享命令和查询钩子获得明确保证，包括重试时使用哪一份请求体、写入后应刷新哪些数据。跨功能的展示代码边界较弱，有时必须从另一个功能的页面模块寻找纯函数，或者在控件回调中手工恢复选项类型。

整体高于 80 分所代表的扎实但不均衡水平。命令载荷和执行对象的类型约束经得起多个调用场景的检验，但时间展示依赖已扩散到多个功能，选项控件也留下了编译器无法检查的接线错误，因此距离 100 分的示范水平仍有差距。

### web-AI-06.01 · 多个功能必须导入日计划页面模块才能格式化时间

原始标识 `web/6/time_formatters_owned_by_day_frame`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/dayplan/components/DayFrame.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayFrame.tsx>)、[web/src/features/stats/components/StatsMainChart.tsx](</Users/silas/workspace/planloom/web/src/features/stats/components/StatsMainChart.tsx>)、[web/src/features/stats/pages/StatsPage.tsx](</Users/silas/workspace/planloom/web/src/features/stats/pages/StatsPage.tsx>)、[web/src/features/goal/components/GoalDeletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalDeletionDialog.tsx>)、[web/src/features/execution/components/ExecutionDetails.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx>)。

证据

- `StatsMainChart` 导入 `displayTime`，`StatsPage` 导入 `displayBusinessTime`，`GoalDeletionDialog` 导入 `displayDuration`。这些函数只需要时间、时区或时长。
- 定义它们的 `DayFrame.tsx` 同时静态导入日历、路由控件、业务日期查询和页面 CSS。调用者在源码依赖图上因此连接到了整套日计划界面。

建议　将跨功能使用的时间展示函数及其私有格式器缓存移至无 React 和 CSS 依赖的共享模块，让 `DayFrame` 与其他调用者直接从该模块导入。保留现有时区、跨日标签和空时长处理。

### web-AI-06.02 · 任务筛选控件丢失选项键类型，错误的选项集合也能通过编译

原始标识 `web/6/choice_controls_erase_option_keys`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/task/components/TaskComparisonTable.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskComparisonTable.tsx>)、[web/src/components/common/ListFilters.tsx](</Users/silas/workspace/planloom/web/src/components/common/ListFilters.tsx>)、[web/src/features/task/types/task.ts](</Users/silas/workspace/planloom/web/src/features/task/types/task.ts>)。

证据

- `ChoiceGroup` 接受 `Record<string, string>` 并以 `string` 通知选择结果。截止日期和开始情况的回调分别断言为 `TaskListSearch['deadline']` 和 `TaskListSearch['started']`。若这两处误接对方的选项表，当前签名仍然接受。
- 公共 `SelectMenu` 同样以 `string` 回传选项，排序控件再用 `value as TaskSort` 写入查询。

建议　让静态选项控件从选项表推导键类型，使当前值和回调参数受同一组键约束。为 `ChoiceGroup` 单独保留表示“不限”的空值分支，移除排序、截止日期和开始情况调用处的断言。

### web-AI-06.03 · 复盘功能通过日计划内部别名引用公共侧栏

原始标识 `web/6/day_sidebar_alias_crosses_feature_boundary`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [web/src/components/common/StickySidebar.tsx](</Users/silas/workspace/planloom/web/src/components/common/StickySidebar.tsx>)、[web/src/features/dayplan/components/DaySidebar.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DaySidebar.tsx>)、[web/src/features/dayplan/components/DayFrame.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayFrame.tsx>)、[web/src/features/dayplan/pages/DayDraftPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx>)、[web/src/features/dayreview/pages/DayReviewPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayreview/pages/DayReviewPage.tsx>)、[web/src/features/dayreview/components/ReviewTimeline.tsx](</Users/silas/workspace/planloom/web/src/features/dayreview/components/ReviewTimeline.tsx>)。

证据

- `DaySidebar.tsx` 的全部内容是 `export { StickySidebar as DaySidebar } from '../../../components/common/StickySidebar';`。
- 复盘页面和复盘时间轴都直接引用日计划内部的别名文件。调用者自行提供样式类和标签，滚动、尺寸监听及清理全部由 `StickySidebar` 实现。

建议　将四处调用改为直接导入 `StickySidebar`，保留各自的样式类和标签，再移除无调用者的别名模块。

**复核结论**　这是 DaySidebar 对 StickySidebar 的再导出与复盘跨模块调用同一现象。若机械扫描的 facade 或 reexport 项已包含这一路径，共用报告主发现并保留复盘功能的调用证据。

复核位置 [web/src/features/dayplan/components/DaySidebar.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DaySidebar.tsx>)。

## 07 · 依赖健康（93/100，1 条）

维度 `dependency_health`。

生产依赖的用途清楚，表单、日期和图表代码都能解释所选包之间的分工。检查到的循环多涉及可擦除的类型引用，设置页面与路由之间则存在一处可移除的运行时循环。

直接依赖都有可核实的用途，符合 90 分档所描述的整体健康状态。设置路由的循环给独立加载页面带来局部摩擦，影响有限；现有材料也不足以评价整个锁定依赖树。

### web-AI-07.01 · 设置页面反向导入注册它的路由，形成双向运行时依赖

原始标识 `web/7/settings_page_imports_own_route`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [web/src/routes/settings.tsx](</Users/silas/workspace/planloom/web/src/routes/settings.tsx>)、[web/src/features/settings/pages/SettingsPage.tsx](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx>)。

证据

- `settings.tsx` 导入 `SettingsPage` 并将它用于 `createFileRoute('/settings')` 的组件。
- `SettingsPage.tsx` 从同一文件导入 `Route`，在第 34–35 行调用 `Route.useSearch()` 和 `Route.useNavigate()`。单独加载页面也会求值路由注册模块。

建议　在设置路由组件中读取 `category` 并构造切换分类的回调，将两者作为 props 传给 `SettingsPage`。页面对 `SettingsCategory` 可保留 `import type`。

**复核结论**　同一 SettingsPage 与 settings 源文件的双向值导入，也是机械扫描的设置路由循环项。公开 API 兼容约束是保留路由分类和 URL 查询行为；当前集成测试通过，代码层重构意见不意味着运行时错误已发生。 关联 `web/1/settings_route_page_cycle`。

复核位置 [web/src/features/settings/pages/SettingsPage.tsx:12](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:12>)、[web/src/routes/settings.tsx:2](</Users/silas/workspace/planloom/web/src/routes/settings.tsx:2>)。

## 08 · 局部实现（85/100，2 条）

维度 `low_level_elegance`。

日期计算和读回流程容易逐段验证，较复杂的网格也把拖拽清理集中在具名函数中。阅读成本主要集中在交互组件：执行详情把视图状态与其控件隔开，周网格又把选区规则嵌得过深。

整体介于 80 分的反复遇到局部复杂性和 90 分的少数孤立粗糙点之间。两个核心交互中都能指出维护者必须跨段追踪的具体状态，但日期、读回和监听清理表明，这种成本并未普遍延伸到普通函数。

### web-AI-08.01 · ExecutionDetails 将紧凑视图专用的菜单与焦点状态留在共享执行逻辑中

原始标识 `web/8/execution_compact_view_state`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/execution/components/ExecutionDetails.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx>)。

证据

- 从第 577 行的 selectMenuAction 到第 1072 行开始的 dayPlan 返回分支，维护者需要跨过备注、复习、时段和状态命令，才能看到 selectedMenuAction 如何影响 onCloseAutoFocus。
- 同一菜单的展开操作同时更新 showExecution 并安排 executionPanel 获取焦点。这些行为的触发控件和目标面板都位于紧凑布局内。

建议　将 dayPlan 分支中的紧凑视图提取为文件内组件，把菜单引用、展开状态和面板焦点处理移到控件旁。沿用已有的 noteField 和 executionDetails 内容，保留两个页面各自的展示行为。

### web-AI-08.02 · 网格单元格在嵌套 JSX 回调中决定选区锚点和键盘移动

原始标识 `web/8/grid_selection_event_nesting`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/schedule/components/ScheduleWeekMatrix.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/ScheduleWeekMatrix.tsx>)。

证据

- 第 489 行起的列和单元格遍历中，onClick 先过滤拖拽后的点击，再处理窄屏首次点选，最后用嵌套条件从 tapRange、selection.anchor 和当前位置中选取锚点。
- 相邻的 onKeyDown 另行判断是否延续同列选区，同时查找游标、计算下一格并调用 editSelection。鼠标移动和结束拖拽已有具名处理函数，这两条路径仍埋在按钮标记中。

建议　把点击选择与键盘扩选移到组件内的具名处理函数，显式传入当前位置和该列单元格。按现有优先顺序写出触屏起点、延续同列选区和新建选区三个分支，让按钮只负责绑定事件。

## 09 · 模块协作（83/100，2 条）

维度 `mid_level_elegance`。

常见写入流程有清楚的分工。调用方知道去哪里读取最新数据，共享钩子负责何时要求读回以及如何传播失败。到了归档这样的多阶段操作，开发者需要同时对照状态管理和界面代码，才能判断一次恢复操作何时可用、何时结束。

整体接近 80 分的「扎实但不均衡」锚点。共享读回机制在多个功能中实际复用，归档也有明确的重试保护，因此判断略高于该锚点。归档阶段知识跨层重复，以及复盘读写之间不一致的解包位置，仍会增加修改交接逻辑的成本。

### web-AI-09.01 · 归档界面需要重新判断状态管理层已经掌握的操作条件

原始标识 `web/9/archive_stage_policy_split`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/goal/api/archive.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/archive.ts>)、[web/src/features/goal/components/GoalArchiveAction.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalArchiveAction.tsx>)。

证据

- `execute`、`verify` 和 `reconcile` 在 API 层分别检查允许的阶段和当前条目。`GoalArchiveRecovery` 再按 `retry`、`verify` 和 `conflict` 决定提供哪个回调。
- `useArchiveFocus` 单独列举 `sending`、`verifying` 和 `refreshing` 来推迟焦点恢复。增加异步阶段时，即使请求守卫正确，遗漏这里仍可能让焦点提前移动。

建议　在 `archive.ts` 的阶段定义旁提供纯函数，从条目推导当前恢复操作及是否正在处理。按钮展示和焦点恢复消费该结果，执行入口继续保留 `isCurrent` 检查，以防点击时条目已经过期。

### web-AI-09.02 · 每日复盘查询与确认写入在不同层解包响应

原始标识 `web/9/day_review_receipt_unwrapped_in_page`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [web/src/features/dayreview/api/dayreview.ts](</Users/silas/workspace/planloom/web/src/features/dayreview/api/dayreview.ts>)、[web/src/features/dayreview/pages/DayReviewPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayreview/pages/DayReviewPage.tsx>)。

证据

- `useGetDayReview` 用 `response.data.data` 将查询结果转换成 `DayReviewVO`。同一模块的 `confirmDayReview` 直接返回 `request` 的结果。
- `confirmationForm` 因此必须通过 `(await confirmDayReview(...)).data.data` 取得回执，后续核实只使用回执中的业务字段。

建议　让 `confirmDayReview` 在 API 模块内解包并返回 `Promise<DayReviewConfirmationVO>`，页面直接保存回执。保留页面现有的日期和确认时间核对。

**复核结论**　确认写入调用方只取业务回执，模块内数据访问形态可一致。HTTP Result 包装由 ADR 0012 规定，页面当前类型访问 .data.data 方符合契约，并无服务端/API 协议问题。

复核位置 [web/src/features/dayreview/api/dayreview.ts:11](</Users/silas/workspace/planloom/web/src/features/dayreview/api/dayreview.ts:11>)、[web/src/features/dayreview/api/dayreview.ts:17](</Users/silas/workspace/planloom/web/src/features/dayreview/api/dayreview.ts:17>)、[web/src/features/dayreview/pages/DayReviewPage.tsx:209](</Users/silas/workspace/planloom/web/src/features/dayreview/pages/DayReviewPage.tsx:209>)、[docs/adr/0012-result-wrapper-and-api-model-naming.md:13](</Users/silas/workspace/planloom/docs/adr/0012-result-wrapper-and-api-model-naming.md:13>)。

## 10 · 测试策略（78/100，2 条）

维度 `test_strategy`。

开发者能通过真实服务、浏览器和可控时钟验证复杂业务流程，尤其是旧预览失效、重新读取与再次提交等边界。主要维护成本来自断言边界：行为、文案和布局经常共用一份基线，部分业务测试还依赖独立的设计素材。

真实交互与故障恢复覆盖使整体接近 80 分的“扎实但不均衡”档，明显优于只有孤立单元测试的策略。快照在浏览器套件中普遍存在，而具体用例显示，展示变更会与业务回归产生相同的失败信号，缺少视觉素材也会提前截断业务验证，因此评分略低于 80。

### web-AI-10.01 · 同一快照同时裁定业务状态、交互文案与布局，增加回归定位和基线审核成本

原始标识 `web/10/mixed_behavior_layout_snapshots`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [web/tests/goal-dependency-lock.spec.ts](</Users/silas/workspace/planloom/web/tests/goal-dependency-lock.spec.ts>)、[web/tests/expected/goal-dependency-lock-browser.json](</Users/silas/workspace/planloom/web/tests/expected/goal-dependency-lock-browser.json>)。

证据

- `tests/goal-dependency-lock.spec.ts:65` 将 `cards`、键盘焦点与悬停提示文案、任务行、横向溢出和操作后的目标摘要 `after` 一起序列化。文案调整和依赖锁语义回归都会导致同一断言失败，更新文案基线时也必须审查业务状态差异。

建议　先拆分依赖锁用例：按目标名称直接断言操作前后的锁状态，分别验证键盘与悬停能显示对应提示，并独立断言无横向溢出。对其他同时收录布局和业务结果的快照采用相同准则，保留确实需要整体比较的视觉基线。

**复核结论**　把差异投影拆成业务状态、交互文案和布局三个可读快照是维护选择。ADR 0010 明确要求浏览器测试对同一测试中记录横向溢出快照的做法，仓库禁止逐值断言；不要把混合观测当成违反测试规范，也不要为拆分增加重复测试。

复核位置 [web/tests/goal-dependency-lock.spec.ts:65](</Users/silas/workspace/planloom/web/tests/goal-dependency-lock.spec.ts:65>)、[docs/adr/0010-test-baseline.md:7](</Users/silas/workspace/planloom/docs/adr/0010-test-baseline.md:7>)、[AGENTS.md](</Users/silas/workspace/planloom/AGENTS.md>)。

### web-AI-10.02 · 目标生命周期行为测试依赖外部设计图，关闭视觉强校验仍无法独立运行

原始标识 `web/10/lifecycle_behavior_requires_design_assets`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/tests/goal-lifecycle-browser.spec.ts](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-browser.spec.ts>)。

证据

- `measure()` 在检查 `PLANLOOM_ENFORCE_FORMAL_VISUAL` 之前就从 `../../.scratch/planloom-figma-ia/assets/review/` 读取 PNG。用例首次打开暂停预览时即调用 `measure()`，缺少素材会在验证旧预览刷新和最终暂停之前中断测试。

建议　将设计图读取和像素比较移入专门的视觉用例，或使用现有视觉开关保护整个素材读取分支。验证关闭视觉校验且未安装设计图时，原用例仍能完成暂停、刷新和取消流程。

**复核结论**　已确认关闭严格视觉选项仍会读设计 PNG 并计算宽度，缺失会阻断后面的行为验证。PNG 位于仓库跟踪的 .scratch 目录，不需要在线素材，受限的是只有 web 的子包、精简 checkout 等场景。项目 ADR 0010 明确要求视觉复核使用仓库 PNG；建议分离运行入口或按设计语义调整门槛，需要保留受规范约束的视觉和溢出快照。

复核位置 [web/tests/goal-lifecycle-browser.spec.ts:21](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-browser.spec.ts:21>)、[web/tests/goal-lifecycle-browser.spec.ts:31](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-browser.spec.ts:31>)、[web/tests/goal-lifecycle-browser.spec.ts:35](</Users/silas/workspace/planloom/web/tests/goal-lifecycle-browser.spec.ts:35>)、[docs/adr/0010-test-baseline.md:7](</Users/silas/workspace/planloom/docs/adr/0010-test-baseline.md:7>)。

## 11 · API 接口一致性（81/100，2 条）

维度 `api_surface_coherence`。

共享 HTTP 层提供了可辨认的响应和错误类型，任务读取与预览接口也遵循稳定的取消约定。调用者较难预测的是，同类写操作会解包到哪一层，以及相同的列表筛选值在哪些入口有效。

整体接近 80 分的「扎实但不均衡」锚点。类型推断能在编译期暴露误用的响应层级，限制了这项缺陷的影响，但无法提示开发者同一个无效日期会在一个入口被清除、在另一个入口被发送。

### web-AI-11.01 · 任务状态变更与撤销完成返回不同层级的 `TaskView`。

原始标识 `web/11/task_write_response_shape`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [web/src/features/task/api/tasks.ts](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts>)、[web/src/features/task/components/TaskCompletionDialog.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx>)。

证据

- `transitionTask` 和 `updateTaskDetails` 返回 `(await request<TaskView>(...)).data.data`。`undoTaskCompletion` 直接返回 `request<TaskView>(...)`，而 `TaskCompletionDialog` 将该返回值交给命令回调。复用这些操作的调用者需要逐个确认响应形状。

建议　统一任务命令的公开返回约定。如果完成对话框需要状态码或响应头，为该路径提供名称明确的完整响应接口，并保留统一返回领域对象的调用方式。

**复核结论**　客户端业务辅助函数局部解包习惯不同。正式服务 API 调到了同一 Result<T> 契约，而命令回调当前调用点不消费返回体。建议于 TS API 函数层或调用约定统一，不宜改写服务响应。

复核位置 [web/src/features/task/api/tasks.ts:158](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:158>)、[web/src/features/task/components/TaskCompletionDialog.tsx:151](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx:151>)、[docs/adr/0012-result-wrapper-and-api-model-naming.md:13](</Users/silas/workspace/planloom/docs/adr/0012-result-wrapper-and-api-model-naming.md:13>)。

### web-AI-11.02 · 同一组日期范围参数在目标和任务入口得到不同结果。

原始标识 `web/11/list_range_calendar_contract`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/src/features/goal/api/goals.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts>)、[web/src/features/task/api/tasks.ts](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts>)。

证据

- 当 `deadline` 为 `RANGE`、起止值均为 `2026-02-30` 时，`goalSearch` 的格式正则和顺序检查都会通过，`useListGoals` 随后将日期加入请求。`taskSearch` 使用 `z.iso.date()`，会清除同一范围及其两个端点。

建议　让两个搜索入口共用日历日期范围校验，并用同一组无效日期和有效闰日验证两者的公开行为。

**复核结论**　目标搜索保留格式相符的无效日期，任务搜索用 Zod 的日历校验拒绝。在手改 URL、深链或既有无效过滤入口会产生差异；当前页面的有效日期选择路径未发现会生成该值。共享日历校验应保留合法闰日及范围顺序语义。

复核位置 [web/src/features/goal/api/goals.ts:18](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:18>)、[web/src/features/goal/api/goals.ts:26](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:26>)、[web/src/features/task/api/tasks.ts:20](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:20>)。

## 12 · 授权一致性（88/100，1 条）

维度 `authorization_consistency`。

开发者添加业务请求时有一个明确入口，可以复用凭据处理、进程绑定和只读限制。首次准入仍有一部分依赖页面挂载顺序，作息页的离线入口暴露了这一缺口。

共享传输层和统一的恢复资源分类使客户端整体接近 90 分档，未发现同类问题在多个功能中反复出现。已确认的例外会实际发送未绑定进程的业务读取，因此低于该档；代码证据能够确认请求会发出，无法确认服务端会返回数据。

### web-AI-12.01 · 作息页在首次健康检查失败后仍会发送未绑定工作区的业务读取

原始标识 `web/12/schedule_read_before_workspace_admission`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)、[web/src/features/schedule/pages/SchedulePage.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/pages/SchedulePage.tsx>)、[web/src/features/schedule/api/schedule.ts](</Users/silas/workspace/planloom/web/src/features/schedule/api/schedule.ts>)、[web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)。

证据

- `MainLayout` 的 `!service && (!inSchedule || health.isPending)` 分支允许 `/schedule` 在首次健康查询失败后挂载，此时 `workspace` 和 `initialPid.current` 均可为空。
- `SchedulePage` 挂载即调用 `useGetSchedulePage({ refetchInterval: 15000 })`。该 hook 没有 `enabled` 条件，直接读取 `/api/schedule`。
- `request` 仅在 `verifiedWorkspacePid !== undefined` 时检查业务资源并附加 PID。无 PID 时，作息读取会进入 `fetch`。页面随后用 `space` 限制数据显示，无法阻止此前发出的请求。

建议　保留作息页的离线状态视图，让 `useGetSchedulePage` 仅在已有核实工作区时自动读取，并让共享请求层在首次工作区核实前拦截非 `localServiceResource` 请求。用首次健康检查失败后恢复的场景验证：核实前不发送 `/api/schedule`，核实后首次读取携带已确认的 PID。

**复核结论**　已从首轮健康失败的布局分支、查询无 enabled 选项到 http.ts 无 PID 的请求分支核对成立。此结果只支持 Web 在初次工作区核实前可能发送本机只读查询的判断；ScheduleWorkspace 仍要求 path，来源、渠道、数据库可用性等服务器校验仍存在。未观察跨用户读写或权限绕过。修复范围应保留连接故障容器，同时把实际业务 query/fetch 挂在已核实的准入条件，且保持重试与断连只读。

复核位置 [web/src/layouts/MainLayout.tsx:97](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:97>)、[web/src/layouts/MainLayout.tsx:201](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:201>)、[web/src/features/schedule/pages/SchedulePage.tsx:26](</Users/silas/workspace/planloom/web/src/features/schedule/pages/SchedulePage.tsx:26>)、[web/src/features/schedule/pages/SchedulePage.tsx:44](</Users/silas/workspace/planloom/web/src/features/schedule/pages/SchedulePage.tsx:44>)、[web/src/features/schedule/api/schedule.ts:42](</Users/silas/workspace/planloom/web/src/features/schedule/api/schedule.ts:42>)、[web/src/lib/http.ts:44](</Users/silas/workspace/planloom/web/src/lib/http.ts:44>)、[server/src/main/java/com/planloom/config/SecurityConfig.java:220](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java:220>)、[docs/adr/0018-remove-first-run-guide.md:8](</Users/silas/workspace/planloom/docs/adr/0018-remove-first-run-guide.md:8>)。

## 13 · 机械生成式冗余（98/100，1 条）

维度 `ai_generated_debt`。

目标排序、工作区恢复和业务时间计算等逻辑使用领域术语，注释把代码本身难以表达的外部约束写了出来。发现的多余转发只涉及草稿页的一处事件绑定。

整体接近 100 分的示范水平。排序注释能帮助维护者避开会改变业务行为的简化，入口校验也有明确的数据来源。单处可以直接替换的事件转发影响很小，远低于 80 分档所描述的不均衡程度。

### web-AI-13.01 · 草稿页的任务链接用匿名函数原样转发点击事件

原始标识 `web/13/draft_task_link_event_forwarder`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/dayplan/pages/DayDraftPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx>)。

证据

- 第 69 行从 `useDayTaskReturn` 取得 `remember`，第 323 行使用 `onClick={event => remember(event)}`，没有转换参数或执行其他操作。

建议　将链接的事件绑定简化为 `onClick={remember}`。

## 14 · 迁移完整性（92/100，1 条）

维度 `incomplete_migration`。

目标生命周期预览保留了读取历史提案所需的兼容行为，两个显示入口共用同一套字段回退逻辑。可确认的迁移残留集中在任务关系状态徽章，影响主要是开发者判断哪些组件和样式仍值得维护。

整体接近 90 分档所描述的“迁移基本完成，仅有少量遗留”。历史预览的兼容需求有具体样例，同名模块的职责也容易辨认；共享目录中仍可发现失去调用方的徽章实现，因此尚未达到 100 分档。

### web-AI-14.01 · 任务关系页已停止使用 StatusBadge，共享组件和消费端样式仍然保留

原始标识 `web/14/retired_task_status_badge`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [web/src/components/common/StatusBadge.tsx](</Users/silas/workspace/planloom/web/src/components/common/StatusBadge.tsx>)、[web/src/components/common/status-badge.css](</Users/silas/workspace/planloom/web/src/components/common/status-badge.css>)、[web/src/features/task/pages/TaskDetailPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx>)、[web/src/features/task/pages/task-detail.css](</Users/silas/workspace/planloom/web/src/features/task/pages/task-detail.css>)。

证据

- `StatusBadge.tsx:20` 导出组件，也是 `status-badge.css` 的唯一导入方。生产源码中没有组件调用方。
- `TaskDetailPage.tsx:460` 和 `:500` 渲染任务关系分组，均未生成 `.status-badge`。`task-detail.css:51` 却仍针对链接内的 `.status-badge` 设置对齐，容易让维护者误判旧组件仍在使用。

建议　删除 `StatusBadge.tsx`、其专属 `status-badge.css` 和 `task-detail.css:51` 的失效选择器。保留任务关系页实际使用的布局规则。

**复核结论**　同一根因对应机械 orphaned::src/components/common/StatusBadge.tsx，范围包括组件自己导入的 status-badge.css 与 task-detail.css 的最后一处无使用选择器。rg 覆盖当前 Web 源和测试没有第三个调用端。针对这一无用组件另加测试不解决问题。

复核位置 [web/src/components/common/StatusBadge.tsx:20](</Users/silas/workspace/planloom/web/src/components/common/StatusBadge.tsx:20>)、[web/src/components/common/status-badge.css:1](</Users/silas/workspace/planloom/web/src/components/common/status-badge.css:1>)、[web/src/features/task/pages/task-detail.css:51](</Users/silas/workspace/planloom/web/src/features/task/pages/task-detail.css:51>)。

## 15 · 包与目录组织（83/100，2 条）

维度 `package_organization`。

路由、业务页面和功能组件的所有权通常可以从路径判断。两个例外影响日常定位：排查服务恢复要进入设置功能，调整多个页面共用的目标展示规则则要进入目标页面目录。

整体接近 80 分的「扎实但不均衡」锚点。页面到本功能组件的主要依赖方向清楚，但服务健康边界影响多个功能，目标展示逻辑也有多个反向调用方，摩擦超过 90 分档所指的个别例外。

### web-AI-15.01 · 应用级健康状态与恢复逻辑放在 settings 中，使共享库反向依赖设置功能

原始标识 `web/15/service_health_owned_by_settings`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [web/src/features/settings/api/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts>)、[web/src/features/settings/types/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/types/health.ts>)、[web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/lib/editorDraft.ts](</Users/silas/workspace/planloom/web/src/lib/editorDraft.ts>)、[web/src/lib/useWriteReadBack.ts](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts>)、[web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)。

证据

- `health.ts` 定义 `WorkspaceAdmissionContext`、`useServiceUnavailable` 和 `useOnServiceRecovery`，处理工作区只读状态与服务恢复。`HealthVO` 描述服务名称、进程号和运行状态。
- `editorDraft.ts` 导入 `useGetHealth`，`useWriteReadBack.ts` 导入 `useOnServiceRecovery`，`http.ts` 也引用 settings 下的健康类型。反方向上，健康查询从 `lib/http` 导入 `request`、查询键和错误分类函数。

建议　先将 `HealthVO` 移到 `src/lib/health/types.ts`，更新 HTTP 层和其他类型消费者。再将查询、准入上下文和恢复 hooks 整体移到 `src/lib/health/service-health.ts`，一次更新所有调用方，保持上下文只有一个实例。用 `rg -n 'settings/(api|types)/health' src tests` 检查旧路径，再运行 `npm run typecheck` 和 `npm test`。

**复核结论**　shared health 与准入上下文位于 settings、HTTP 与恢复 hooks 跨模块依赖，是 web/1 和 web/2 已记录的同一归属问题。保留 editorDraft.ts 这个新增调用位置作为补充。 关联 `web/1/workspace_admission_ownership`。

复核位置 [web/src/features/settings/api/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts>)、[web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/lib/useWriteReadBack.ts](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts>)。

### web-AI-15.02 · 共享展示逻辑位于 goal/pages，组件和相邻功能都要依赖页面目录

原始标识 `web/15/goal_presentation_owned_by_pages`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/goal/pages/goal-display.ts](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-display.ts>)、[web/src/features/goal/pages/goal-deadline-window.ts](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-deadline-window.ts>)、[web/src/features/goal/components/GoalCardIndicators.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalCardIndicators.tsx>)、[web/src/features/goal/components/GoalInvestment.tsx](</Users/silas/workspace/planloom/web/src/features/goal/components/GoalInvestment.tsx>)、[web/src/features/task/components/TaskAttributionCorrection.tsx](</Users/silas/workspace/planloom/web/src/features/task/components/TaskAttributionCorrection.tsx>)、[web/src/features/task/pages/TaskDetailPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx>)。

证据

- `goal-display.ts` 的 4 个生产调用文件全部位于 `goal/pages` 之外。两个目标组件使用其中的展示函数，两个任务文件直接从 `../../goal/pages/goal-display` 导入 `investment`。
- `GoalListPage.tsx` 构造截止日期窗口，`GoalCardIndicators.tsx` 使用同一模块的位置计算和类型。该模块只依赖 `GoalListItem` 类型，其实现可以独立于页面使用。

建议　先将 `goal-display.ts` 移入 `src/features/goal/presentation/`，更新目标和任务功能的 4 个调用方。再将 `goal-deadline-window.ts` 及同名测试移入该目录，更新列表页和指标组件的导入。用 `rg -n 'goal-display|goal-deadline-window' src` 核对引用，再运行 `npm run typecheck` 和 `npm test -- goal-deadline-window`。

## 16 · 初始化耦合（87/100，2 条）

维度 `initialization_coupling`。

开发者通常可以直接导入业务模块，网络访问延迟到实际调用，日计划恢复状态也有明确的归属和清理条件。最需要了解启动顺序的是公共 HTTP 客户端，它依赖布局在正确时间写入模块变量；任务历史页面另有一处跨工作区保留的视图状态。

整体更接近 90 分档的“多数稳定，局部依赖顺序”。布局会等待工作区就绪后再启用常规业务路径，降低了启动问题的触发机会，但每个直接调用 `request()` 的入口都继承了这个隐含前提，因此尚未达到可放心独立使用任一模块的水平。

### web-AI-16.01 · 业务请求在布局首次发布 PID 前会跳过工作区准入检查

原始标识 `web/16/http_admission_depends_on_layout_mount`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)。

证据

- `src/lib/http.ts:44` 仅在 `verifiedWorkspacePid !== undefined` 时检查健康缓存中的 PID、写入许可并附加服务 PID 头。初始值为 `undefined`，直接调用业务 API 可以进入 `fetch`。
- `src/layouts/MainLayout.tsx:97` 在 `useLayoutEffect` 中调用 `setWorkspaceAdmission`。这个 effect 没有卸载清理，因此布局首次挂载前和同一模块实例中布局卸载后的调用会看到不同的准入状态。

建议　在 `request()` 中把“尚未绑定 PID”作为业务资源的明确阻断条件，保留已有的本地服务资源例外。让发布准入状态的布局在卸载时撤销绑定，并覆盖首次挂载前、已绑定和卸载后三种调用时序。

**复核结论**　设计层根因属于 web/1/workspace_admission_ownership，已经有源码可达生产例 web/12/schedule_read_before_workspace_admission。基于模块生命周期的证据应整理到共同主题；目前首次未发布 PID 可发送请求的例证仅是读取，Bearer 令牌、来源及 CSRF 仍由服务器路径处理。

复核位置 [web/src/lib/http.ts:17](</Users/silas/workspace/planloom/web/src/lib/http.ts:17>)、[web/src/lib/http.ts:44](</Users/silas/workspace/planloom/web/src/lib/http.ts:44>)、[web/src/layouts/MainLayout.tsx:94](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:94>)。

### web-AI-16.02 · 任务执行历史的返回位置可以被另一个工作区消费

原始标识 `web/16/history_restore_outlives_workspace`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/src/features/task/pages/TaskDetailPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx>)、[web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>)。

证据

- `TaskExecutionHistory` 以 `location.state.__TSR_key ?? location.href` 为键写入和读取模块级 `executionHistoryViews`。读取到记录时会展开历史面板；日期也匹配时，还会恢复滚动和焦点。
- 离开任务页、切换规划空间后，再返回原历史条目，如果新工作区也能打开该任务 ID，条目标识仍可匹配旧记录。`MainLayout` 的工作区切换清理只处理查询缓存。

建议　在 `TaskExecutionHistory` 中使用已核实的工作区标识和历史条目标识组合作为读写键。验证同一工作区返回时仍能恢复位置，以及切换到具有相同任务 ID 的工作区后返回时不会展开旧记录。

**复核结论**　浏览器条目键的 Map 保存 date 和 scroll 两项，进一步应用是展开、焦点与滚动。列表实际内容来自新任务查询，不会从旧工作区恢复执行记录。建议用工作区标识限定浏览器返回状态并保留同工作区的返回语义。

复核位置 [web/src/features/task/pages/TaskDetailPage.tsx:35](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:35>)、[web/src/features/task/pages/TaskDetailPage.tsx:345](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:345>)、[web/src/features/task/pages/TaskDetailPage.tsx:355](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:355>)、[web/src/features/task/pages/TaskDetailPage.tsx:394](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:394>)。

## 17 · 设计一致性（80/100，4 条）

维度 `design_coherence`。

字段格式化、规则写入和返回导航都有清楚的职责，开发者通常可以从入口名称判断行为。进入日计划和执行详情后，追踪一次业务写入需要同时理解请求恢复、组件状态以及焦点选择，设计质量在这些核心页面明显下降。

整体接近 80 分所描述的水平。多个核心入口反复将独立职责放进同一函数，已超出 90 分所容许的零星问题。审计显示和若干业务 API 仍能直接阅读，尚未达到 60 分所描述的普遍维护阻力。

**自动线索的盲审复核（原记录已列在机械附录）**

- [web/src/features/audit/components/history-display.ts](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts>) · dismissed · `valueText` 的各分支对应不同的字段类型，共同承担一种显示职责。标签和引用格式已有独立复用点。
- [web/src/features/dayplan/hooks/useDayTaskReturn.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayTaskReturn.ts>) · dismissed · 修饰键、页面就绪、已有焦点和元素可见性检查都服务于一次返回导航的恢复，提前返回使执行顺序清楚。
- [web/src/features/goal/api/route-deletion.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/route-deletion.ts>) · dismissed · `path` 是局部函数，只接受路线删除目标并生成相应资源地址。其他模块存在同名函数并未造成调用契约混淆。
- [web/src/features/rule/api/rules.ts](</Users/silas/workspace/planloom/web/src/features/rule/api/rules.ts>) · dismissed · `preview` 可以直接返回写入 Promise，`edit` 和 `apply` 则在成功后刷新。三个入口分别对应可辨认的操作。

### web-AI-17.01 · 执行详情组件直接实现多组可以独立变更的业务操作。

原始标识 `web/17/execution_details_owns_independent_commands`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [web/src/features/execution/components/ExecutionDetails.tsx](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx>)。

证据

- 第 649 行的 `reviewPassForm` 确定达标载体、读取任务详情、查找复习序列版本，并选择确认或撤销端点。
- 同一组件从第 788 行起构建分段编辑和删除操作，还负责详情菜单焦点。修改复习版本处理需要进入同时掌管这些无关交互的组件。

建议　先将 `reviewPassForm` 提取为返回现有 `DayForm` 的复习操作构造函数，把版本读取、提交和结果核实放在一起。详情组件保留入口可见性和 `openForm` 调用。分段操作可沿同一边界整理。

**复核结论**　与 web/8/execution_compact_view_state 关注同一超大组件，但后者聚焦紧凑菜单和焦点，本条新增复习版本编排与执行分段 UI 的独立写入责任。报告可合成一个组件边界主题并保留独立证据。

复核位置 [web/src/features/execution/components/ExecutionDetails.tsx:649](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:649>)、[web/src/features/execution/components/ExecutionDetails.tsx:788](</Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:788>)。

### web-AI-17.02 · 日程命令的恢复协议分散在对话框和恢复模块之间。

原始标识 `web/17/day_dialog_owns_request_recovery`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)、[web/src/features/dayplan/hooks/useDayCommandRecovery.ts](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayCommandRecovery.ts>)。

证据

- `DayDialog.checkLatest` 负责登记请求、核实工作区、读回结果、处理计时重放被拒和重新登记未完成的请求。它与离开页面拦截、字段冲突选择和光标选区恢复处于同一组件。
- `useDayCommandRecovery.ts` 持有待恢复请求，却从 `DayDialog.tsx` 导入 `DayFields` 和 `DayForm` 类型。要确认请求何时退出待恢复集合，需要来回阅读两处实现。

建议　将请求类型以及登记、核实、清理的状态转换放到恢复模块，用明确的核实结果驱动对话框。字段呈现、编辑选区及关闭后的焦点仍由对话框管理。

**复核结论**　依赖方向与 web/1/day_command_contract_owned_by_dialog 重合。本条另观察到 checkLatest 中的未决请求状态机，宜作为同一恢复契约主题的实施证据。系统的重试、按工作区控制与持久化读回应保留。

复核位置 [web/src/features/dayplan/components/DayDialog.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayDialog.tsx>)、[web/src/features/dayplan/hooks/useDayCommandRecovery.ts:6](</Users/silas/workspace/planloom/web/src/features/dayplan/hooks/useDayCommandRecovery.ts:6>)。

### web-AI-17.03 · 计划项编辑把可重试写入和页面焦点恢复绑定在同一闭包。

原始标识 `web/17/plan_edit_mixes_write_and_view_restoration`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/dayplan/pages/DayPlanPage.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayPlanPage.tsx>)。

证据

- `planEdit` 的 `prepare` 校验复习轮次、解析时间范围并按请求键保存载荷。`send` 在创建、更新及相应的结果查询之间选择，冲突处理还会替换 `basePlanVersion`。
- 同一个 `planEdit` 保存触发元素和相邻项，并在 `restoreFocus` 中查找时间线按钮及抽屉。写入流程与视图恢复之间实际需要传递的是提交结果和新增项 ID。

建议　把 `prepare`、`send` 和冲突后的版本更新移入计划项写入构造函数，继续使用现有的 `DayForm` 协议。页面根据返回的项 ID 和提交结果选择相邻项及焦点。

### web-AI-17.04 · 任务和目标列表各自维护同一套列表元素失焦与移除检测。

原始标识 `web/17/list_focus_tracking_duplicated`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/goal/pages/GoalListPage.tsx](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx>)、[web/src/features/task/pages/TaskListPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx>)。

证据

- 两页第 99 行的 `releaseCard` 和 `releaseRow` 都监听文档的 `focusin` 与 `pointerdown`，在目标离开原元素时清除引用，并逐项注销相同的监听器。
- 两处紧邻的 `useLayoutEffect` 又都检查元素是否已脱离 DOM，仅当焦点落到 `document.body` 时恢复。目标页选择卡片，任务页选择相邻行，这部分才是页面特有的行为。

建议　提取只负责跟踪列表项和判定何时需要恢复焦点的小型 hook。两页分别保留自己的回退目标、滚动位置和加载就绪条件。

## 18 · 契约一致性（81/100，3 条）

维度 `contract_coherence`。

执行模块内的写入与核实接口有明确的参数和返回值约定，部分载荷还能追溯到同一份校验规则。契约落差集中在边界：HTTP 层对成功响应结构和操作副作用作了额外假设，目标路由也将外形符合格式的字符串当成了有效日期。

整体接近 80 分的“扎实但不均衡”：调用方通常可以依赖功能模块的签名，但两个共享传输行为会让成功值或失败语义偏离声明。这些问题超过 90 分所对应的局部轻微偏差，又没有普遍到需要逐个阅读功能函数才能使用。

### web-AI-18.01 · `request<T>` 会将缺少响应封装字段的 JSON 作为 `ApiResponse<T>` 返回

原始标识 `web/18/unchecked_result_envelope`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/types/api.ts](</Users/silas/workspace/planloom/web/src/types/api.ts>)、[web/src/features/goal/api/goals.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts>)。

证据

- `Result<T>` 要求 `code`、`message` 和 `data`。对于 HTTP 200、JSON 正文 `{}` 的响应，`request<T>` 中的类型断言不会触发异常，函数会成功返回 `{ data: {}, status, headers }`。
- `useGoalDetail` 随即读取 `response.data.data`，这条路径会得到 `undefined`，错误脱离了最容易识别协议问题的传输边界。

建议　在 `request<T>` 返回前检查共享封装的顶层结构、成功码、字符串消息和 `data` 字段是否存在。允许 `data` 显式为 `null`，将缺少必需字段的响应交给现有的响应解析失败路径。

**复核结论**　已经归为 HTTP 客户端未检查标准响应信封；本批的空对象例子是同一缺口的另一个输入，并不形成额外根因。 关联 `web/4/invalid_json_envelope_escapes_classification`。

复核位置 [web/src/lib/http.ts:73](</Users/silas/workspace/planloom/web/src/lib/http.ts:73>)。

### web-AI-18.02 · `goalSearch` 接受不存在的日历日期作为有效截止日期范围

原始标识 `web/18/goal_range_accepts_impossible_dates`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [web/src/routes/goals.index.tsx](</Users/silas/workspace/planloom/web/src/routes/goals.index.tsx>)、[web/src/features/goal/api/goals.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts>)。

证据

- 目标列表将 `goalSearch` 注册为 `validateSearch`。输入 `deadline=RANGE`、`deadlineFrom=2025-02-30`、`deadlineTo=2025-03-01` 时，两端均通过 `isoDate` 的正则，字符串顺序也满足 `validRange`。
- `useListGoals` 将保留下来的两个日期直接加入 `URLSearchParams`。同一模块的目标编辑入口已经使用 `z.iso.date()` 校验截止日期。

建议　在 `isoDate` 中用 `z.iso.date().safeParse(value)` 校验日历日期，继续沿用现有的无效范围清除行为。

**复核结论**　同一目标的 goalSearch 使用正则保留不存在日期，与任务的 z.iso.date 比较是同一问题。 关联 `web/11/list_range_calendar_contract`。

复核位置 [web/src/features/goal/api/goals.ts:18](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:18>)、[web/src/features/goal/api/goals.ts:26](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:26>)。

### web-AI-18.03 · 结果核实与删除预览的 POST 失败时会报告写入结果待核实

原始标识 `web/18/readback_post_reports_uncertain_write`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/features/execution/api/execution.ts](</Users/silas/workspace/planloom/web/src/features/execution/api/execution.ts>)。

证据

- `executionWrite.readResult` 向 `/result` 发 POST 并读取 `committed`。`previewUnplannedActivityDeletion` 也用 POST 获取删除预览。两者的调用契约都是读取信息。
- `request` 单凭 HTTP 方法设置 `writes`。这些读取在网络失败时会抛出 `TransportError(true)`，其消息为“结果待核实，请刷新读回后再重试。”。结果核实请求自身因此也可能被报告为一次结果未知的写入。

建议　给使用 POST 的只读请求提供明确的操作语义，保留现有 HTTP 方法和 CSRF 处理。用操作语义决定失败是否可能留下待确认的写入，并在结果核实与预览调用点标明只读。

**复核结论**　对只读含义的 POST 加独立业务失败分类有依据。HTTP 方法仍承载现有 CSRF、进程护栏和渠道标识，不能简单把该 POST 当 GET 并跳过安全相关检查。结果待核实误分还影响编排，但未证明重复写入发生。

复核位置 [web/src/lib/http.ts:43](</Users/silas/workspace/planloom/web/src/lib/http.ts:43>)、[web/src/lib/http.ts:52](</Users/silas/workspace/planloom/web/src/lib/http.ts:52>)、[web/src/lib/http.ts:63](</Users/silas/workspace/planloom/web/src/lib/http.ts:63>)。

## 19 · 逻辑清晰度（83/100，3 条）

维度 `logic_clarity`。

目标归档和截止日期计算把版本、状态及无效输入的处理写成了可追踪的分支。较难判断的是界面显示的默认值是否进入请求，以及共享钩子里的状态判断何时生效，这两处需要沿事件和渲染顺序追查。

整体略高于 80 分的“扎实但不均衡”：归档流程即使包含多个异步阶段，也能从执行入口验证关键前提。重复时刻的选择和共享读回逻辑各有一个会改变实际行为的边界条件，尚未达到 90 分所代表的普遍可信。

### web-AI-19.01 · 新输入重复时刻时，界面显示已选“第一次”，提交值却没有对应偏移

原始标识 `web/19/ambiguous_time_display_payload_mismatch`。置信度 `high`。复核分类 **反证成立**。

涉及文件 [web/src/features/dayplan/components/ExceptionEditor.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx>)、[web/src/features/schedule/api/validation.ts](</Users/silas/workspace/planloom/web/src/features/schedule/api/validation.ts>)、[web/src/lib/business-time-validation.ts](</Users/silas/workspace/planloom/web/src/lib/business-time-validation.ts>)。

证据

- `ExceptionTimeField` 在时间变化时调用 `change({ local })`。当该时刻有两个偏移，选择器通过 `point.offsetMinutes ?? offsets[0]` 显示第一次，但只有选择器的 `onChange` 才写入偏移。
- 用户接受默认选项直接保存时，`submit` 原样传递 `payload.slots`，而 `localDateTimeSchema` 允许省略 `offsetMinutes`。因此界面所指的具体时刻没有编码进请求；同一文件的 `pointInTime` 却会按第一个偏移计算。

盲审原建议（已被下方复核纠正）　在时间输入变化时计算新值的候选偏移。如果有两个候选，就把界面默认显示的 `offsets[0]` 同时写入表单。验证新输入重复时刻后直接保存和切换到第二次再保存的两个请求体。

**复核结论**　ADR 0001 规定重叠时默认较早偏移（第一次），只有第二次需明确传有效偏移。ExceptionTimeField 显示 offsets[0]，BusinessDayServiceImpl.resolve 在 null 时也取同一 offsets.getFirst()，迁移 V2 列注释同样规定 NULL 取较早偏移。在默认第一次不传偏移是业务契约编码，显示与解释一致。

复核位置 [docs/adr/0001-business-day-boundary.md:24](</Users/silas/workspace/planloom/docs/adr/0001-business-day-boundary.md:24>)、[web/src/features/dayplan/components/ExceptionEditor.tsx:205](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx:205>)、[web/src/features/dayplan/components/ExceptionEditor.tsx:231](</Users/silas/workspace/planloom/web/src/features/dayplan/components/ExceptionEditor.tsx:231>)、[server/src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java:178](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/BusinessDayServiceImpl.java:178>)、[server/src/main/resources/db/migration/V2__schedule_base_template.sql:61](</Users/silas/workspace/planloom/server/src/main/resources/db/migration/V2__schedule_base_template.sql:61>)。

### web-AI-19.02 · 同一渲染周期内两次调用 `read()` 可以绕过读回中的判断

原始标识 `web/19/readback_guard_uses_render_snapshot`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/lib/useWriteReadBack.ts](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts>)、[web/src/features/settings/api/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts>)、[web/src/features/schedule/components/SchedulePreferencesDialog.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx>)。

证据

- `read` 先检查闭包中的 `reading`，再调用 `setReading(true)`。连续调用同一个 `read` 两次，两次看到的都是 `false`，因此都会执行 `readLatest()`。
- 服务恢复回调和手动操作均能发起读回。若两个请求重叠，先完成的请求会在 `finally` 中将 `reading` 清零，即使另一个请求仍在运行。

建议　用 `useRef` 同步占用读回操作，在 `finally` 中释放，并保留 `reading` 驱动界面。用一个延迟兑现的 Promise 连续调用同一 `read` 两次，验证只启动一次读回。

### web-AI-19.03 · 复习表单的默认值表达式暗示存在调用契约未提供的空设置路径

原始标识 `web/19/required_repetition_settings_guard`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/repetition/components/RepetitionFields.tsx](</Users/silas/workspace/planloom/web/src/features/repetition/components/RepetitionFields.tsx>)、[web/src/features/schedule/components/SchedulePreferencesDialog.tsx](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx>)、[web/src/features/schedule/types/schedule.ts](</Users/silas/workspace/planloom/web/src/features/schedule/types/schedule.ts>)。

证据

- `useRepetitionFields` 的 `settings` 参数是必填对象 `RepetitionSettingsVO`，调用方传入的 `repetitionSettings` 也是必填对象。对契约允许的每个输入，`settings && fieldValues(settings)` 都会执行右侧。

建议　将初始化直接写为 `defaultValues: fieldValues(settings)`，使默认值的来源与参数契约一致。

## 20 · 类型安全（86/100，4 条）

维度 `type_safety`。

在已进入领域模型的数据上，开发者可以依靠判别联合和从校验器推导的类型编写分支。类型可信度主要在数据进入应用时下降，尤其是 HTTP 响应和跨页面保留的列表状态。

整体介于 80 分的反复遇到类型落差和 90 分的少量局部薄弱点之间。内部模型能够指导日常开发，但共享请求函数影响多个功能，两个列表恢复入口也有可具体追踪到页面渲染的失配，因此未达到 90 分。

### web-AI-20.01 · request<T> 将任意可解析的 JSON 作为 Result<T> 返回

原始标识 `web/20/http_envelope_assertion`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [web/src/lib/http.ts](</Users/silas/workspace/planloom/web/src/lib/http.ts>)、[web/src/types/api.ts](</Users/silas/workspace/planloom/web/src/types/api.ts>)、[web/src/features/goal/api/goals.ts](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts>)。

证据

- http.ts 的成功分支在 response.json() 后直接断言为 Result<T>。对于 HTTP 200、JSON 正文为 {} 的响应，请求会成功返回，但 useGoalDetail 读取 response.data.data 时得到 undefined，签名承诺的是 GoalDetail。
- 问题响应分支也直接断言为 Problem。若正文为合法 JSON null，读取 problem.code 会抛出 TypeError，绕过本函数对无法解释的响应使用的 TransportError。

建议　将解析结果先作为 unknown，在共享客户端检查成功信封的 code、message 和 data 键，以及问题信封的必需字段。形状不符时沿用已有的 TransportError 路径。业务数据 T 的校验可由对应接口负责。

**复核结论**　成功和 Problem 两个信封没有运行时结构检查，属于 web/4 已有缺口；与 web/18/unchecked_result_envelope 也重复。 关联 `web/4/invalid_json_envelope_escapes_classification`。

复核位置 [web/src/lib/http.ts:67](</Users/silas/workspace/planloom/web/src/lib/http.ts:67>)、[web/src/lib/http.ts:73](</Users/silas/workspace/planloom/web/src/lib/http.ts:73>)。

### web-AI-20.02 · 目标和任务列表恢复函数会把字段缺失的快照交给页面

原始标识 `web/20/list_snapshot_shape_unchecked`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [web/src/features/goal/pages/goal-list-state.ts](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-list-state.ts>)、[web/src/features/goal/pages/GoalListPage.tsx](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx>)、[web/src/features/task/pages/task-list-state.ts](</Users/silas/workspace/planloom/web/src/features/task/pages/task-list-state.ts>)、[web/src/features/task/pages/TaskListPage.tsx](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx>)。

证据

- readGoalListView 和 readTaskListView 都捕获 JSON 解析错误，但存储值 {} 可以直接通过断言。页面随后把缺失的 search 传给 sameGoalSearch 或 sameTaskSearch，最终执行 Object.entries(undefined)。

建议　在两个读取函数返回前检查快照的必需字段和可选字段形状。无效快照返回已有返回类型中的 undefined，让页面走首次进入列表的路径。

**复核结论**　本地会话存储内合法 JSON 但无 search 字段会在初次渲染路径进入 Object.entries(undefined)。故障范围是恢复筛选/展开/滚动等界面状态，数据库、用户业务数据和服务访问权均未被该解析逻辑写入。

复核位置 [web/src/features/goal/pages/goal-list-state.ts:13](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-list-state.ts:13>)、[web/src/features/goal/pages/GoalListPage.tsx:34](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx:34>)、[web/src/features/task/pages/task-list-state.ts:14](</Users/silas/workspace/planloom/web/src/features/task/pages/task-list-state.ts:14>)、[web/src/features/task/pages/TaskListPage.tsx:48](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskListPage.tsx:48>)。

### web-AI-20.03 · 审计提案状态表声明任意字符串都有标签，实际只有五项

原始标识 `web/20/audit_status_lookup_promises_string`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [web/src/features/audit/types/history.ts](</Users/silas/workspace/planloom/web/src/features/audit/types/history.ts>)、[web/src/features/audit/components/history-display.ts](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts>)、[web/src/features/audit/components/EntityHistory.tsx](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx>)。

证据

- HistoryEntry.proposal.status 的类型是 string，proposalStatuses 的类型是 Record<string, string>。EntityHistory.tsx 三处直接按 status 索引；遇到未收录状态时，单独渲染的标签为空，字符串拼接处则显示 undefined。

建议　将查询结果建模为 string | undefined，集中使用 proposalStatuses[status] ?? status 渲染标签，使新增的服务端状态也能显示原值。

**复核结论**　Record<string,string> 对未知键的签名确实比运行时更宽，但当前存储的 pending_change.status 受五值 CHECK 约束，正常已部署服务没有证据产生第六种状态。建议收紧 API 已知类型并为未知响应保留可读回退。

复核位置 [web/src/features/audit/components/history-display.ts:59](</Users/silas/workspace/planloom/web/src/features/audit/components/history-display.ts:59>)、[web/src/features/audit/components/EntityHistory.tsx:106](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx:106>)、[server/src/main/resources/db/migration/V1__initial_schema.sql:914](</Users/silas/workspace/planloom/server/src/main/resources/db/migration/V1__initial_schema.sql:914>)。

### web-AI-20.04 · 统计筛选值在公开类型和路由校验器中各定义了一次

原始标识 `web/20/stats_filter_enum_dual_definition`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [web/src/features/stats/types/stats.ts](</Users/silas/workspace/planloom/web/src/features/stats/types/stats.ts>)、[web/src/features/stats/api/stats.ts](</Users/silas/workspace/planloom/web/src/features/stats/api/stats.ts>)。

证据

- StatsPeriod 和 periodSchema 分别列出 DAY、WEEK、MONTH。StatsDimension 和 dimensionSchema 也分别列出 GOAL、ACTIVITY_TAG。只扩展联合类型时，调用方可以传入新值，但 statsSearch 会将它解析为 undefined，编译器不会指出遗漏。

建议　在统计类型模块为周期和维度各定义一个 as const 值列表，通过索引访问推导联合类型，并将同一列表传给 z.enum。

