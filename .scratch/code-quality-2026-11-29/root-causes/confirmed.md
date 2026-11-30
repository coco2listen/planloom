# 已确认需要修复的问题

本表有 **106 项**，对应 312 条原始记录。以 P1、P2、P3 排列，同级优先列出影响当前业务流程的项目。

## F-001 · P1 · 普通计划项跨越业务日时，连续可用的时段会被误报为容量不足

范围　后端与数据。原始记录 1 条。

**影响**　合法普通任务跨日界时，MCP 草稿入口会拒绝整份安排。

**证据**　在基线隔离副本使用现有 DayPlanContractTest 的 MockMvc、真实 SQLite 和 04:00 日界。每天均配置同一可用 STUDY 标签，两个场景分别提交唯一的 20 分钟普通任务。03:30–03:50 的 PUT 草稿与发布均返回 201；03:50–04:10 的 PUT 草稿返回 422 SCHEDULING_CONFLICTS，明细为 CAPACITY_EXCEEDED、scheduledMinutes=20、allocatableMinutes=0、scheduleNotConfigured=false。两次以不同隔离空间运行。DayPlanServiceImpl.java:1799 只遍历开始日时段，而 fixedOverlaps 在 :1824 后会继续读取次日。

**修复建议**　让 `fitsSchedule` 在游标抵达当前业务日终点且计划项仍未结束时，继续检查次日时段。保留对真实空档和标签不匹配的提前返回。用跨日连续匹配和次日标签不匹配两个用例验证边界。

涉及位置　[server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:1744](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:1744>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:723>)。

## F-002 · P2 · 目标和任务列表恢复函数会把字段缺失的快照交给页面

范围　Web。原始记录 1 条。

**证据**　readGoalListView 和 readTaskListView 都捕获 JSON 解析错误，但存储值 {} 可以直接通过断言。页面随后把缺失的 search 传给 sameGoalSearch 或 sameTaskSearch，最终执行 Object.entries(undefined)。 定位 web/src/features/goal/pages/goal-list-state.ts:13、web/src/features/goal/pages/GoalListPage.tsx:34、web/src/features/task/pages/task-list-state.ts:14、web/src/features/task/pages/TaskListPage.tsx:48。 交叉核对 本地会话存储内合法 JSON 但无 search 字段会在初次渲染路径进入 Object.entries(undefined)。故障范围是恢复筛选/展开/滚动等界面状态，数据库、用户业务数据和服务访问权均未被该解析逻辑写入。

**修复建议**　在两个读取函数返回前检查快照的必需字段和可选字段形状。无效快照返回已有返回类型中的 undefined，让页面走首次进入列表的路径。

涉及位置　[web/src/features/goal/pages/goal-list-state.ts:13](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-list-state.ts:13>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:828>)。

## F-003 · P2 · 结果核实与删除预览的 POST 失败时会报告写入结果待核实

范围　Web。原始记录 1 条。

**证据**　`executionWrite.readResult` 向 `/result` 发 POST 并读取 `committed`。`previewUnplannedActivityDeletion` 也用 POST 获取删除预览。两者的调用契约都是读取信息。 `request` 单凭 HTTP 方法设置 `writes`。这些读取在网络失败时会抛出 `TransportError(true)`，其消息为“结果待核实，请刷新读回后再重试。”。结果核实请求自身因此也可能被报告为一次结果未知的写入。 定位 web/src/lib/http.ts:43、web/src/lib/http.ts:52、web/src/lib/http.ts:63。 交叉核对 对只读含义的 POST 加独立业务失败分类有依据。HTTP 方法仍承载现有 CSRF、进程护栏和渠道标识，不能简单把该 POST 当 GET 并跳过安全相关检查。结果待核实误分还影响编排，但未证明重复写入发生。

**修复建议**　依据请求语义区分纯读回/预览 POST 和真实业务写入来分类错误。保留 HTTP 方法现有的 CSRF、渠道和进程检查。

涉及位置　[web/src/lib/http.ts:43](</Users/silas/workspace/planloom/web/src/lib/http.ts:43>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:736>)。

## F-004 · P2 · 作息例外时段可指向不存在的例外修订

范围　后端与数据。原始记录 1 条。

**证据**　`schedule_exception_slot` 只对 `schedule_exception_id` 引用主表，`exception_version` 并无对应修订的外键。当前读取按例外 ID 和修订版本一起过滤。在开启外键的隔离 V11 数据库中，只有修订 `0` 时，写入版本为 `99` 的时段成功，查询返回该孤立时段，同时 `foreign_key_check` 为空。应用正常写入路径先写修订再写时段，已观察的是数据库约束缺口。 定位 server/src/main/resources/db/migration/V2__schedule_base_template.sql:46、server/src/main/resources/db/migration/V2__schedule_base_template.sql:55、server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java:1193、server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java:1323、server/src/main/resources/db/migration/V2__schedule_base_template.sql:1、docs/adr/0015-planning-space-auto-provisioning.md:14。

**修复建议**　先核对现有时段，再在新增迁移中以复合外键连接例外修订的唯一键，验证有效与无效版本的结果。

涉及位置　[server/src/main/resources/db/migration/V2__schedule_base_template.sql:46](</Users/silas/workspace/planloom/server/src/main/resources/db/migration/V2__schedule_base_template.sql:46>)。

原始明细　[CSS、SQL、Mapper 与 CI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md:56>)。

## F-005 · P2 · 触屏上的备注操作入口初始全透明

范围　Web。原始记录 1 条。

**证据**　`.day-note-actions:not([open]):not(:focus-within)` 在所有设备上设 `opacity: 0`，鼠标悬停恢复可见的规则只适用于细指针设备。可触摸的菜单由仅含省略号的 `summary` 提供。Chromium 移动设备模式中的实际计算值为 `hoverFine=false`、`notesOpacity="0"`，用户只能通过键盘聚焦或碰到透明热区发现入口。 定位 web/src/features/dayplan/components/day.css:362、web/src/features/execution/components/ExecutionDetails.tsx:935。

**修复建议**　默认显示备注入口，只在支持悬停的设备降低可见性，并保留展开和键盘焦点显示。

涉及位置　[web/src/features/dayplan/components/day.css:362](</Users/silas/workspace/planloom/web/src/features/dayplan/components/day.css:362>)。

原始明细　[CSS、SQL、Mapper 与 CI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md:24>)。

## F-006 · P2 · 首次核对工作区之前可发出作息查询

范围　Web。原始记录 8 条。

**影响**　首轮健康失败后，作息页面在工作区尚未核对时可能发送无 PID 的本机业务读取。布局还需要在 React 和 HTTP 两处同步准入，并维护特定保留键。

**证据**　`MainLayout.tsx:97` 调用 `setWorkspaceAdmission` 写入 HTTP 模块的 PID 和只读标志，`:222` 又通过设置功能定义的 `WorkspaceAdmissionContext` 向组件发布访问状态。 `http.ts` 结合模块变量和 `app/providers` 的查询缓存决定请求能否发送。通用的 `useWriteReadBack.ts` 则经由设置功能的 `useOnServiceRecovery` 观察恢复。修改工作区切换规则时，开发者需要沿两条路径核对同一次状态变化。 定位 web/src/layouts/MainLayout.tsx、web/src/lib/http.ts、web/src/features/settings/api/health.ts、web/src/lib/useWriteReadBack.ts。
`MainLayout` 根据服务 PID 和数据库路径计算工作空间身份、代次和只读状态。它发布的 `WorkspaceAdmissionContext` 却定义在设置功能的健康检查 API 中，同时还要调用 HTTP 层的 `setWorkspaceAdmission`。 `MainLayout` 清理缓存时按 `goal-archive` 和 `route-deletion-write` 两个字符串识别应保留的草稿。这些键分别由归档 API 和路由删除对话框构造。新增同类草稿时，仅阅读该功能的代码无法发现布局中的保留条件。 定位 web/src/layouts/MainLayout.tsx:26、web/src/layouts/MainLayout.tsx:97、web/src/layouts/MainLayout.tsx:222。 交叉核对 共同根因是 MainLayout 同时拥有应用级工作区准入以及跨 feature 的缓存保留策略。保留本批新增的 goal-archive、route-deletion-write 两个保留键作为附加证据。该观察无数据丢失或越权结论。
`health.ts` 定义 `WorkspaceAdmissionContext`、`useServiceUnavailable` 和 `useOnServiceRecovery`，处理工作区只读状态与服务恢复。`HealthVO` 描述服务名称、进程号和运行状态。 `editorDraft.ts` 导入 `useGetHealth`，`useWriteReadBack.ts` 导入 `useOnServiceRecovery`，`http.ts` 也引用 settings 下的健康类型。反方向上，健康查询从 `lib/http` 导入 `request`、查询键和错误分类函数。 定位 web/src/features/settings/api/health.ts、web/src/lib/http.ts、web/src/lib/useWriteReadBack.ts。 交叉核对 shared health 与准入上下文位于 settings、HTTP 与恢复 hooks 跨模块依赖，是 web/1 和 web/2 已记录的同一归属问题。保留 editorDraft.ts 这个新增调用位置作为补充。
`src/lib/http.ts:44` 仅在 `verifiedWorkspacePid !== undefined` 时检查健康缓存中的 PID、写入许可并附加服务 PID 头。初始值为 `undefined`，直接调用业务 API 可以进入 `fetch`。 `src/layouts/MainLayout.tsx:97` 在 `useLayoutEffect` 中调用 `setWorkspaceAdmission`。这个 effect 没有卸载清理，因此布局首次挂载前和同一模块实例中布局卸载后的调用会看到不同的准入状态。 定位 web/src/lib/http.ts:17、web/src/lib/http.ts:44、web/src/layouts/MainLayout.tsx:94。 交叉核对 设计层根因属于 web/1/workspace_admission_ownership，已经有源码可达生产例 web/12/schedule_read_before_workspace_admission。基于模块生命周期的证据应整理到共同主题；目前首次未发布 PID 可发送请求的例证仅是读取，Bearer 令牌、来源及 CSRF 仍由服务器路径处理。
`MainLayout` 的 `!service && (!inSchedule || health.isPending)` 分支允许 `/schedule` 在首次健康查询失败后挂载，此时 `workspace` 和 `initialPid.current` 均可为空。 `SchedulePage` 挂载即调用 `useGetSchedulePage({ refetchInterval: 15000 })`。该 hook 没有 `enabled` 条件，直接读取 `/api/schedule`。 `request` 仅在 `verifiedWorkspacePid !== undefined` 时检查业务资源并附加 PID。无 PID 时，作息读取会进入 `fetch`。页面随后用 `space` 限制数据显示，无法阻止此前发出的请求。 定位 web/src/layouts/MainLayout.tsx:97、web/src/layouts/MainLayout.tsx:201、web/src/features/schedule/pages/SchedulePage.tsx:26、web/src/features/schedule/pages/SchedulePage.tsx:44、web/src/features/schedule/api/schedule.ts:42、web/src/lib/http.ts:44、server/src/main/java/com/planloom/config/SecurityConfig.java:220、docs/adr/0018-remove-first-run-guide.md:8。 交叉核对 已从首轮健康失败的布局分支、查询无 enabled 选项到 http.ts 无 PID 的请求分支核对成立。此结果只支持 Web 在初次工作区核实前可能发送本机只读查询的判断；ScheduleWorkspace 仍要求 path，来源、渠道、数据库可用性等服务器校验仍存在。未观察跨用户读写或权限绕过。修复范围应保留连接故障容器，同时把实际业务 query/fetch 挂在已核实的准入条件，且保持重试与断连只读。

**修复建议**　建立应用级共享准入状态，保留设置诊断和断连容器，并等待工作区标识核对后才启用作息查询及重试。

涉及位置　[web/src/layouts/MainLayout.tsx:97](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:97>) · [web/src/layouts/MainLayout.tsx:26](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:26>) · [web/src/features/settings/api/health.ts](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts>) · [web/src/lib/http.ts:17](</Users/silas/workspace/planloom/web/src/lib/http.ts:17>) · [web/src/layouts/MainLayout.tsx](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx>) · [web/src/layouts/MainLayout.tsx:32](</Users/silas/workspace/planloom/web/src/layouts/MainLayout.tsx:32>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:15>) · [Web 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-mechanical.md:2410>)。

## F-007 · P2 · 持锁子进程失败清理可能跳过销毁

范围　后端与数据。原始记录 1 条。

**影响**　启动方式变更失败时可能遗留持锁子进程，影响随后修改。

**证据**　server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:145 读取持锁进程信号，:158 先关闭进程写端，:159 才调用 destroyForcibly。close 抛出 IO 异常时不会到达销毁。

**修复建议**　校验管道的读写端由谁关闭，将失败时关闭写端与销毁进程置于独立清理步骤。

涉及位置　[server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:145](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:145>)。

原始明细　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:99>)。

## F-100 · P2 · 任务 API 将请求中的小数版本号截断后继续处理

范围　后端与数据。原始记录 1 条。

**影响**　契约外的小数可变成有效的并发版本号，已在完成预览入口观察到。

**证据**　`0`、`0.5`、`-0.5` 均返回 `200 SUCCESS`，`1.5` 返回 `409 VERSION_CONFLICT`，`-1` 返回 `400 VALIDATION_FAILED`。服务器先把小数绑定为 `Long`，再运行非负约束，因而接受了契约外值，负小数也可截断为零。支持的 Web 流程从任务详情或预览取版本，未看到手工输入小数的路径。运行证据覆盖只读完成预览，没有执行真实任务状态变更。

**判定**　确认服务端的契约校验缺口，原始 Web 记录归入这一后端根因。仅在 Web 加整数检查无法覆盖 API 入站请求。

**修复建议**　按整数契约在服务端 JSON 绑定边界拒绝带非零小数部分的版本。补请求级快照覆盖合法整数、负整数和非整数，并核对同类 DTO 的影响范围。

涉及位置　[docs/contracts/openapi.yaml:7451](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:7451>) · [docs/contracts/openapi.yaml:12744](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:12744>) · [docs/contracts/openapi.yaml:17486](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:17486>) · [server/src/main/java/com/planloom/config/JacksonConfig.java:27](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/JacksonConfig.java:27>) · [server/src/main/java/com/planloom/task/controller/TaskController.java:384](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java:384>) · [server/src/main/java/com/planloom/common/model/dto/VersionedActionDTO.java:16](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/model/dto/VersionedActionDTO.java:16>) · [server/src/main/java/com/planloom/common/model/dto/PreviewedActionDTO.java:13](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/model/dto/PreviewedActionDTO.java:13>) · [web/src/features/task/components/TaskCompletionDialog.tsx:113](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx:113>)。

原始明细与复核　[补充 AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md:21>) · [Q-009](pending.md#q-009)。

## F-101 · P2 · 独立嵌套仓库的 Codex MCP 状态误报已安装

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**影响**　Planloom 报告 MCP 已安装，但 Codex 未发现对应项目注册。

**证据**　Planloom 在普通子目录和嵌套根均报告 `AVAILABLE / VERIFIED / INSTALLED`。Codex 两版本均只在外层及普通子目录发现相应项目级 MCP，未显式信任的嵌套根列表为 `[]`。单独信任内层后，内层列表包含该 MCP。Planloom 的 `#trust` 在显式匹配后从 `dirname(project)` 起找 .git，跳过了项目本身的 Git 根。

**判定**　确认连接状态误报。运行观察到注册发现和状态展示为止，未启动 MCP。

**修复建议**　保留显式路径匹配优先，从当前项目目录查找最近 Git 根。覆盖普通子目录、嵌套独立仓库和显式信任三个状态。

涉及位置　[local/src/planloom-integrations.ts:604](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:604>) · [local/src/planloom-integrations.ts:661](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:661>) · [docs/adr/0009-skill-and-mcp-distribution.md:34](</Users/silas/workspace/planloom/docs/adr/0009-skill-and-mcp-distribution.md:34>)。

原始明细与复核　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:677>) · [Codex 0.169.0 官方发行](https://github.com/openai/codex/releases/tag/rust-v0.169.0) · [Q-010](pending.md#q-010)。

## F-008 · P2 · 发行包会复制工作区残留的编译产物

范围　构建、发行与契约工具。原始记录 2 条。

**影响**　从有历史产物的开发工作区发布时，已移除的模块仍可能进入用户收到的包。

**证据**　发行命令在现有 local/dist 上运行 tsc，再把整个目录复制进发行包。两处都没有清理或独立输出目录，已移除源文件对应的旧 JS 可以随新包发行。

**修复建议**　在本次独立 staging 路径编译和组装产物，用历史残留文件验证发行包的完整文件清单。

涉及位置　[local/release/build.sh:24](</Users/silas/workspace/planloom/local/release/build.sh:24>) · [local/release/build.sh:1](</Users/silas/workspace/planloom/local/release/build.sh:1>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:568>)。

## F-009 · P2 · 修改单个任务依赖也需要扫描整库父子路径

范围　后端与数据。原始记录 1 条。

**证据**　`TaskGraphService.apply` 在写事务内调用 `findViolation`。XML 的 `parent_paths` 从所有任务的父子边出发递归，合法变更的判断还用这些结果检查祖先和后代限制。以一个不相关的依赖变更为参数，隔离 SQLite 中分别对 10、50、100、500 节点的任务链计数，中间结果分别为 45、1,225、4,950、124,750 行。深层任务越多，其他任务的依赖编辑也会受到该全局计算开销影响。 定位 server/src/main/resources/mapper/task/TaskGraphMapper.xml:10、server/src/main/resources/mapper/task/TaskGraphMapper.xml:49、server/src/main/java/com/planloom/task/service/TaskGraphService.java:42。

**修复建议**　用受变更任务、后代及关联依赖限定遍历，保证原环路与祖先冲突结果，并验证合法深层树的开销。

涉及位置　[server/src/main/resources/mapper/task/TaskGraphMapper.xml:10](</Users/silas/workspace/planloom/server/src/main/resources/mapper/task/TaskGraphMapper.xml:10>)。

原始明细　[CSS、SQL、Mapper 与 CI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md:64>)。

## F-010 · P2 · 不支持的 HTTP 方法或媒体类型会被全局兜底处理为内部错误

范围　后端与数据。原始记录 1 条。

**证据**　`unexpected(Exception e)` 接管未专门映射的异常，只检查 `BusinessException` 和 `SQLException`，随后固定返回 `500 INTERNAL_ERROR`。`HttpRequestMethodNotSupportedException` 和 `HttpMediaTypeNotSupportedException` 均会走到该分支，原有的 405、415 状态及相关响应头随之丢失。 定位 server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:133、server/src/main/java/com/planloom/config/SecurityConfig.java:184、server/src/main/java/com/planloom/config/SecurityConfig.java:241、docs/engineering/code-structure.md:95。 交叉核对 请求通过 LocalRequestFilter 与 CSRF 后，未被指定 ExceptionHandler 接管的 MVC 异常进入 catch-all，后者没有保留 ErrorResponse 的状态与响应头。已先被来源、渠道或 CSRF 层拒绝的请求应保留原判定，不能泛化为所有方法不受支持的请求都会得到 500。

**修复建议**　保留通过前置过滤后的 MVC 错误状态及 Allow 等所需响应头，用现有 Problem 格式呈现。

涉及位置　[server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:133](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:133>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:125>)。

## F-011 · P2 · 同一组日期范围参数在目标和任务入口得到不同结果

范围　Web。原始记录 2 条。

**证据**　当 `deadline` 为 `RANGE`、起止值均为 `2026-02-30` 时，`goalSearch` 的格式正则和顺序检查都会通过，`useListGoals` 随后将日期加入请求。`taskSearch` 使用 `z.iso.date()`，会清除同一范围及其两个端点。 定位 web/src/features/goal/api/goals.ts:18、web/src/features/goal/api/goals.ts:26、web/src/features/task/api/tasks.ts:20。 交叉核对 目标搜索保留格式相符的无效日期，任务搜索用 Zod 的日历校验拒绝。在手改 URL、深链或既有无效过滤入口会产生差异；当前页面的有效日期选择路径未发现会生成该值。共享日历校验应保留合法闰日及范围顺序语义。
目标列表将 `goalSearch` 注册为 `validateSearch`。输入 `deadline=RANGE`、`deadlineFrom=2025-02-30`、`deadlineTo=2025-03-01` 时，两端均通过 `isoDate` 的正则，字符串顺序也满足 `validRange`。 `useListGoals` 将保留下来的两个日期直接加入 `URLSearchParams`。同一模块的目标编辑入口已经使用 `z.iso.date()` 校验截止日期。 定位 web/src/features/goal/api/goals.ts:18、web/src/features/goal/api/goals.ts:26。 交叉核对 同一目标的 goalSearch 使用正则保留不存在日期，与任务的 z.iso.date 比较是同一问题。

**修复建议**　让两个搜索入口共用日历日期范围校验，并用同一组无效日期和有效闰日验证两者的公开行为。

涉及位置　[web/src/features/goal/api/goals.ts:18](</Users/silas/workspace/planloom/web/src/features/goal/api/goals.ts:18>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:452>)。

## F-012 · P2 · 响应是合法 JSON 但信封无效时，请求可被当作成功，也可抛出裸 TypeError

范围　Web。原始记录 3 条。

**证据**　普通 JSON 分支将解析结果直接断言为 `Result<T>`。例如 HTTP 200 返回 `null` 时，`request` 正常兑现，而 `useGoalLifecycle.currentDetail` 随后读取 `.data.data` 才抛出 `TypeError`。 问题响应分支将解析结果直接断言为 `Problem`。若正文为 `null`，访问 `problem.code` 会抛出裸 `TypeError`；同一位置遇到语法无效的 JSON 却会抛出 `TransportError`。对于写请求，前者绕过 `isUncertainWrite` 的读回判断。 定位 web/src/lib/http.ts:67、web/src/lib/http.ts:73、docs/adr/0012-result-wrapper-and-api-model-naming.md:6。 交叉核对 客户端对无效公共信封的防御缺口成立。需要区分整个响应体为空值与有效 Result 的 data: null，后者是 ADR 0012 明确允许的 Void 成功响应。是否已发生写入仍应经原路径读回。
`Result<T>` 要求 `code`、`message` 和 `data`。对于 HTTP 200、JSON 正文 `{}` 的响应，`request<T>` 中的类型断言不会触发异常，函数会成功返回 `{ data: {}, status, headers }`。 `useGoalDetail` 随即读取 `response.data.data`，这条路径会得到 `undefined`，错误脱离了最容易识别协议问题的传输边界。 定位 web/src/lib/http.ts:73。 交叉核对 已经归为 HTTP 客户端未检查标准响应信封；本批的空对象例子是同一缺口的另一个输入，并不形成额外根因。
http.ts 的成功分支在 response.json() 后直接断言为 Result<T>。对于 HTTP 200、JSON 正文为 {} 的响应，请求会成功返回，但 useGoalDetail 读取 response.data.data 时得到 undefined，签名承诺的是 GoalDetail。 问题响应分支也直接断言为 Problem。若正文为合法 JSON null，读取 problem.code 会抛出 TypeError，绕过本函数对无法解释的响应使用的 TransportError。 定位 web/src/lib/http.ts:67、web/src/lib/http.ts:73。 交叉核对 成功和 Problem 两个信封没有运行时结构检查，属于 web/4 已有缺口；与 web/18/unchecked_result_envelope 也重复。

**修复建议**　在 HTTP 边界校验 Result 与 Problem 的响应信封，允许合法的 data:null。无效信封须保留已收到响应及写入待核实的语义。

涉及位置　[web/src/lib/http.ts:67](</Users/silas/workspace/planloom/web/src/lib/http.ts:67>) · [web/src/lib/http.ts:73](</Users/silas/workspace/planloom/web/src/lib/http.ts:73>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:185>)。

## F-013 · P2 · 发行清单缺失时，无法检查版本标记也会触发旧版发行包的兼容路径

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**证据**　第 99–104 行的 isFile 对任何 statSync 异常都返回 false。第 514–521 行的 #releaseManifest 在清单不存在时用它检查 integration-release.js，返回 false 就接受无清单布局。 因此，标记路径的符号链接循环等检查错误与标记确实缺失产生同一结果。#skillRelease 随后可以在没有发行清单摘要比对的情况下继续。相邻的 readOptionalFile 已经只对 ENOENT 返回缺失。 定位 local/src/planloom-integrations.ts:99、local/src/planloom-integrations.ts:514、local/src/planloom-integrations.ts:529。 交叉核对 只核实了 guard 把读取/系统错误与真正缺失混同，有可能错入存量兼容分支。作用域是已有本机安装目录的幂等校验。没有已观察到越权、数据损坏或攻击复现。

**修复建议**　在版本标记探测处使用 statSync(path, { throwIfNoEntry: false })?.isFile()，让无法完成检查的错误传播到现有验证失败边界。保留标记确实不存在时的旧版兼容行为。

涉及位置　[local/src/planloom-integrations.ts:99](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:99>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:129>)。

## F-014 · P2 · Skill 链接创建后，回执持久化失败会被报告为无法核对发行包或已安装文件

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**证据**　#installSkills 第 918–938 行将链接操作失败记录为执行失败，但第 940 行创建回执路径并调用 saveRecord 时仍处于外层 try 中。第 948–949 行把这里的权限、磁盘写入及原子替换错误全部映射为 VERIFICATION_FAILED。 回执保存发生在 symlinkSync 之后。调用方可能已看到新链接，却只收到检查发行包的提示，无法判断失败的是安装记录写入。 定位 local/src/planloom-integrations.ts。

**修复建议**　在回执路径创建和 saveRecord 周围单独处理写入错误，返回现有 EXECUTION_FAILED，并注明链接可能已创建、回执未能保存。将 VERIFICATION_FAILED 留给发行包、回执和链接状态的读取核验。

涉及位置　[local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:146>)。

## F-015 · P2 · `#installMcp` 的 `written` 混合表达暂存命令成功和项目写入进度

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**证据**　`#writeClaude` 在 `#callClaude` 返回后立即根据 `result.status === 0` 构造 `outcome.written`。暂存配置缺失或注册校验未通过时，它在 `saveAtomically` 之前返回同一个 `outcome`。 `#installMcp` 将这个值赋给 `written`，与 `#writeCodex` 的返回值共用同一个分支。安装状态读回后，`if (written)` 决定是否报告 `UNCONFIRMED`。 定位 local/src/planloom-integrations.ts:783、local/src/planloom-integrations.ts:788、local/src/planloom-integrations.ts:817、local/src/planloom-integrations.ts:828、docs/adr/0009-skill-and-mcp-distribution.md:28。 交叉核对 Claude CLI 的缓存暂存结果可在真实项目写入之前回传 written=true，可能让执行或生成失败被误分类 UNCONFIRMED。写后以实际项目读回为准的路径应保留。原流程先检查所有权，确认其余字段并原子替换，应保持 ADR 0009 对本机项目级配置的保护；此单独发现并不证明覆盖或数据损坏。

**修复建议**　保留现有读回顺序和公开结果，把两个布尔变量换成一个描述当前判定依据的内部结果，例如 `reported_success`、`timed_out`、`failed`。在各客户端分支直接产生该结果，让 `UNCONFIRMED` 明确对应操作报告成功但读回未确认的情况。

涉及位置　[local/src/planloom-integrations.ts:783](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:783>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:263>)。

## F-016 · P2 · ECJ 异常后可能读取上次 XML 或用文件错误覆盖根因

范围　构建、发行与契约工具。原始记录 2 条。

**影响**　本次编译失败时，开发者可能拿到上次的统计或只看到文件错误。

**证据**　ECJ 写入固定的 before.xml 或 shared.xml。子进程返回后总会解析此路径。启动失败或没有生成新报告时，可能输出旧统计，或抛 FileNotFoundError 丢失编译诊断。

**修复建议**　为每次运行使用独立 XML，确认本次产物存在且可读后统计。失败时保留退出状态与日志位置。

涉及位置　[server/.mvn/ecj-report.py:97](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:97>) · [server/.mvn/ecj-report.py:1](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:1>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:604>)。

## F-017 · P2 · 发行预检和安装器与 manifest 的 Node 最低版本不一致

范围　构建、发行与契约工具。原始记录 3 条。

**影响**　低于 manifest 下限的 Node 可以通过发行或安装预检，失败会推迟到用户环境。

**证据**　根与 local manifest 声明 >=24.22.1 <25，预检及安装器只验证 v24.*。CI 安装使用 --engine-strict；发行、快捷安装入口会让低于最低版本的 Node 继续。

**修复建议**　明确开发、发行和运行的支持范围。需要同一范围时共用版本规则，预检时报告具体门槛。

涉及位置　[package.json:4](</Users/silas/workspace/planloom/package.json:4>) · [scripts/toolchain.sh:1](</Users/silas/workspace/planloom/scripts/toolchain.sh:1>) · [安装 Planloom.command:1](</Users/silas/workspace/planloom/安装 Planloom.command:1>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:574>)。

## F-018 · P2 · 结果查询允许的成功响应联合未反映在 Redocly 规则中

范围　构建、发行与契约工具。原始记录 18 条。

**影响**　9 个结果查询各产生两条诊断，真实契约无法通过 lint。

**证据**　Python 的 success_results 展开 oneOf 检查各分支；redocly-plugin.mjs:45–59 要求顶层单个引用并一律拒绝 oneOf。原扫描在 9 个结果查询重现 18 条错误。

**修复建议**　用有效结果查询与非 Result 反例约束规则，在允许联合的响应位置逐一检查 Result 分支。

涉及位置　[docs/contracts/openapi.yaml](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:448>)。

## F-019 · P2 · 成功响应检查不能可靠识别共享 Response 引用

范围　构建、发行与契约工具。原始记录 1 条。

**影响**　合法共享响应会被标为缺少 Result 引用，契约校验无法作为合并依据。

**证据**　共享定义 openapi.yaml:11261–11266 有 ExecutionWriteResultVOResult 引用；判断 ref 只读取 ctx.rawNode，Python 校验则先解析共享响应。

**修复建议**　解析组件响应再验证其 schema，覆盖内联、共享和缺失 Result 的场景。

涉及位置　[docs/contracts/openapi.yaml:11264](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:11264>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:478>)。

## F-020 · P2 · 还有待续目标时，进度可把已交付目标显示为进行中

范围　辅助脚本与技能。原始记录 1 条。

**影响**　同时存在多个目标时，用户可能看见已交付目标仍在推进。

**证据**　脚本验证 focus 存在以及结束时没有待续目标。实测 A 为 saved、B 为 open、focus=A、current=2，输出 A · x · 进行中，未显示仍应推进的 B。

**修复建议**　根据是否有待续工作和明确暂缓决定校验 focus、处置和阶段状态的组合，并覆盖已交付焦点误留场景。

涉及位置　[skills/goal-planning/scripts/planning-progress.mjs:49](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:49>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:586>)。

## F-021 · P2 · 规划进度可在阶段 01 显示阶段 10 已完成

范围　辅助脚本与技能。原始记录 1 条。

**影响**　交付完成之前，进度摘要能够提前显示后续阶段已完成。

**证据**　脚本只检查当前阶段不属于 completed 或 waived。实测 current=1、status=进行中、completed=[10]，输出同时包含 [需求澄清] 和 ✓ 写入与验证。文档要求有阶段交付证据并按阶段接续。

**修复建议**　明确可回退的场景，约束阶段 10 的显示与前置确认及交付处置一致，并加入矛盾记录的失败快照。

涉及位置　[skills/goal-planning/scripts/planning-progress.mjs:64](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:64>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:580>)。

## F-022 · P2 · 规划进度入口缺少对嵌套输入和 taskOnly 的类型校验

范围　辅助脚本与技能。原始记录 2 条。

**影响**　非布尔 taskOnly 可隐去七个阶段；畸形 goals 或 waived 会产生无法定位字段的底层异常。

**证据**　planning-progress.mjs:33–67 在校验元素形状之前访问 name、map 和 decision。goals=[null] 或 waived=null 会抛 TypeError。字符串 taskOnly="false" 被当作真值，阶段 02–08 被展示为不适用。

**修复建议**　在同一入口校验对象、数组元素及布尔字段，再执行阶段规则；分别快照字段错误和合法的 false。

涉及位置　[skills/goal-planning/scripts/planning-progress.mjs:36](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:36>) · [skills/goal-planning/scripts/planning-progress.mjs:33](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:33>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:592>) · [补充 AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md:145>)。

## F-023 · P2 · 运行时测试的首次清理失败会跳过之后的资源并覆盖原异常

范围　测试与评估。原始记录 1 条。

**影响**　一次清理失败可能遗留本机测试进程或作业，并掩盖原异常。

**证据**　一个子进程 wait(timeout=10) 超时会跳过剩余进程、日志关闭和临时目录清理。一个 launchd 作业 unload 抛错也会跳过其余作业，finally 异常会覆盖原测试错误。

**修复建议**　对所有资源尝试清理，汇总清理错误并保留测试原异常。经过有界等待仍未退出的测试子进程应终止并确认退出。

涉及位置　[server/src/test/runtime/setup_http.py:86](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:86>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:616>)。

## F-102 · P3 · 作息结果读回可在同一渲染周期重复进入

范围　Web。原始记录 1 条。

**影响**　重叠读回时，先返回的请求可使界面提前开放后续操作。

**证据**　连续同步事件发出两次 `/api/schedule/settings/result` 请求。第一个返回且第二个仍挂起时，「读回」消失，取消和「重试作息设置」已启用。原生双击只产生一个请求，服务恢复回调与手动入口的自然竞争未复现。源码确认两次调用均可读到上一次渲染的 `reading=false`，两者的 finally 均清除该状态。

**判定**　确认局部并发保护缺口。F-003 的传输故障分类和 F-006 的工作区准入均不控制该 hook 的单次读回。

**修复建议**　在异步调用前用同步引用占用读回入口，在 finally 释放，保留 state 驱动界面。验证第一次结果返回前只能有一条在途读回。

涉及位置　[web/src/lib/useWriteReadBack.ts:23](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts:23>) · [web/src/features/settings/api/health.ts:34](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts:34>) · [web/src/features/schedule/components/SchedulePreferencesDialog.tsx:204](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx:204>) · [web/src/features/schedule/hooks/useScheduleConnection.ts:33](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleConnection.ts:33>)。

原始明细与复核　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:778>) · [Q-007](pending.md#q-007)。

## F-104 · P3 · 启动方式变更超时丢失命令阶段诊断

范围　后端与数据。原始记录 1 条。

**影响**　启动方式外部步骤超时后，操作者难以定位发生在读回还是变更环节。

**证据**　源码显示超时来自外部进程的 `waitFor` 返回 false，限时 2 秒，随后销毁进程。涉及 `id` 和 `launchctl print-disabled/enable`。抛出的 `TimeoutException` 带可执行文件名，捕获后仅保留 `TIMEOUT`、路径和读回模式，异常信息未传入 cause 或日志。Web 显示超时、路径和读回重试提示。未注入实际 macOS 命令超时。

**判定**　确认本机诊断缺口。现有 HTTP 错误与恢复提示符合约定，无法据此判定具体卡在哪个外部阶段。F-007 处理持锁进程回收，F-037 处理未映射 500，均无法保留此处丢弃的诊断。

**修复建议**　在读、写两条捕获路径记录脱敏的外部命令阶段和限时，保留现有 HTTP 错误语义及读回。

涉及位置　[server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:107](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:107>) · [server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:202](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:202>) · [server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:412](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:412>) · [web/src/features/settings/components/RuntimePanel.tsx:82](</Users/silas/workspace/planloom/web/src/features/settings/components/RuntimePanel.tsx:82>) · [docs/contracts/openapi.yaml:10759](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:10759>)。

原始明细与复核　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:449>) · [Q-002](pending.md#q-002)。

## F-105 · P3 · 安排搬迁时源数据库身份错误缺少稳定说明

范围　后端与数据。原始记录 1 条。

**影响**　用户看到路径时难以判断应检查源库还是修正目标位置。

**证据**　隔离请求返回约定的 `422 PLANNING_SPACE_LOCATION_INVALID`，detail 只有 `<isolated>/app/Planloom/planloom.db`，未写入搬迁安排或创建目标目录。源码显示原生异常消息直接进入 detail，未保留为 cause，业务异常处理也未记录该原因。Web 原样展示该详情，并同时显示用户输入的目标位置。

**判定**　确认可操作诊断缺口，保留既有 422。源位置不可验证与目标路径填写错误需要不同的用户操作。F-037 的通用 500 处理无法补回此处已转换的异常。

**修复建议**　在源身份读取边界返回稳定的源位置诊断和下一步，保留脱敏的本机故障原因。

涉及位置　[server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:221](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:221>) · [server/src/main/java/com/planloom/setup/service/impl/WorkspaceFiles.java:85](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/WorkspaceFiles.java:85>) · [server/src/main/java/com/planloom/common/exception/BusinessException.java:29](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/BusinessException.java:29>) · [server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:64](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:64>) · [web/src/features/settings/components/PlanningSpacePanel.tsx:214](</Users/silas/workspace/planloom/web/src/features/settings/components/PlanningSpacePanel.tsx:214>) · [docs/contracts/openapi.yaml:10867](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:10867>)。

原始明细与复核　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:461>) · [Q-005](pending.md#q-005)。

## F-103 · P3 · JDI 探针的 Python 握手等待缺少截止时间

范围　测试与评估。原始记录 1 条。

**影响**　监听器在握手前静默停滞可使本地测试阻塞至外部中断。

**证据**　正常运行约 7.05 秒，退出 0 并通过 `requestSample` 快照。替身启动后等 12 秒，Python 和监听器仍运行，stdout 和 stderr 均无诊断。向 Python 发 SIGINT 后，堆栈停在等 `ARMED` 的 `readline()`，监听器退出且测试目录清理。源码中的两次 `readline()` 都没有截止时间。Java 的 10 秒 attach 与 30 秒事件等待只覆盖 Java 到达相应语句后的阶段，CI 30 分钟作业上限也不适用于本地入口。第二个握手的静默场景由源码核对。

**判定**　确认本地测试挂起路径。F-079 属于另一脚本的 ps 查询，F-090 属于断点对私有实现的依赖。如果 F-090 先移除本探针，复核并一并结案。

**修复建议**　为 `ARMED` 和 `PAUSED CLOCK` 设有界的阶段等待，基于 Java 端 10 秒和 30 秒限时分别留出启动或日志刷新的余量。超时后先终止并回收监听器，再处理在途请求并报告等待阶段。

涉及位置　[server/src/test/runtime/setup_http.py:169](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:169>) · [server/src/test/runtime/ClockSampleBreakpoint.java:25](</Users/silas/workspace/planloom/server/src/test/runtime/ClockSampleBreakpoint.java:25>) · [scripts/verify.sh:44](</Users/silas/workspace/planloom/scripts/verify.sh:44>) · [.github/workflows/verify.yml:23](</Users/silas/workspace/planloom/.github/workflows/verify.yml:23>)。

原始明细与复核　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:196>) · [Q-014](pending.md#q-014)。

## F-106 · P3 · 打包版安装接口缺少异常回执与重试的快照

范围　测试与评估。原始记录 1 条。

**影响**　安装器协议回执过滤和失败后重试缺少持久回归保障。

**证据**　安装器 stdout 为 `{` 时，GET 返回 200，两个客户端均为 `UNKNOWN / UNPARSEABLE_OUTPUT`，POST 返回 `500 INTEGRATION_INSTALLER_UNAVAILABLE`。在同一服务中立即换成混合回执（合法已请求项、缺少 failure 的 FAILED 项、合法但未请求项）后重试，POST 返回 200，只保留合法已请求项。现有快照覆盖真实安装、缺安装器、并发拒绝和客户端安装失败后的重试，未发现上述安装器回执边界的持久用例。

**判定**　确认测试覆盖缺口。隔离观察显示现行回执过滤和失败后释放标记符合预期。

**修复建议**　在现有打包 JAR 的 HTTP 测试中用一条快照覆盖无法解析回执后立即重试、过滤额外或不一致条目，复用现有夹具。

涉及位置　[server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:142](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:142>) · [web/tests/integrations.spec.ts:114](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:114>) · [web/tests/integrations.spec.ts:457](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:457>) · [web/tests/integrations.spec.ts:613](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:613>)。

原始明细与复核　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:376>) · [Q-001](pending.md#q-001)。

## F-024 · P3 · Java 源文件保留了未使用或冗余的导入

范围　后端与数据。原始记录 124 条。

**影响**　无用导入使 DTO、VO、Mapper 与测试的依赖列表失真，增加阅读和维护成本。

**证据**　按文件与行列交叉核对 PMD 和 Desloppify；两工具在同一行的命中只记为一个实例。受影响位置逐条保存在底账。

**修复建议**　只删除未使用或冗余的导入，保留实际引用、Javadoc 与注解所用类型，再运行编译。

涉及位置　[server/src/main/java/com/planloom/goal/model/dto/CreateGoalTaskDependencyDTO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/model/dto/CreateGoalTaskDependencyDTO.java>) · [server/src/main/java/com/planloom/goal/service/impl/GoalServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalServiceImpl.java>) · [server/src/main/java/com/planloom/task/mapper/TaskGoalLinkMapper.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/mapper/TaskGoalLinkMapper.java>) · [server/src/main/java/com/planloom/task/mapper/TaskGoalPeriodMapper.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/mapper/TaskGoalPeriodMapper.java>) · [server/src/main/java/com/planloom/task/model/dto/CreateIndependentTaskDTO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/dto/CreateIndependentTaskDTO.java>) · [server/src/main/java/com/planloom/task/model/dto/TaskAttributionDTO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/dto/TaskAttributionDTO.java>) · [server/src/main/java/com/planloom/task/model/dto/TaskDependencyDTO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/dto/TaskDependencyDTO.java>) · [server/src/main/java/com/planloom/task/model/entity/TaskDependency.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/entity/TaskDependency.java>) · [server/src/main/java/com/planloom/task/model/vo/TaskBlockedActionVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/vo/TaskBlockedActionVO.java>) · [server/src/main/java/com/planloom/task/model/vo/TaskListAttributionVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/vo/TaskListAttributionVO.java>) · [server/src/main/java/com/planloom/task/model/vo/TaskListVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/vo/TaskListVO.java>) · [server/src/main/java/com/planloom/task/model/vo/TaskVO.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/model/vo/TaskVO.java>) · [server/src/main/java/com/planloom/task/service/impl/TaskCompletionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/service/impl/TaskCompletionServiceImpl.java>) · [server/src/main/java/com/planloom/task/service/impl/TaskQueryServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/service/impl/TaskQueryServiceImpl.java>) · [server/src/test/java/com/planloom/decision/DecisionTransactionTest.java](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/decision/DecisionTransactionTest.java>)。

原始明细　[Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:16343>) · [PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:585>)。

## F-025 · P3 · 目标归属查询把 Mapper 嵌套类型暴露给三个任务侧调用者

范围　后端与数据。原始记录 1 条。

**影响**　Mapper 的三种行类型已经穿过跨域服务边界，在任务查询、写入及纠正执行器成为持久层字段的直接调用方；存储投影改名需一起修改两域。

**证据**　GoalAttributionService 明确用于跨模块批量读取，但 References 的三个 Map 值类型均定义在 GoalAttributionMapper 内。 TaskServiceImpl 第 587–589 行和 TaskQueryServiceImpl 第 734–736 行直接使用三个 Mapper 记录。AttributionCorrectionExecutor 还把 GoalRow 写入方法签名。即使查询返回的业务事实保持一致，重组 Mapper 也会牵动任务包。 定位 server/src/main/java/com/planloom/goal/service/GoalAttributionService.java、server/src/main/java/com/planloom/goal/mapper/GoalAttributionMapper.java、server/src/main/java/com/planloom/task/service/impl/TaskServiceImpl.java、server/src/main/java/com/planloom/task/service/impl/TaskQueryServiceImpl.java、server/src/main/java/com/planloom/task/service/AttributionCorrectionExecutor.java。

**修复建议**　把这三个只读记录移到 GoalAttributionService 的归属查询契约旁，让 Mapper 直接返回同一组记录，并更新任务侧导入。这样可以保留当前批量查询及字段，无需增加转换层。

涉及位置　[server/src/main/java/com/planloom/goal/service/GoalAttributionService.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalAttributionService.java>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:28>)。

## F-026 · P3 · 阶段切换的列表展示与确认执行分别维护同一套阻断规则

范围　后端与数据。原始记录 2 条。

**影响**　同一个目标 ACTIVE 与证据有效性条件目前必须在列表阻断和确认执行分别更新。保留批读及确认事务语义。

**证据**　PendingChangeServiceImpl.views 按 PHASE_SWITCH 筛选记录，将通用预览强制转换为目标模块的 ProposalVO，并读取待完成阶段的证据。phaseSwitchBlock 先判断目标是否 ACTIVE，再判断证据是否有效。 PhaseSwitchExecutor.prepare 独立读取同类证据，并按相同优先级返回 GOAL_NOT_ACTIVE 或 EVIDENCE_MISSING。新增阻断条件时，只改执行器会使列表展示与实际确认结果可能不一致。 定位 server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java、server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java、server/src/main/java/com/planloom/pendingchange/service/PendingChangeExecutor.java。
`PendingChangeServiceImpl.views` 按 `PHASE_SWITCH` 筛选提议，把通用预览强转为 `ProposalVO`，提取待完成阶段并批量读取证据。`phaseSwitchBlock` 再检查目标状态和证据有效性。 `PhaseSwitchExecutor` 第 92–111 行在准备执行时再次检查这些条件，同样按顺序产生 `GOAL_NOT_ACTIVE` 或 `EVIDENCE_MISSING`。变更阻断优先级需要同步修改两处，否则页面可用动作和确认结果可能分歧。 定位 server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java、server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java:92。 交叉核对 同一组待确认列表派送和实际执行器的重叠规则。当前阻断判定与优先级一致，仅保存一项维护风险。

**修复建议**　让 PhaseSwitchExecutor 持有唯一的阻断判定，并通过现有按类型分组的批量预览流程返回每条记录的阻断原因。保留按阶段批量读取证据的行为，让 PendingChangeServiceImpl 只消费结果。

涉及位置　[server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/pendingchange/service/impl/PendingChangeServiceImpl.java>) · [server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java:92](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/PhaseSwitchExecutor.java:92>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:15>)。

## F-027 · P3 · 目标路线删除依赖任务归属表的物理列名

范围　后端与数据。原始记录 1 条。

**影响**　目标服务已经直接枚举任务归属表的物理列，和任务侧服务分别维护归属条件。归属列调整要跨域重复改动。

**证据**　RouteDeletionServiceImpl.tasks 根据删除对象直接选择 phase_id 或 milestone_id，从 TaskGoalLinkMapper 取出任务标识，再通过 TaskMapper 批量读取任务并排序。修改任务归属存储时，需要同时检查目标删除预览的阻断清单。 TaskRouteAttributionService 已经持有这两个 Mapper，并负责里程碑移动时查询和更新同类任务归属。 定位 server/src/main/java/com/planloom/goal/service/impl/RouteDeletionServiceImpl.java、server/src/main/java/com/planloom/task/service/TaskRouteAttributionService.java。

**修复建议**　把按阶段或里程碑查询关联任务引用的逻辑移到现有 TaskRouteAttributionService，保留批量读取和稳定排序。让 RouteDeletionServiceImpl 使用返回的引用计算删除影响。

涉及位置　[server/src/main/java/com/planloom/goal/service/impl/RouteDeletionServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/RouteDeletionServiceImpl.java>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:41>)。

## F-028 · P3 · 相同的目标筛选参数缺失时，两个列表接口返回不同的字段错误信息

范围　后端与数据。原始记录 1 条。

**证据**　DecisionController.java:72 根据缺失的是 targetType 还是 targetId 调用 invalid，后者通过 fieldErrors 标明字段。 PendingChangeController.java:65 把缺少配对参数与 status 无效合并为同一分支，两种情形都只返回“待确认变更筛选条件无效”。即使客户端只漏传 targetId，也无法从该响应读出应修正的字段。 定位 server/src/main/java/com/planloom/decision/controller/DecisionController.java、server/src/main/java/com/planloom/pendingchange/controller/PendingChangeController.java。

**修复建议**　在 listPendingChanges 中分别处理配对参数缺失和状态列表无效，沿用 DecisionController 的 FieldError 结构，保留现有 HTTP 400 与 VALIDATION_FAILED。

涉及位置　[server/src/main/java/com/planloom/decision/controller/DecisionController.java:72](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/decision/controller/DecisionController.java:72>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:444>)。

## F-029 · P3 · 执行域接口说明将计划项处置列为唯一 MCP 写操作，遗漏计划外活动处置

范围　后端与数据。原始记录 1 条。

**证据**　`updatePlanItemDisposition` 的 `@Operation` 使用了 “the only execution-side write MCP may perform”，该方法标注 `@McpTool(value = "update_plan_item_disposition", mcpOnly = true)`。 `updateUnplannedActivityDisposition` 同样标注 `mcpOnly = true`，其说明也明确要求 MCP 渠道。它调用 `execution.updateUnplannedActivityDisposition` 写入关联任务的活动处置意愿。 定位 server/src/main/java/com/planloom/execution/controller/ExecutionController.java:202、server/src/main/java/com/planloom/execution/controller/ExecutionController.java:346、docs/contracts/openapi.yaml:1278、docs/contracts/openapi.yaml:2786、.scratch/planloom-clarify/issues/15-api-draft.md:15。 交叉核对 过时的 only execution-side write 是 Controller 的 @Operation 以及 OpenAPI:1278 的文字错误。已批准 API 草案明确允许处置意愿写入计划项或关联任务的计划外活动；后者在 OpenAPI:2786 也明确登记 MCP-only。因此修复应校正两处说明，保留两个明确授权写接口的运行时权限边界。

**修复建议**　删除 `updatePlanItemDisposition` 说明中的唯一性断言，保留该方法的 MCP 专属限制、计划项适用范围和版本冲突语义。

涉及位置　[server/src/main/java/com/planloom/execution/controller/ExecutionController.java:202](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:202>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:465>)。

## F-030 · P3 · 日计划控制器和服务各自维护同一段 ID 解析与错误映射

范围　后端与数据。原始记录 1 条。

**证据**　两处 id(String raw) 均调用 Long.parseLong(raw)，捕获 NumberFormatException，并返回 HTTP 400、VALIDATION_FAILED 和“ID 超出有效范围”。控制器第 478 行直接构造 BusinessException，服务第 2341 行通过 error 构造同一异常。 定位 server/src/main/java/com/planloom/dayplan/controller/DayPlanController.java、server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java。

**修复建议**　让两组调用点复用一个日计划 ID 解析方法，保留现有校验、状态码、业务码和错误文案，使错误契约只需维护一次。

涉及位置　[server/src/main/java/com/planloom/dayplan/controller/DayPlanController.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/controller/DayPlanController.java>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:507>)。

## F-031 · P3 · 目标与任务列表分别维护相同的 HTTP 查询参数解析规则

范围　后端与数据。原始记录 8 条。

**证据**　从 GoalController 第 155 行及 TaskController 第 516 行开始，两处的 scalar 都拒绝重复或空标量，date 都先检查格式再解析日期，enumList 都拒绝重复值。 两处还分别实现 enumValue、fromEnum 和 invalid，最终都生成相同的 VALIDATION_FAILED 与字段错误。这是一套完整的请求解析约定，修改任意一份都会影响两个列表入口的一致性。 定位 server/src/main/java/com/planloom/goal/controller/GoalController.java:155、server/src/main/java/com/planloom/task/controller/TaskController.java:516。 交叉核对 两列表共享日期及查询参数解析的重复边界有代码证据。不能共享布尔缺失处理而改变 task/schedulable 的三态逻辑，见 server/3/nullable_task_flag_name。收敛等价原语即可。

**修复建议**　将标量、日期和枚举解析及其字段错误构造放到一个共享的查询参数读取类。各控制器继续声明自己接受的字段、默认排序、筛选条件和标识符规则。

涉及位置　[server/src/main/java/com/planloom/goal/controller/GoalController.java:155](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java:155>) · [server/src/main/java/com/planloom/common/exception/FieldValue.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/FieldValue.java>) · [server/src/main/java/com/planloom/audit/service/FieldEdits.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/service/FieldEdits.java>) · [server/src/main/java/com/planloom/goal/controller/GoalController.java:153](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java:153>) · [server/src/main/java/com/planloom/goal/controller/GoalController.java:166](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java:166>) · [server/src/main/java/com/planloom/goal/controller/GoalController.java:187](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java:187>) · [server/src/main/java/com/planloom/goal/controller/GoalController.java:125](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalController.java:125>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:656>) · [Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:10031>)。

## F-032 · P3 · 替换草稿的异常契约遗漏了允许保存的时段冲突

范围　后端与数据。原始记录 1 条。

**证据**　DayPlanService.replaceDraft 的 @throws 将“排程有冲突”列为失败条件。DayPlanServiceImpl.replaceDraft 第 383 至 391 行先检查固定占用，再从冲突列表中排除 SLEEP_OR_FREE_TIME；单独出现该类冲突不会触发这里的拒绝分支。 同一实现的 publish 第 713 至 715 行检查完整冲突列表，非空即抛出 SCHEDULING_CONFLICTS_UNRESOLVED。调用方根据现有接口文档无法预判同一份草稿可以保存、随后却会被拒绝发布。 定位 server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:107、server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:383、server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:713、docs/adr/0016-schedule-base-template.md:12。 交叉核对 replaceDraft 的 Javadoc 没描述允许保存的冲突与发布规则区别。ADR 0016 保留生活时段只提示及未解决冲突不准发布的决策。建议改接口说明，保留现有生活/固定占用/正式发布三类行为。

**修复建议**　修改 replaceDraft 的 @throws，写明仅有 SLEEP_OR_FREE_TIME 时允许保存，并在 publish 的说明中明确该冲突必须在发布前解决。

涉及位置　[server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:107](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:107>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:698>)。

## F-033 · P3 · 日计划结果查询的说明未区分未使用幂等键和指纹错配

范围　后端与数据。原始记录 1 条。

**影响**　幂等结果查询没有准确区分未使用的键、请求不匹配和资源已删除。

**证据**　DayPlanService.readPublishResult 以及三个计划项结果查询都承诺“无匹配记录时为空”。DayPlanServiceImpl 将它们委托给 audit.replay；即使只是更换目标或请求体，只要键已有记录，查询就会抛出 IDEMPOTENCY_KEY_REUSED。 AuditService.replay 的 @throws 写明了渠道或请求不同的情形。AuditServiceImpl 第 90 至 96 行还会检查 GOAL、TASK、PENDING_CHANGE 的删除记录；若资源由另一次操作永久删除，即使请求完全匹配也会抛出 HTTP 410 RESOURCE_DELETED。 定位 server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:163、server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:227、server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:201、server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:690、server/src/main/java/com/planloom/dayplan/service/impl/DayPlanServiceImpl.java:929、server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:50、server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:84。 交叉核对 同一已有键与请求指纹不匹配返回 422；四个 Javadoc 的“无匹配记录时为空”容易误读，真实 null 仅限该键无记录。通用 replay 对 GOAL/TASK/PENDING_CHANGE 的 410 也存在，但此四个日计划入口保存的资源类型是 DAY_PLAN 或 PLAN_ITEM，均不在 audit 的 DELETABLE_REPLAY_RESOURCES。应删去这些入口会因该检查返回 410 的推论，保留全局 replay 的正常 410。

**修复建议**　明确只在幂等键不存在时返回空。使用同一键但指纹不符返回 422。无需为这些日计划资源改动通用 410 行为。

涉及位置　[server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:163](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/dayplan/service/DayPlanService.java:163>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:681>)。

## F-034 · P3 · 同一项任务完成判定在成果证明读写路径使用两种类型

范围　后端与数据。原始记录 1 条。

**证据**　GoalMapper.java:414 将 EvidenceTaskRow.status 声明为 String。OutcomeEvidenceReadService.java:80 用 "COMPLETED".equals(task.status()) 判断证明是否有效，而同一方法对里程碑使用 Milestone.Status.ACHIEVED。 OutcomeEvidenceServiceImpl.java:185 对任务使用 TaskStatus.COMPLETED。重命名枚举常量时，编译器能定位这个调用点，却会漏掉决定读取结果的字符串比较。 定位 server/src/main/java/com/planloom/goal/mapper/GoalMapper.java、server/src/main/java/com/planloom/goal/service/OutcomeEvidenceReadService.java、server/src/main/java/com/planloom/goal/service/impl/OutcomeEvidenceServiceImpl.java、server/src/main/java/com/planloom/task/model/enums/TaskStatus.java。

**修复建议**　将 EvidenceTaskRow.status 映射为 TaskStatus，并在 check 中使用 task.status() == TaskStatus.COMPLETED。通过现有 evidenceTasks 查询验证枚举映射。

涉及位置　[server/src/main/java/com/planloom/goal/mapper/GoalMapper.java:414](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/mapper/GoalMapper.java:414>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:761>)。

## F-035 · P3 · 执行冲突响应复制两套领域枚举，并依赖枚举同名转换

范围　后端与数据。原始记录 1 条。

**影响**　两组实际存在的同名领域值在响应枚举和领域枚举各维护一份，valueOf 映射不会在缺少对应值时编译失败，而会在业务冲突响应生成时失败。

**证据**　SegmentConflict.StateEnum 与 SegmentState 都定义 RUNNING、ENDED。OwnerTypeEnum 与 SegmentOwnerType 都定义 PLAN_ITEM、UNPLANNED_ACTIVITY。 ExecutionServiceImpl.java:1579–1580 对两个字段分别调用 valueOf(view.…().name())。领域枚举新增成员后，这段代码仍可编译，却可能在构造冲突响应时抛出 IllegalArgumentException。 定位 server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:1579、docs/adr/0012-result-wrapper-and-api-model-naming.md:3。 交叉核对 valueOf 基于同名约定，新增 Java 枚举时可能失配。已批准 API 使用类型化 Problem；建议使用可穷举显式映射或核对语义后共享领域枚举，保留状态和来源的线上 JSON 字符串形状。

**修复建议**　让冲突响应和时段视图共享状态及归属类型，直接传递枚举值并保留现有 JSON 拼写。如果公共错误模型必须保持独立，则在转换处采用无 default 的穷尽 switch。

涉及位置　[server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:1579](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:1579>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:791>)。

## F-036 · P3 · 同一查询参数的格式错误能定位字段，范围错误却只标记为 `request`

范围　后端与数据。原始记录 1 条。

**证据**　`EntityHistoryController` 的 `limit` 是带 `@Min(1)`、`@Max(200)` 的整数。`invalidRequest` 从 `MethodArgumentTypeMismatchException` 提取参数名，却将 `HandlerMethodValidationException` 和 `ConstraintViolationException` 一律映射为单个 `FieldError("request", ...)`。因此无法解析的 `limit` 能标出字段，解析成功但越界的值则丢失字段位置。 定位 server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java、server/src/main/java/com/planloom/audit/controller/EntityHistoryController.java。

**修复建议**　从方法校验结果或 constraint violation 的属性路径提取参数名，为每个失败参数生成现有的 `FieldError`。用同一 `limit` 的非整数和越界值验证两次响应都指向 `limit`。

涉及位置　[server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:157>)。

## F-037 · P3 · 未知故障返回 500 时，服务端日志只留下最外层异常类名

范围　后端与数据。原始记录 1 条。

**证据**　`unexpected` 遍历原因链后，以 `e.getClass().getSimpleName()` 作为唯一日志参数。两个来自不同调用点、具有不同底层原因的同类包装异常会留下相同记录，而客户端收到的也都是通用错误。 定位 server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:146、docs/engineering/code-structure.md:95。 交叉核对 服务端记录最外层异常简单类名的证据准确，客户端返回通用安全详情是既有设计。建议用可关联事件 ID、业务操作和允许公开的根异常类等结构化字段补足本机排障，并始终避免输出 SQL 参数、令牌和数据库路径。避免把通用 JSON 错误详情本身列为缺陷。

**修复建议**　在服务端增加可关联的事件、业务操作和脱敏原因类型，继续用通用 Problem 对客户端隐藏敏感信息。

涉及位置　[server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:146](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:146>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:141>)。

## F-038 · P3 · 执行结果查询让控制器自行配对操作名、作用域和请求类型

范围　后端与数据。原始记录 3 条。

**证据**　ExecutionService.java:48 声明 readWriteResult(String operationId, Object scope, String key, Object request)。ExecutionServiceImpl.java:219 直接将这些值交给 audit.replay，再把是否命中转换成 committed。 ExecutionController.java:143 为 createUnplannedActivity 传入 target，第 187 行为 updateUnplannedActivity 传入 id(target)。包括执行片段和快速反馈在内的 11 处调用都在控制器中选择操作字符串。配错名称或作用域仍可编译，并可能把已提交操作显示为未提交。 定位 server/src/main/java/com/planloom/execution/controller/ExecutionController.java:143、server/src/main/java/com/planloom/execution/controller/ExecutionController.java:887、server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:218、server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:78。 交叉核对 11 处控制器的操作字符串与当前写入实现一致。新增或修改时存在对错 scope 或操作名的维护风险，但对于原幂等键已存在的操作，AuditServiceImpl 先按该键查记录，指纹不匹配会抛 422 IDEMPOTENCY_KEY_REUSED，并不会回复 committed=false。false 对应按键未命中。保留架构问题，修正错误结果描述。
`readCreateUnplannedActivityResult` 传入 `"createUnplannedActivity"` 和 `LocalDate`，`readCreatePlanItemExecutionSegmentResult` 传入 `"createPlanItemExecutionSegment"` 和解析后的数字 ID。对应写入分别在 `ExecutionServiceImpl` 第 432、1128 行独立指定相同的操作名和作用域。 `readWriteResult(String operationId, Object scope, String key, Object request)` 把这些参数直接传给 `audit.replay`。当前样例配对一致，但修改任一端时，编译器无法发现操作名或作用域配对错误。 定位 server/src/main/java/com/planloom/execution/controller/ExecutionController.java:143、server/src/main/java/com/planloom/audit/service/impl/AuditServiceImpl.java:84。 交叉核对 两条共用 readWriteResult 协议，本批明确记录正确现状。保留此更谨慎的佐证与上一批的修正，已有幂等键指纹错误实际是 422。
第 770 行和第 805 行的 Javadoc 都写着“@param target 原请求的路径参数”。readCreateQuickFeedbackResult 接收 planItemId，readUpdateQuickFeedbackResult 接收 quickFeedbackId，两个方法体都只显示 id(target)。 同一句 @param target 在该文件共出现 11 次。共用的 RESULT_DESCRIPTION 已经解释客户端须提交原始目标、幂等键和请求体。 定位 server/src/main/java/com/planloom/execution/controller/ExecutionController.java:770、server/src/main/java/com/planloom/execution/controller/ExecutionController.java:805。 交叉核对 该发现针对说明未明确区分 11 个回执目标，和 server/6/execution_replay_identity_leaks 共享入口但关注 Javadoc 而非类型耦合。主报告可作为同一执行回执主题的注释证据，保留独立原始 ID。

**修复建议**　共享并类型化操作、作用域和写入请求的标识，保持现有 422 指纹错配语义，同时补写各接口实际核实对象。

涉及位置　[server/src/main/java/com/planloom/execution/controller/ExecutionController.java:143](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:143>) · [server/src/main/java/com/planloom/execution/controller/ExecutionController.java:770](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:770>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:221>)。

## F-039 · P3 · 目标与任务删除确认分别维护相同的过期预览校验

范围　后端与数据。原始记录 2 条。

**影响**　目标和任务分别实现同一删除确认规则，变更过期预览的判定或错误返回时需要同时维护两条路径。

**证据**　GoalDeletionServiceImpl.java:102-120、TaskDeletionServiceImpl.java:76-93 接受同一个 PreviewedActionDTO，使用相同顺序重放幂等、校验 baseVersion、重新计算并核对 previewBasis，再强制检查 deletable。两处 stale preview 的状态、码和文案完全相同。删除目标的共享任务重归属及规则退链始于 GoalDeletionServiceImpl.java:123-125，任务删除的资源动作则从 TaskDeletionServiceImpl.java:96 开始。

**修复建议**　抽出两处已经共享的预览依据核对，先保持事务和执行次序，资源专有阻塞详情和删除动作留在各自服务。优先以现有删除并发、幂等与过期预览快照验证相同护栏，改动过期确认行为时目前需要同步两条写路径。

涉及位置　[server/src/main/java/com/planloom/goal/service/impl/GoalDeletionServiceImpl.java:114](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalDeletionServiceImpl.java:114>) · [server/src/main/java/com/planloom/goal/service/impl/GoalDeletionServiceImpl.java:97](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalDeletionServiceImpl.java:97>)。

原始明细　[Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:2659>)。

## F-040 · P3 · 生命周期与成果证明服务重复查询同一里程碑视图

范围　后端与数据。原始记录 2 条。

**影响**　里程碑视图的查询和失败行为在兄弟服务分别维护。

**证据**　GoalLifecycleServiceImpl.java:222 和 OutcomeEvidenceServiceImpl.java:150 均读取完整目标详情，再按一致的 ID 比较寻找里程碑，查无结果时都调用 orElseThrow。

**修复建议**　将这一读取协议集中在已有目标读取边界。核对第三个支持请求渠道参数的调用后复用适当的变体。

涉及位置　[server/src/main/java/com/planloom/goal/service/impl/GoalEditServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalEditServiceImpl.java>) · [server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:219](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:219>)。

原始明细　[Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:10571>)。

## F-041 · P3 · 目标创建和编辑分别维护相同的初始审计字段写入

范围　后端与数据。原始记录 2 条。

**影响**　新增初始审计约束时可能只更新一个入口。

**证据**　GoalEditServiceImpl.java:428 与 GoalServiceImpl.java:327 执行同一规则，非 null 字段调用 audit.revision，版本为 0，原值为 null。

**修复建议**　将非空初始字段的审计写入归入已有审计或目标写入协调边界，保留版本和空值行为。

涉及位置　[server/src/main/java/com/planloom/goal/service/impl/GoalEditServiceImpl.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalEditServiceImpl.java>) · [server/src/main/java/com/planloom/goal/service/impl/GoalEditServiceImpl.java:426](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalEditServiceImpl.java:426>)。

原始明细　[Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:10551>)。

## F-042 · P3 · 目标生命周期与任务归属更正重复渠道字段约束

范围　后端与数据。原始记录 1 条。

**影响**　渠道字段约定发生变化时，两个入口可能出现不同失败行为。

**证据**　GoalLifecycleServiceImpl.java:240 与 TaskAttributionCorrectionServiceImpl.java:132 对 previewBasis、aiNote 和 supersedesPendingChangeId 使用完全相同的 Web/MCP 输入校验和字段错误协议。

**修复建议**　在待确认重大操作的所属边界共用校验规则，按各自 DTO 显式传入数据，保留授权路径和现有错误输出。

涉及位置　[server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:240](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/impl/GoalLifecycleServiceImpl.java:240>)。

原始明细　[Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:2803>)。

## F-043 · P3 · 阶段增量与整图校验复制相同成环错误组装

范围　后端与数据。原始记录 1 条。

**影响**　未来更改阶段环的回路信息或错误码可能只更新一处。

**证据**　GoalRouteExecutor.java:354 和 PhaseGraphService.java:38 使用不同 Mapper 查询阶段成环，返回非空环时构造完全相同的 GraphViolation 与 GRAPH_INVALID 响应。

**修复建议**　在阶段图归属模块共用成环错误构造，保留整图与增量的查询方式、事务顺序。

涉及位置　[server/src/main/java/com/planloom/goal/service/GoalRouteExecutor.java:354](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/GoalRouteExecutor.java:354>)。

原始明细　[Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:2571>)。

## F-044 · P3 · 两条读路径分别把同一有效反馈记录映射为 QuickFeedbackVO

范围　后端与数据。原始记录 1 条。

**影响**　反馈视图字段和缺省值在两条读取路径分别映射，调整同一响应字段时需要同步修改。

**证据**　TaskQueryServiceImpl.java:247-249 调用 TaskMapper.xml:195-197 的 recentQuickFeedback，该 SQL 已过滤 voided_at IS NULL，因此 :290-293 固定 voided=false 与 ExecutionServiceImpl.java:998-1002 的按 voidedAt 映射在该输入上等价。仓库只有这两处直接构造 QuickFeedbackVO。

**修复建议**　在 execution 模块的转换边界复用 QuickFeedback 到 QuickFeedbackVO 的类型化转换，保留任务历史 SQL 对已作废行的过滤。否则调整 ID、复议日期或 voided 输出时，任务历史和执行视图可能产生不同投影。

涉及位置　[server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:998](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/service/impl/ExecutionServiceImpl.java:998>)。

原始明细　[Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:1508>)。

## F-045 · P3 · 执行及删除控制器复制相同的记录标识错误转换

范围　后端与数据。原始记录 4 条。

**影响**　调整 ID 范围与错误行为时需要同步多个入口。

**证据**　ExecutionController.java:1017、GoalDeletionController.java:79、TaskDeletionController.java:72 均对 Long.parseLong 的失败返回 BAD_REQUEST、VALIDATION_FAILED 和同名 id 字段错误。

**修复建议**　复用 HTTP 层的具名记录 ID 解析边界，保护其他资源字段使用的专有错误信息。

涉及位置　[server/src/main/java/com/planloom/execution/controller/ExecutionController.java:1017](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:1017>) · [server/src/main/java/com/planloom/execution/controller/ExecutionController.java:1020](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/execution/controller/ExecutionController.java:1020>) · [server/src/main/java/com/planloom/goal/controller/GoalDeletionController.java:82](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/controller/GoalDeletionController.java:82>) · [server/src/main/java/com/planloom/task/controller/TaskDeletionController.java:75](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskDeletionController.java:75>)。

原始明细　[Server 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-mechanical.md:1218>) · [PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:395>)。

## F-046 · P3 · 决策加载骨架没有可见背景

范围　Web。原始记录 1 条。

**证据**　`.decision-loading span` 使用无定义的 `--muted` 且无回退值。CSS 计算后的背景是 `rgba(0, 0, 0, 0)`。组件的待加载视图只含三个空 `span`，视觉上留下空白。主题提供 `--color-muted`。 定位 web/src/features/decision/components/decisions.css:13、web/src/features/decision/components/DecisionSection.tsx:93、docs/design/frontend/tokens/theme.css:8。

**修复建议**　改用已有 --color-muted 主题令牌或复用通用骨架，以可见加载状态验证。

涉及位置　[web/src/features/decision/components/decisions.css:13](</Users/silas/workspace/planloom/web/src/features/decision/components/decisions.css:13>)。

原始明细　[CSS、SQL、Mapper 与 CI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md:16>)。

## F-047 · P3 · 草稿的到期复习说明未应用次要文字色

范围　Web。原始记录 1 条。

**证据**　`.draft-due-rounds small` 引用无定义的 `--muted-foreground` 且无回退值。隔离夹具中 `small` 的计算颜色为父级的 `rgb(50, 53, 57)`，次要文字层级因此丢失。 定位 web/src/features/dayplan/pages/day-draft.css:168、web/src/features/dayplan/pages/DayDraftPage.tsx:324、docs/design/frontend/tokens/theme.css:6。

**修复建议**　改用 --color-muted-foreground，并检查到期日期和不可排程说明计算样式。

涉及位置　[web/src/features/dayplan/pages/day-draft.css:168](</Users/silas/workspace/planloom/web/src/features/dayplan/pages/day-draft.css:168>)。

原始明细　[CSS、SQL、Mapper 与 CI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md:20>)。

## F-048 · P3 · 同一上下文重复声明选择器，部分属性只剩后置规则生效

范围　Web。原始记录 1 条。

**影响**　同上下文 15 处重复选择器中包含无效的层叠声明。调整早期规则易无效果，样式来源需跨段定位。

**证据**　15 处同上下文重复已留在专项原始记录。具体无效声明包括 web/src/features/goal/components/goal-list-controls.css:149 的 space-between 被 :231 的 flex-end 覆盖，web/src/features/goal/pages/goal.css:55 的内边距及 gap 被 :170 改写，web/src/features/stats/pages/stats.css:3 的 padding-block:0 被 :106 的 8px 覆盖，:6 的激活背景、颜色和阴影被 :107 覆盖。另见 web/src/features/rule/pages/rules.css:29 与 :44 的文字颜色，以及 web/src/features/task/pages/detail-layout.css:101 与 :105 的焦点边宽及偏移。仅分块且无属性覆盖者留作原始清单，可按可读性判断是否合并。

**修复建议**　先清除确实被同优先级后置规则覆盖的属性，并保留原层叠。按视觉快照和键盘状态核对。

涉及位置　[web/src/features/dayplan/components/day.css:24](</Users/silas/workspace/planloom/web/src/features/dayplan/components/day.css:24>)。

原始明细　[CSS、SQL、Mapper 与 CI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md:28>)。

## F-049 · P3 · 组件 DetailList 已无可达使用者

范围　Web。原始记录 2 条。

**影响**　独立代码及样式脱离项目入口，继续扩大公共组件和维护范围。

**证据**　TypeScript 导入图和源文件文本均未发现 DetailList 的消费者。

**修复建议**　删除遗留组件与其独占样式或仅供其使用的依赖，再运行类型检查。

涉及位置　[web/src/components/common/DetailList.tsx](</Users/silas/workspace/planloom/web/src/components/common/DetailList.tsx>)。

原始明细　[Web 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-mechanical.md:117>)。

## F-050 · P3 · 组件 Segmented 已无可达使用者

范围　Web。原始记录 2 条。

**影响**　独立代码及样式脱离项目入口，继续扩大公共组件和维护范围。

**证据**　TypeScript 导入图和源文件文本均未发现 Segmented 的消费者。

**修复建议**　删除遗留组件与其独占样式或仅供其使用的依赖，再运行类型检查。

涉及位置　[web/src/components/common/Segmented.tsx](</Users/silas/workspace/planloom/web/src/components/common/Segmented.tsx>)。

原始明细　[Web 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-mechanical.md:126>)。

## F-051 · P3 · 设置路由加载页面，页面又导入同一个路由实例读取和修改分类

范围　Web。原始记录 3 条。

**证据**　`routes/settings.tsx` 导入并渲染 `SettingsPage`。`SettingsPage.tsx:12` 反向导入 `Route`，在第 34–35 行调用 `Route.useSearch()` 和 `Route.useNavigate()`。两边都在运行时使用对方的导出。 路由已经负责校验 `category` 并兼容旧值 `data-snapshot`，但要追踪一次分类切换，还需进入页面查看它如何操作该路由实例。 定位 web/src/routes/settings.tsx、web/src/features/settings/pages/SettingsPage.tsx。
`settings.tsx` 导入 `SettingsPage` 并将它用于 `createFileRoute('/settings')` 的组件。 `SettingsPage.tsx` 从同一文件导入 `Route`，在第 34–35 行调用 `Route.useSearch()` 和 `Route.useNavigate()`。单独加载页面也会求值路由注册模块。 定位 web/src/features/settings/pages/SettingsPage.tsx:12、web/src/routes/settings.tsx:2。 交叉核对 同一 SettingsPage 与 settings 源文件的双向值导入，也是机械扫描的设置路由循环项。公开 API 兼容约束是保留路由分类和 URL 查询行为；当前集成测试通过，代码层重构意见不意味着运行时错误已发生。

**修复建议**　在路由组件中读取分类并创建切换回调，将 `category` 和 `onCategoryChange` 传给 `SettingsPage`。让路由继续负责查询参数校验和旧值兼容，页面即可独立渲染。

涉及位置　[web/src/routes/settings.tsx](</Users/silas/workspace/planloom/web/src/routes/settings.tsx>) · [web/src/features/settings/pages/SettingsPage.tsx:12](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx:12>) · [web/src/features/settings/pages/SettingsPage.tsx](</Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.tsx>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:62>) · [Web 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-mechanical.md:76>)。

## F-052 · P3 · 任务关系页已停止使用 StatusBadge，共享组件和消费端样式仍然保留

范围　Web。原始记录 3 条。

**证据**　`StatusBadge.tsx:20` 导出组件，也是 `status-badge.css` 的唯一导入方。生产源码中没有组件调用方。 `TaskDetailPage.tsx:460` 和 `:500` 渲染任务关系分组，均未生成 `.status-badge`。`task-detail.css:51` 却仍针对链接内的 `.status-badge` 设置对齐，容易让维护者误判旧组件仍在使用。 定位 web/src/components/common/StatusBadge.tsx:20、web/src/components/common/status-badge.css:1、web/src/features/task/pages/task-detail.css:51。 交叉核对 同一根因对应机械 orphaned::src/components/common/StatusBadge.tsx，范围包括组件自己导入的 status-badge.css 与 task-detail.css 的最后一处无使用选择器。rg 覆盖当前 Web 源和测试没有第三个调用端。针对这一无用组件另加测试不解决问题。

**修复建议**　删除 `StatusBadge.tsx`、其专属 `status-badge.css` 和 `task-detail.css:51` 的失效选择器。保留任务关系页实际使用的布局规则。

涉及位置　[web/src/components/common/StatusBadge.tsx:20](</Users/silas/workspace/planloom/web/src/components/common/StatusBadge.tsx:20>) · [web/src/components/common/StatusBadge.tsx](</Users/silas/workspace/planloom/web/src/components/common/StatusBadge.tsx>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:522>) · [Web 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-mechanical.md:135>)。

## F-053 · P3 · 任务执行历史的返回位置可以被另一个工作区消费

范围　Web。原始记录 1 条。

**影响**　任务执行历史 Map 的 key 不含任何工作区标识，现有切换规划空间与浏览器返回可共用同一个旧页条目。影响界面状态与焦点。

**证据**　`TaskExecutionHistory` 以 `location.state.__TSR_key ?? location.href` 为键写入和读取模块级 `executionHistoryViews`。读取到记录时会展开历史面板；日期也匹配时，还会恢复滚动和焦点。 离开任务页、切换规划空间后，再返回原历史条目，如果新工作区也能打开该任务 ID，条目标识仍可匹配旧记录。`MainLayout` 的工作区切换清理只处理查询缓存。 定位 web/src/features/task/pages/TaskDetailPage.tsx:35、web/src/features/task/pages/TaskDetailPage.tsx:345、web/src/features/task/pages/TaskDetailPage.tsx:355、web/src/features/task/pages/TaskDetailPage.tsx:394。 交叉核对 浏览器条目键的 Map 保存 date 和 scroll 两项，进一步应用是展开、焦点与滚动。列表实际内容来自新任务查询，不会从旧工作区恢复执行记录。建议用工作区标识限定浏览器返回状态并保留同工作区的返回语义。

**修复建议**　在 `TaskExecutionHistory` 中使用已核实的工作区标识和历史条目标识组合作为读写键。验证同一工作区返回时仍能恢复位置，以及切换到具有相同任务 ID 的工作区后返回时不会展开旧记录。

涉及位置　[web/src/features/task/pages/TaskDetailPage.tsx:35](</Users/silas/workspace/planloom/web/src/features/task/pages/TaskDetailPage.tsx:35>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:602>)。

## F-054 · P3 · 任务和目标列表各自维护同一套列表元素失焦与移除检测

范围　Web。原始记录 1 条。

**证据**　两页第 99 行的 `releaseCard` 和 `releaseRow` 都监听文档的 `focusin` 与 `pointerdown`，在目标离开原元素时清除引用，并逐项注销相同的监听器。 两处紧邻的 `useLayoutEffect` 又都检查元素是否已脱离 DOM，仅当焦点落到 `document.body` 时恢复。目标页选择卡片，任务页选择相邻行，这部分才是页面特有的行为。 定位 web/src/features/goal/pages/GoalListPage.tsx、web/src/features/task/pages/TaskListPage.tsx。

**修复建议**　提取只负责跟踪列表项和判定何时需要恢复焦点的小型 hook。两页分别保留自己的回退目标、滚动位置和加载就绪条件。

涉及位置　[web/src/features/goal/pages/GoalListPage.tsx](</Users/silas/workspace/planloom/web/src/features/goal/pages/GoalListPage.tsx>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:681>)。

## F-055 · P3 · 统计筛选值在公开类型和路由校验器中各定义了一次

范围　Web。原始记录 1 条。

**证据**　StatsPeriod 和 periodSchema 分别列出 DAY、WEEK、MONTH。StatsDimension 和 dimensionSchema 也分别列出 GOAL、ACTIVITY_TAG。只扩展联合类型时，调用方可以传入新值，但 statsSearch 会将它解析为 undefined，编译器不会指出遗漏。 定位 web/src/features/stats/types/stats.ts、web/src/features/stats/api/stats.ts。

**修复建议**　在统计类型模块为周期和维度各定义一个 as const 值列表，通过索引访问推导联合类型，并将同一列表传给 z.enum。

涉及位置　[web/src/features/stats/types/stats.ts](</Users/silas/workspace/planloom/web/src/features/stats/types/stats.ts>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:860>)。

## F-056 · P3 · 取消请求时，调用方收到的错误取决于响应头是否已经到达

范围　Web。原始记录 1 条。

**证据**　`request` 第一次捕获 `fetch` 异常时检查 `init.signal?.aborted` 并原样抛出。之后读取问题响应与成功响应的两处 `response.json()` 均把所有拒绝包装为 `TransportError`。 `getHealth(signal)` 将取消信号传入同一个入口。响应头到达后取消，读取响应体的异常就会变成带有“无法连接 Planloom 服务”消息的错误。 定位 web/src/lib/http.ts:60、web/src/lib/http.ts:66、web/src/lib/http.ts:72。 交叉核对 请求头前后的异常分类差异由 http.ts 直接证实。建议仅在只读或能够确认无写入的上下文保留取消原因，已经发出的写操作若被中止，服务端仍有可能提交，结果待核实机制需保留。

**修复建议**　在两处响应体读取失败分支应用与 `fetch` 相同的取消检查。用可延迟结束的响应体分别验证响应头到达前后取消时都保留原始取消原因。

涉及位置　[web/src/lib/http.ts:60](</Users/silas/workspace/planloom/web/src/lib/http.ts:60>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:151>)。

## F-057 · P3 · 已收到的非问题格式 HTTP 错误会丢失状态码，并在读取请求中显示连接失败

范围　Web。原始记录 1 条。

**证据**　`request` 收到非 `application/problem+json` 的失败响应时执行 `new TransportError(writes, undefined, true)`。例如 GET 返回 HTML 503 时，错误没有状态码，消息与 `fetch` 因断网而拒绝时相同。 `serviceUnavailable` 又根据 `responseReceived` 将两者区分开来，因此错误对象的分类与面向用户的消息表达了不同含义。 定位 web/src/lib/http.ts:29、web/src/lib/http.ts:65、docs/adr/0012-result-wrapper-and-api-model-naming.md:3。 交叉核对 收到非 Problem 格式错误时没有保留 HTTP status，且错误消息与连接失败相同。原生 API 契约要求标准 Problem，故障证据适用于非标准异常响应和服务环境，避免宣称所有 4xx/5xx 都丢失状态。

**修复建议**　把实际 `response.status` 带入已有的响应失败分支，为已收到响应的读取失败生成对应消息，同时保留写操作的 `uncertain` 标记。

涉及位置　[web/src/lib/http.ts:29](</Users/silas/workspace/planloom/web/src/lib/http.ts:29>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:168>)。

## F-058 · P3 · 多个功能必须导入日计划页面模块才能格式化时间

范围　Web。原始记录 1 条。

**证据**　`StatsMainChart` 导入 `displayTime`，`StatsPage` 导入 `displayBusinessTime`，`GoalDeletionDialog` 导入 `displayDuration`。这些函数只需要时间、时区或时长。 定义它们的 `DayFrame.tsx` 同时静态导入日历、路由控件、业务日期查询和页面 CSS。调用者在源码依赖图上因此连接到了整套日计划界面。 定位 web/src/features/dayplan/components/DayFrame.tsx、web/src/features/stats/components/StatsMainChart.tsx、web/src/features/stats/pages/StatsPage.tsx、web/src/features/goal/components/GoalDeletionDialog.tsx、web/src/features/execution/components/ExecutionDetails.tsx。

**修复建议**　将跨功能使用的时间展示函数及其私有格式器缓存移至无 React 和 CSS 依赖的共享模块，让 `DayFrame` 与其他调用者直接从该模块导入。保留现有时区、跨日标签和空时长处理。

涉及位置　[web/src/features/dayplan/components/DayFrame.tsx](</Users/silas/workspace/planloom/web/src/features/dayplan/components/DayFrame.tsx>)。

原始明细　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:248>)。

## F-059 · P3 · 安装器和服务 CLI 各自实现了同一个 launchd 作业识别协议

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**影响**　已经有两个独立代码路径解释同一个 launchctl 输出和 PID／状态／配置路径，输出或格式修改需要同步更新。

**证据**　`install-planloom.ts` 的 `checkStopped` 执行 `launchctl print`，识别 `Could not find service`，用正则读取 `state`、`pid`、`path`，再与手动和自动启动的 plist 路径比对。 `planloom.ts` 的 `job()` 对同一命令和错误文本做判断，使用另一套字段解析函数读取相同字段，再比对两个 plist 路径。调整 launchd 输出兼容性或作业归属判断时，需要分别修改安装和日常启停入口。 定位 local/src/install-planloom.ts、local/src/planloom.ts。

**修复建议**　提取一个小型 launchd 作业检查函数，接收目标名称、允许的 plist 路径和超时，统一返回作业字段、作业缺失或状态未知。安装器继续负责端口检查和安装放行条件，服务 CLI 继续负责启停决策。

涉及位置　[local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:28>)。

## F-060 · P3 · 通用待确认与目标状态模式由规则创建模块持有

范围　本地 CLI、MCP 与安装。原始记录 4 条。

**影响**　多个业务域依赖 `rule-create.ts` 才能读取通用的待审变更契约。

**证据**　`rule-create.ts:42` 起定义的状态、目标类型和响应结构包含 `GOAL`、`MILESTONE`、`TASK`、`RULE`。同一模块还导入 `registerWriteTool` 并注册 `create_rule`。 `pending-change.ts` 的两个只读工具，以及 `goal-responses.ts`、`task.ts`，均从 `rule-create.ts` 取得响应结构。`read-context.ts:173` 则为历史响应重新枚举全部五种状态。新增状态需要同时找到这两处定义，否则同一状态可能在两个读取入口得到不同的校验结果。 定位 local/src/mcp/rule-create.ts、local/src/mcp/pending-change.ts、local/src/mcp/goal-responses.ts、local/src/mcp/task.ts、local/src/mcp/read-context.ts。
`rule-create.ts:42` 起定义状态、目标类型和响应结构，`changeType` 同时包含 `MILESTONE_POSTPONE`、`TASK_ATTRIBUTION_CORRECTION` 和 `RULE_CREATE`。 `pending-change.ts` 的列表和详情工具都使用这份契约，`goal-responses.ts` 还用它派生目标、里程碑和路线变更响应。 定位 local/src/mcp/rule-create.ts:42、local/src/mcp/read-context.ts:173。 交叉核对 两条都指出通用 Pending Change 工具输出契约位于 rule-create.ts，导致 goal、task 和专用的只读查询反向引用规则创建模块。同一根因只计一项。
src/mcp/rule-create.ts:42 起定义 pendingChangeStatus、pendingChangeTargetType 和 pendingChangeResponse。目标类型同时覆盖 GOAL、MILESTONE、TASK 和 RULE。 src/mcp/pending-change.ts:3 从规则创建模块导入这三项定义。src/mcp/goal-responses.ts:179 起还以同一响应模式派生目标暂停、恢复和取消等契约。 定位 local/src/mcp/rule-create.ts:42、local/src/mcp/pending-change.ts:3、local/src/mcp/goal-responses.ts:179。 交叉核对 同一个状态集合、目标类型和输出模式被归属到规则创建模块，读查询和目标动作被迫跨模块依赖，没有新增独立缺陷。
goal-responses.ts 导出 goalStatus，rule-create.ts 在 scope.goals[].status 内重新列出相同的 ACTIVE、PAUSED、COMPLETED 和 CANCELLED。两处描述的是同一目标的状态。 goal-responses.ts 已从 rule-create.ts 导入 pendingChangeResponse，反向导入 goalStatus 会引入循环依赖。 定位 local/src/mcp/goal-responses.ts、local/src/mcp/rule-create.ts。 交叉核对 公共状态枚举重复与 local/1/pending_change_contract_owned_by_rule_creation 有相同依赖方向限制。可合并建议到共享契约模块，同时保留目标状态这一独立重复的证据。当前枚举值一致。

**修复建议**　将状态、目标类型、响应形状移到按所有权拆分的叶子契约，各读取与写入工具复用同一模式。

涉及位置　[local/src/mcp/rule-create.ts:42](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts:42>) · [local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:15>)。

## F-061 · P3 · `list_rules` 接受其工具说明声明无效的过滤条件组合

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**影响**　当前 tool inputSchema 宣称独立可选并接受后端显式判 400 的不合法组合。失败率可由本地校验减少，无服务端权限影响。

**证据**　`list_rules` 声明 `includeDisabled` 只能在未提供 `date` 时使用，`goalIds` 只能在提供 `date` 时使用。三个字段却都独立可选，`request` 直接把通过校验的参数传给 `queryPath`。 调用方只传 `goalIds` 即可通过工具层校验。带 `date` 的调用显式传入文档默认值 `includeDisabled: false` 也能通过，尽管该字段在此模式下被声明为不可用。 定位 local/src/mcp/rule.ts:40、server/src/main/java/com/planloom/rule/controller/RuleController.java:69、docs/contracts/openapi.yaml:9326。 交叉核对 无效组合通过 MCP 输入模式，随后由 RuleController 按已批准的 400 规则拒绝。工具层早校验可减少一次请求和改善错误说明；后端现有拒绝本身正确，不能写作无效输入变成了成功业务操作。

**修复建议**　保留现有工具名，为输入 schema 增加两条跨字段约束，并在工具发现所用的 JSON Schema 中表达相同条件。让两种合法调用继续通过，对冲突字段在工具边界给出具体错误。

涉及位置　[local/src/mcp/rule.ts:40](</Users/silas/workspace/planloom/local/src/mcp/rule.ts:40>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:413>)。

## F-062 · P3 · 相同的写入结果标签要求调用方按工具名选择载荷路径

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**证据**　`update_rule_text` 通过默认分支返回 `{ outcome: 'APPLIED', data }`，而 `create_rule` 的 201 分支通过 `outcome: 'wrapped'` 直接返回 `{ outcome: 'APPLIED', rule }`。同一个规则对象需要从两个不同字段读取。 目标路线变更的 202 默认分支保证顶层 `webPath` 存在。目标状态变更的 202 分支直接透传 `pendingOutcome(schema)`，其契约只保证 `pendingChange` 内的审核路径。仿照路线变更读取顶层路径的客户端无法依赖该字段。 定位 local/src/mcp/rule.ts:52、local/src/mcp/rule-create.ts:121、local/src/mcp/write.ts:27、.scratch/planloom-clarify/issues/15-api-draft.md:242。 交叉核对 规则创建和更新的成功数据字段确有不同，这部分保留为工具 API 一致性问题。关于顶层 webPath 的证据已在 local/9/pending_review_path_depends_on_wire_shape 覆盖，且批准的 Q27 要求的是待确认变更中的路径。

**修复建议**　对照现有工具兼容要求，明确成功载荷规则并统一读取接口或新增无破坏性的兼容字段。保留待确认对象中的路径。

涉及位置　[local/src/mcp/rule.ts:52](</Users/silas/workspace/planloom/local/src/mcp/rule.ts:52>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:379>)。

## F-063 · P3 · 任务和目标筛选重复实现了共享的字符串数组唯一性校验

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**证据**　`task.ts:83` 的 `uniqueFilter` 和 `goal-tools.ts:118` 的 `uniqueFilters` 都用 `Set.size` 对比数组长度，再设置 `uniqueItems: true`。`schemas.ts:10` 的 `uniqueStrings` 已封装这两步。 两个局部函数的调用点均传入字符串或枚举模式。它们共同附加 `.min(1)` 和 `.optional()`，但重复值错误文案略有差异。 定位 local/src/mcp/task.ts、local/src/mcp/goal-tools.ts、local/src/mcp/schemas.ts。

**修复建议**　在 `schemas.ts` 中保留一个供任务和目标共用的 `uniqueFilter(item)`，实现为 `uniqueStrings(z.array(item).min(1)).optional()`，并删除两个局部版本。若目标工具的现有错误文案属于调用契约，可让 `uniqueStrings` 接受可选消息以保留它。

涉及位置　[local/src/mcp/task.ts:83](</Users/silas/workspace/planloom/local/src/mcp/task.ts:83>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:463>)。

## F-064 · P3 · Skill 安装完成后的 `ALREADY_INSTALLED` 分支不可达

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**证据**　`#installSkills` 在摘要相等、所有检查均已安装、无过期项时提前返回 `ALREADY_INSTALLED`。 末尾的 `changed` 使用同一批安装前数据。到达这里意味着至少一个提前返回条件不成立，此时 `changed` 必为真。安装后重新读取的 `after` 不会改变这些安装前数据。 定位 local/src/planloom-integrations.ts。

**修复建议**　保留开头的幂等判断。末尾核实 `after.state === 'INSTALLED'` 时直接返回 `INSTALLED`，删除重复条件和不可达分支。

涉及位置　[local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:694>)。

## F-065 · P3 · 安装器和运行时分别定义 launchd 配置身份，导致同一文件得到不同判断

范围　本地 CLI、MCP 与安装。原始记录 2 条。

**影响**　工作目录或 Java 路径的实值差异已能让两入口对同一配置作出不同判断。共享归属字段，同时保留有意不同的可执行性规则。

**证据**　install-planloom.ts 的 plist 写出 WorkingDirectory 和 Java 命令。existingLoginConfiguration 核对工作目录和末尾的 server.jar，但没有检查首个命令是否为绝对路径。 planloom.ts 的 launchConfiguration 核对首个命令是否为绝对路径和末尾的 server.jar，却不检查 WorkingDirectory。对于其余字段均正确、仅工作目录不同的登录配置，运行时可识别它，而安装器会报告 INSTALL_PATH_CONFLICT。 定位 local/src/install-planloom.ts:76、local/src/install-planloom.ts:106、local/src/planloom.ts:82、local/src/planloom.ts:98。 交叉核对 本条针对 plist 文件判型，local/1/launchd_job_inspection_duplicated 针对 live launchctl print 输出，两者并非同一代码路径。运行时绝对 Java 路径校验属于可执行性，安装器对工作目录的校验用于判断是否可覆盖，逻辑差异可包含刻意的准入差别。若归并为同一 launchd 配置和作业归属主题，应保留这两个不同的证据面，避免直接推断用户配置会被错误覆盖。
安装器的 `existingLoginConfiguration` 校验 `WorkingDirectory === app` 和参数末项为 `server.jar`，但不校验首项 Java 路径。其余字段正确时，相对 Java 路径可以通过这一步。 CLI 的 `launchConfiguration` 要求参数首项为绝对路径，却没有校验 `WorkingDirectory`。因此，仅改变 Java 路径或工作目录，就能让两个入口对同一份自动启动 plist 得出相反结论。 定位 local/src/install-planloom.ts:106、local/src/planloom.ts:98。 交叉核对 两条引用相同的 existingLoginConfiguration 与 launchConfiguration 校验差异。保留 Java 路径与工作目录两个例子，并区分安装器写前归属核验与运行时可执行性，未发现错误启动或覆盖的实例。

**修复建议**　共享 plist 的归属判断。安装范围与运行时可执行性仍可保留不同的显式条件。

涉及位置　[local/src/install-planloom.ts:76](</Users/silas/workspace/planloom/local/src/install-planloom.ts:76>) · [local/src/install-planloom.ts:106](</Users/silas/workspace/planloom/local/src/install-planloom.ts:106>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:62>)。

## F-066 · P3 · 安装入口允许缺少 release 或 javaPath 的参数数组

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**证据**　install(process.argv.slice(2)) 直接把原始参数传给解构 string[] 的 install。当前编译配置下 javaPath 的静态类型是 string，但少于两个参数时它实际为 undefined，函数随后调用 realpathSync(javaPath)。 定位 安装 Planloom.command:36、local/src/install-planloom.ts:123、local/src/install-planloom.ts:135、local/src/install-planloom.ts:212。 交叉核对 正式 .command 入口固定提供 release 和 javaPath；缺参数只影响直接调用安装 JS 或不完整包装入口。Node 的失败会被 top-level catch 输出并置非零退出，发生于开始建应用目录/持锁前。建议给明确的定位参数用法和退出原因，不声称部分安装或数据损坏。

**修复建议**　在 CLI 入口解构并检查 release 与 javaPath，再将二者作为必填 string 参数传给 install，同时保留其余参数现有的可选行为。

涉及位置　[local/src/install-planloom.ts:123](</Users/silas/workspace/planloom/local/src/install-planloom.ts:123>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:745>)。

## F-067 · P3 · 创建 CLI 快捷入口遇到权限或磁盘错误时，安装器仍提示已保留原有入口

范围　本地 CLI、MCP 与安装。原始记录 2 条。

**证据**　ensureLink 对已有不匹配入口显式产生 INSTALL_PATH_CONFLICT，但它调用的 lstatSync、readlinkSync 和 symlinkSync 也会抛出文件系统错误。 第 198–202 行对所有异常输出同一句“保留已有的命令行入口”。例如 ~/.local/bin 已存在但不可写且入口尚不存在时，symlinkSync 可以失败，此时没有可保留的入口。 定位 local/src/install-planloom.ts。
`ensureLink` 在入口不存在时调用 `symlinkSync`，在已有不兼容入口时报告 `INSTALL_PATH_CONFLICT`。调用处的无条件 `catch` 将两条失败路径都转换为“保留已有的命令行入口”。 例如，`.local/bin` 已存在且可读取但不可写、`planloom` 入口尚不存在时，创建链接会因权限失败。此时直接运行的备用路径仍有用，但提示错误地暗示已有一个入口。 定位 local/src/install-planloom.ts:198。 交叉核对 同一 ensureLink 创建失败与入口冲突被统一转成“保留已有的命令行入口”。

**修复建议**　区分已确认的入口冲突与检查或创建失败。后者提示未能建立快捷入口，附上文件系统错误码和已有的直接运行路径，同时保留快捷入口失败不撤销主安装的行为。

涉及位置　[local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>) · [local/src/install-planloom.ts:198](</Users/silas/workspace/planloom/local/src/install-planloom.ts:198>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:159>)。

## F-068 · P3 · 同一 MCP 读取请求在发送前取消会抛出取消原因，在传输中取消却会返回服务故障

范围　本地 CLI、MCP 与安装。原始记录 2 条。

**证据**　sendPlanloom 在发送前调用 request.signal?.throwIfAborted()，但 fetch 的 catch 在原因不是 ECONNREFUSED 时一律抛出 uncertain()。读取成功响应正文时被取消，同样会进入 uncertain()。 registerReadTool 使用默认不重试的 requestPlanloom。传输中的取消因此被 registerPlanloomTool 转为带 SERVICE_UNAVAILABLE 的工具结果，发送前的取消则原样抛出。 定位 local/src/mcp/tools.ts:49、local/src/mcp/http.ts:125、local/src/mcp/http.ts:145、local/src/mcp/http.ts:177。 交叉核对 仅重分类用户对只读 MCP 工具的显式取消，避免将增加传播 throwIfAborted 的建议机械套用于写入请求，因为 HTTP 带幂等键的写入不确定态、读回和重试路径自有约定。内部超时也保留当前语义。
`requestPlanloom` 和 `sendPlanloom` 在发送前调用 `request.signal?.throwIfAborted()`，此时调用者收到信号携带的取消原因。 `sendPlanloom` 将调用者的信号传给 `fetch`，但其 catch 仅区分 `ECONNREFUSED` 和其他异常。等待响应期间取消会进入 `uncertain()`。`registerReadTool` 使用默认的 `retryUncertain = false`，随后 `registerPlanloomTool` 将该异常序列化为带 `SERVICE_UNAVAILABLE` 的工具错误。 定位 local/src/mcp/http.ts:125、local/src/mcp/http.ts:145、local/src/mcp/tools.ts:35。 交叉核对 同一中止时机与 PlanloomError 的 SERVICE_UNAVAILABLE 分类。原结果对 GET 和已发送写入仍应区别处理。

**修复建议**　保留只读调用取消语义，已发出的业务写入、不确定结果及内部超时仍遵循现有策略。

涉及位置　[local/src/mcp/tools.ts:49](</Users/silas/workspace/planloom/local/src/mcp/tools.ts:49>) · [local/src/mcp/http.ts:125](</Users/silas/workspace/planloom/local/src/mcp/http.ts:125>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:112>)。

## F-069 · P3 · `list_entity_history` 对所有实体类型都接受单例标识 `current`

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**证据**　`entityId` 使用 `z.union([id, z.literal("current")])`。字段说明将 `current` 用于 `SCHEDULE_SETTING` 和 `REPETITION_SETTING`，但输入模式未根据 `entityType` 限制该值。 处理函数直接使用两个字段构造 `/api/history/${entityType}/${entityId}`，因此不符合说明的组合会通过 MCP 输入校验并被转发。 定位 local/src/mcp/read-context.ts:202、local/src/mcp/read-context.ts:206、server/src/main/java/com/planloom/audit/controller/EntityHistoryController.java:50、server/src/main/java/com/planloom/audit/service/impl/EntityHistoryServiceImpl.java:406。 交叉核对 工具 schema 未限定实体与标识的组合。后端 parseId 仅在 type.singleton() 且等于 current 时映射固定 ID；非单例 current 及单例数字均抛显式校验错误。因而这是提前拒绝非法输入可以改善的可用性缺口，现有后端不会让该组合读到其他对象或改变权限。

**修复建议**　在现有输入对象上增加组合校验。遇到 `entityId === "current"` 时，要求 `entityType` 为两个设置单例之一，并将校验错误定位到 `entityId`。

涉及位置　[local/src/mcp/read-context.ts:202](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:202>)。

原始明细　[补充 AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md:109>)。

## F-070 · P3 · 本机配置或工具结果解析失败缺少稳定诊断

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**影响**　异常会正确令命令失败，当前通用诊断让使用者难以定位路径或修复故障。

**证据**　local/src/planloom.ts:66 的 `const config = JSON.parse(readFileSync(join(this.app, 'config.json'), 'utf8'));`。从本机应用 config.json 加载端口并做范围检查。损坏 JSON 已由 CLI 顶层捕获并用退出码 1 结束，但不同于端口错误，语法错误只有原始错误文本。

**修复建议**　为本机配置语法错误提供文件路径和稳定错误说明，保持拒绝启动。

涉及位置　[local/src/planloom.ts:66](</Users/silas/workspace/planloom/local/src/planloom.ts:66>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:781>)。

## F-071 · P3 · 契约校验注释将当前规则归因于已经退出的代码生成流程

范围　构建、发行与契约工具。原始记录 1 条。

**证据**　Redocly 注释用 Orval 丢失 null 分支解释规则，Python 文档还以生成 Object 解释空对象限制。ADR 0014 将 OpenAPI 设为设计文档，前端与后端手写模型，编译和测试已与设计文件解耦。原解释无法说明规则目前是否仍属于评审约定。 定位 docs/contracts/redocly-plugin.mjs:54、docs/contracts/contract-checks.py:8、docs/adr/0014-openapi-as-design-document.md:11。

**修复建议**　依据仍有效的设计约定说明规则的目的，并引用当前规则来源。在约定未确认前只修正文档语义，直接调整检查行为需独立评审。

涉及位置　[docs/contracts/redocly-plugin.mjs:54](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:54>)。

原始明细　[补充 AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md:125>)。

## F-072 · P3 · 契约变异测试没有完整处理校验子进程失败

范围　构建、发行与契约工具。原始记录 2 条。

**影响**　校验器异常或卡住时，测试者可能只看到退出码，临时契约也可能残留。

**证据**　脚本获取 stdout 和 stderr 后仅保留 stdout 的 ERROR 行。临时文件只在子进程调用返回后 unlink。若启动失败，文件残留；若校验器 traceback，输出只显示退出码。

**修复建议**　用临时目录上下文托管副本并为子进程设置超时；分别处理预期契约拒绝和工具故障，故障输出保留 stderr。

涉及位置　[docs/contracts/contract-checks-mutations.py:65](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:65>) · [docs/contracts/contract-checks-mutations.py:67](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:67>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:628>)。

## F-073 · P3 · 可空计划项结果使用了检查规则不接受的表示

范围　构建、发行与契约工具。原始记录 1 条。

**影响**　当前契约的一个数据模型会使 lint 失败。

**证据**　openapi.yaml:14533 把 VO 与 null 放入 oneOf；Redocly 仅接受特定的 anyOf 可空引用形式，Python 校验允许两者。

**修复建议**　统一可空 VO 的已批准写法，以一个可空及一个非可空的正反夹具验证；保持业务上的可空语义。

涉及位置　[docs/contracts/openapi.yaml:14534](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:14534>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:472>)。

## F-074 · P3 · Python 契约工具把 Path Item 的所有字段当作 Operation

范围　构建、发行与契约工具。原始记录 1 条。

**影响**　有效的路径级字段可使契约检查提前崩溃，后续诊断全部缺失。

**证据**　两个工具都对 Path Item 的每个值取 operationId。加入路径级 parameters 列表时，会触发 Python TypeError，缺少路径字段诊断。直接漏传命令参数也只得到 traceback。

**修复建议**　只遍历已知 HTTP 方法；如果项目约定禁止层级字段，给出含 JSON Pointer 的诊断，同时校验命令参数和必要键。

涉及位置　[docs/contracts/contract-checks.py:14](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:14>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:610>)。

## F-075 · P3 · 两个契约命令读取 YAML 后依赖文件对象的隐式回收

范围　构建、发行与契约工具。原始记录 2 条。

**影响**　入口没有保证在读取异常时确定性地释放输入文件；单次 CLI 的影响有限。

**证据**　两个脚本都把 open(...) 直接传给 yaml.safe_load(...)，没有上下文管理器。

**修复建议**　两个入口使用 with open(...) 在解析完成或失败时释放句柄。

涉及位置　[docs/contracts/contract-checks-mutations.py:13](</Users/silas/workspace/planloom/docs/contracts/contract-checks-mutations.py:13>) · [docs/contracts/contract-checks.py:14](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:14>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:388>)。

## F-076 · P3 · JSX 差异工具宣称逐字一致，实际比较选定的 JSON 字段

范围　辅助脚本与技能。原始记录 1 条。

**证据**　脚本先 JSON.parse，再通过 inputs、sections、boards 的差异计算 same。JSX 字段一样且文件缩进或空格不同会输出「逐字一致」，其他顶级字段变化也不影响退出状态。 定位 docs/design/frontend/tools/jsx-diff.mjs:3、docs/design/frontend/tools/jsx-diff.mjs:12、docs/design/frontend/tools/jsx-diff.mjs:32、docs/design/frontend/tools/jsx-diff.mjs:40。

**修复建议**　将文件头和实际输出改为「比较范围内的快照一致」，并列明参与比较的字段。若接口需要逐字检查，则用专门的字节比对并单列结果。

涉及位置　[docs/design/frontend/tools/jsx-diff.mjs:3](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:3>)。

原始明细　[补充 AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md:133>)。

## F-077 · P3 · JSX 差异工具将原型属性当作存在的画板

范围　辅助脚本与技能。原始记录 2 条。

**影响**　特定合法画板名的删除会被视觉审查工具错误分类。

**证据**　删除唯一名为 constructor 的画板后，n in next.boards 仍然为 true，删除的画板被保留在待检查列表，分类表达式将删除标为变化。

**修复建议**　使用 Object.hasOwn 判断快照自有字段。以新增及删除相同名称画板验证分类、检查列表和退出结果。

涉及位置　[docs/design/frontend/tools/jsx-diff.mjs:9](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:9>) · [docs/design/frontend/tools/jsx-diff.mjs:1](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:1>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:598>)。

## F-078 · P3 · 健康轮询丢失最后一次 I/O 错误

范围　测试与评估。原始记录 2 条。

**影响**　启动失败后难以区分未监听、连接被重置与其他 I/O 错误。

**证据**　两个 Python 探针在健康轮询内捕获 OSError 后直接继续，到期仅给出通用超时和日志路径。清理时忽略进程已退出是合理行为。

**修复建议**　重试期间保留最后一次异常类型和信息，到期随进程状态、日志路径一起输出。

涉及位置　[server/src/test/runtime/setup_http.py:58](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:58>) · [server/src/test/runtime/workspace_startup.py:186](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:186>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:208>)。

## F-079 · P3 · 启动探针的进程查询可越过外部轮询截止时间

范围　测试与评估。原始记录 1 条。

**影响**　本机进程查询挂起会使启动恢复诊断无法按期结束。

**证据**　workspace_startup.py:216 使用无 timeout 的 check_output；循环的 monotonic 检查只能在调用返回后运行。410 行的另一个进程已有有界 wait。

**修复建议**　把剩余轮询时间传给 ps 调用；超时按探针观测失败处理并保留最后一次状态。

涉及位置　[server/src/test/runtime/workspace_startup.py:216](</Users/silas/workspace/planloom/server/src/test/runtime/workspace_startup.py:216>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:202>)。

## F-080 · P3 · 业务时钟快照不符时跳过服务日志输出

范围　测试与评估。原始记录 1 条。

**影响**　时间快照不匹配时，探针丢失本应附带的服务日志。

**证据**　快照失败抛 SystemExit，外层日志分支只捕获 Exception。常规快照回归失败因此缺少其他异常路径会提供的服务日志。

**修复建议**　使用专用测试异常，通过统一失败入口打印快照 diff 及对应子进程日志。

涉及位置　[server/src/test/runtime/setup_http.py:95](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:95>)。

原始明细　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:622>)。

## F-081 · P3 · 四套连接池测试夹具的 finally 在首次关闭异常后跳过剩余连接

范围　测试与评估。原始记录 8 条。

**影响**　一个测试连接关闭失败会使其余连接得不到清理，也可能遮蔽原测试故障。

**证据**　四个 BusyHandler 测试夹具均把从池中取得的连接存入列表，然后在 finally 内逐个关闭。循环没有逐连接隔离 close() 异常。8 条检查记录分别命中取得与保存连接的位置。

**修复建议**　让测试清理尝试释放全部自有连接，并保留主异常与后续清理异常；观察器借用的连接仍由事务所有者释放。

涉及位置　[server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java:327](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java:327>) · [server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java:339](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/dayplan/DayPlanContractTest.java:339>) · [server/src/test/java/com/planloom/decision/DecisionTransactionTest.java:191](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/decision/DecisionTransactionTest.java:191>) · [server/src/test/java/com/planloom/decision/DecisionTransactionTest.java:204](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/decision/DecisionTransactionTest.java:204>) · [server/src/test/java/com/planloom/goal/GoalTransactionTest.java:777](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/goal/GoalTransactionTest.java:777>) · [server/src/test/java/com/planloom/goal/GoalTransactionTest.java:790](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/goal/GoalTransactionTest.java:790>) · [server/src/test/java/com/planloom/task/TaskTransactionTest.java:488](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/task/TaskTransactionTest.java:488>) · [server/src/test/java/com/planloom/task/TaskTransactionTest.java:501](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/task/TaskTransactionTest.java:501>)。

原始明细　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:108>)。

## F-082 · P3 · 安装评估只核对退出码就解析 stdout

范围　测试与评估。原始记录 2 条。

**影响**　安装器输出协议漂移会让两条安装验证结果失去具体证据。

**证据**　local/evals/inspector-journey.ts:55 和 installed-journey.ts:50 在子进程成功退出后直接 JSON.parse。输出格式变化时两条评估只报告通用解析异常。

**修复建议**　在调用真实安装器的共用评估边界保留退出输出并验证 JSON 结构，诊断附命令阶段。

涉及位置　[local/evals/inspector-journey.ts:55](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts:55>) · [local/evals/installed-journey.ts:50](</Users/silas/workspace/planloom/local/evals/installed-journey.ts:50>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:661>)。

## F-083 · P3 · Codex 原生 JSONL 读取未隔离截断的末行

范围　测试与评估。原始记录 2 条。

**影响**　正在写入或中断的轨迹导致评估丢失其他完整事件。

**证据**　local/evals/codex.ts:185 和 skill-rollout.ts:50 批量解析原生 JSONL。其邻近的 goal-workflow.ts:136 已识别写入中的末行并降级。

**修复建议**　统一 JSONL 读取语义，保留并报告部分证据，同时让首部或中间坏记录显式报错。

涉及位置　[local/evals/codex.ts:185](</Users/silas/workspace/planloom/local/evals/codex.ts:185>) · [local/evals/skill-rollout.ts:50](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts:50>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:571>)。

## F-084 · P3 · 重评分直接断言持久化证据的数据形状

范围　测试与评估。原始记录 2 条。

**影响**　损坏或旧版本的评分证据只在下游出现非定位错误，妨碍按同一证据重跑。

**证据**　local/evals/goal-workflow.ts:444 和 :449 对 --score-evidence 指向目录中的 observations.json 和 tools-and-service.json 只 JSON.parse 后断言类型，字段损坏时在后续评分才报错。

**修复建议**　校验两个文件的独立结构并报告文件、字段及补齐方式，保留解析错误作为原因。

涉及位置　[local/evals/goal-workflow.ts:444](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:444>) · [local/evals/goal-workflow.ts:449](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:449>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:631>)。

## F-085 · P3 · launchd 作业已消失时，清理代码可能覆盖原始异常或丢弃探测结果

范围　测试与评估。原始记录 1 条。

**证据**　runProbe 在 finally 中无条件调用 launchctl('print', target)。该辅助函数使用 execFileSync，目标不存在时会抛错。例如 bootstrap 未成功时，清理阶段的 print 异常会取代最初的 bootstrap 异常。 定位 local/test/planloom-cli-launchd.test.mjs。

**修复建议**　清理查询使用可检查退出状态的调用，允许本次作业不存在。查询成功后保留现有的配置路径归属检查，再终止和卸载作业。

**适用范围**　与辅助 AUX-AI-009 是同类测试清理模式但不是同一测试入口，不能仅按问题形式合并。

涉及位置　[local/test/planloom-cli-launchd.test.mjs](</Users/silas/workspace/planloom/local/test/planloom-cli-launchd.test.mjs>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:347>)。

## F-086 · P3 · 健康探测超时后仍采集身份不符和停止超时场景的结果

范围　测试与评估。原始记录 1 条。

**证据**　bootstrap 和 kickstart 后，runProbe 最多轮询 50 次，每次失败后等待 100 毫秒。循环正常耗尽与健康检查成功都会进入相同的 status、stop 调用，因此快照差异无法区分服务尚未就绪和待测行为退化。 定位 local/test/planloom-cli-launchd.test.mjs。

**修复建议**　记录健康检查是否成功。耗尽重试时抛出带探针名称的就绪错误，只有观察到服务响应后才采集 status 和 stop 结果。

涉及位置　[local/test/planloom-cli-launchd.test.mjs](</Users/silas/workspace/planloom/local/test/planloom-cli-launchd.test.mjs>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:359>)。

## F-087 · P3 · `--score-evidence` 在读取已有证据前校验仅实时执行需要的路径

范围　测试与评估。原始记录 1 条。

**证据**　`evals/goal-workflow.ts:17` 和第 19 行在模块求值时调用 `absoluteSetting()`。`jar` 和 `mcpEntry` 只在 `execute()` 中用于启动服务和配置会话。`scoreEvidence()` 调用的评分流程无需这两个值。 在 Node.js v24.22.3 执行 `PLANLOOM_TEST_JAR=relative.jar node evals/goal-workflow.ts --score-evidence create-rejected /unused`，得到 `Error: PLANLOOM_TEST_JAR 必须指向绝对路径`。堆栈指向 `evals/goal-workflow.ts:17:13`，程序尚未检查证据目录。 定位 local/evals/goal-workflow.ts:17、local/evals/goal-workflow.ts:19、local/evals/scenarios/goal-planning.md:21。 交叉核对 文档明确支持对已有轨迹重新评分，源代码会在识别参数前验证两个实时运行路径还包括认证和 Skill 路径。建议把与证据无关的实时路径验证移入启动分支，依然在评估输出与证据目录两者之间做必要校验，保留重评分写入新目录的行为。

**修复建议**　将 `jar` 和 `mcpEntry` 的 `absoluteSetting()` 调用移入 `execute()` 开头。用相同命令验证重评分能进入证据目录检查，同时验证实时执行仍会拒绝相对路径。

涉及位置　[local/evals/goal-workflow.ts:17](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:17>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:529>)。

## F-088 · P3 · 独立评估入口重复维护同一套证据目录约定

范围　测试与评估。原始记录 5 条。

**证据**　三个入口均解析 `PLANLOOM_EVAL_OUTPUT` 和默认 `.runs`，以 `0o700` 创建父目录，用场景前缀调用 `mkdtemp`，再打印证据路径。变化集中在前缀，目录策略的改动却要逐个入口同步。 定位 local/evals/context-cost.ts、local/evals/discovery.ts、local/evals/rules.ts。

**修复建议**　抽出一个按前缀创建并返回证据目录的小函数。场景继续自行管理服务生命周期、选择种子和生成快照。

涉及位置　[local/evals/context-cost.ts](</Users/silas/workspace/planloom/local/evals/context-cost.ts>) · [local/evals/discovery.ts](</Users/silas/workspace/planloom/local/evals/discovery.ts>) · [local/evals/rules.ts](</Users/silas/workspace/planloom/local/evals/rules.ts>) · [local/evals/plan-tools.ts](</Users/silas/workspace/planloom/local/evals/plan-tools.ts>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:615>) · [Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:29>)。

## F-089 · P3 · 明日计划场景的定义分散在多段按数字 ID 分派的代码中

范围　测试与评估。原始记录 1 条。

**证据**　场景 5 在第 263、297、396 行分别选择候选读取、回答判据和未排期任务投影。第 421 行还从数组位置用 `17 + index` 推导后续场景的 ID，调整顺序会改变所选逻辑。 定位 local/evals/plan-tomorrow.ts。

**修复建议**　给每个场景显式声明稳定的 ID，并将它特有的输入和投影判据放在同一条场景定义中。保留共用的执行、读回和快照处理。可从场景 5 开始迁移，并核对现有快照。

涉及位置　[local/evals/plan-tomorrow.ts](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts>)。

原始明细　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:587>)。

## F-090 · P3 · 打包版请求时钟测试依赖服务实现类名和 JVM 方法签名

范围　测试与评估。原始记录 1 条。

**影响**　真实测试依赖方法名与 JVM 参数签名完成断点；方法名或签名变化即阻断请求时钟语义测试，即使用户行为不变。保留隔离时钟和不新增生产端点的边界。

**证据**　ClockSampleBreakpoint 通过 JDI 筛选 BusinessDaySettingsServiceImpl，仅在进入名为 read 且签名以 `(Z)` 开头的方法时发出 `PAUSED CLOCK`。setup_http.py 等待该信号后才切换测试时钟。 若把 read(boolean) 拆成两个入口，HTTP 响应和每请求采样一次的行为均可保持，脚本却无法到达切换时钟的步骤。 定位 server/src/test/runtime/ClockSampleBreakpoint.java、server/src/test/runtime/setup_http.py、server/src/main/java/com/planloom/settings/service/impl/BusinessDaySettingsServiceImpl.java。

**修复建议**　把请求中途变更时间的验证移到可注入时钟的请求集成测试，令时钟在连续采样时跨过业务日边界，同时断言采样次数和响应日期。打包版脚本保留通过时钟文件验证相邻请求读取新时间的断言。

涉及位置　[server/src/test/runtime/ClockSampleBreakpoint.java](</Users/silas/workspace/planloom/server/src/test/runtime/ClockSampleBreakpoint.java>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:406>)。

## F-091 · P3 · 阶段图并发测试用递归查询的 CTE 名称识别同步点

范围　测试与评估。原始记录 1 条。

**影响**　当前测试挂在字面 SQL 前缀，CTE 名称一变就不触发并发同步，失败与实现名绑定而非外部并发结果。

**证据**　PHASE_GRAPH_SQL 固定为 `with recursive edges`。测试用 startsWith(PHASE_GRAPH_SQL) 选择被观测语句、触发并发协调，并将匹配语句标记为图校验。 仅重命名 CTE 就会使同步条件失配，即使事务模式、环路判断和最终持久化结果完全相同。 定位 server/src/test/java/com/planloom/goal/GoalTransactionTest.java。

**修复建议**　用第一个请求已取得 SQLite 写锁和第二个写连接进入 busy handler 作为并发同步点。继续断言请求结果、最终图无环及事务连接身份，使等价的递归查询重写也能通过。

涉及位置　[server/src/test/java/com/planloom/goal/GoalTransactionTest.java](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/goal/GoalTransactionTest.java>)。

原始明细　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:393>)。

## F-092 · P3 · ScheduleContractTest 的 confirmBoundary 没有调用方

范围　测试与评估。原始记录 1 条。

**影响**　没有使用的测试代码干扰判断实际覆盖。

**证据**　server/src/test/java/com/planloom/schedule/ScheduleContractTest.java:882 的源码为 `private MockHttpServletRequestBuilder confirmBoundary(ObjectNode change, JsonNode preview, String key) {`。 仓库源码只有该方法声明。

**修复建议**　删除未使用的私有请求构造辅助方法。需要确认日界场景时使用现有测试入口单独验证。

涉及位置　[server/src/test/java/com/planloom/schedule/ScheduleContractTest.java:882](</Users/silas/workspace/planloom/server/src/test/java/com/planloom/schedule/ScheduleContractTest.java:882>)。

原始明细　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:1791>)。

## F-093 · P3 · 评估外部数据解析失败缺少边界诊断

范围　测试与评估。原始记录 1 条。

**影响**　影响评估证据质量或重跑诊断。

**证据**　local/evals/scenarios/goal-workflow/create-rejected.ts:35 的 `const submitted = JSON.parse(requestBody) as {`。回调解析隔离环回 HTTP 请求中外部于该回调的请求体。代理在其外部捕获所有异常并返回 502。这里解析失败会与一般代理错误合并，影响创建拒绝场景的证据粒度。

**修复建议**　在夹具回调处为无效请求体记录解析阶段和场景，不将其归为业务创建被拒。生产入口无需为此测试夹具改动。

涉及位置　[local/evals/scenarios/goal-workflow/create-rejected.ts:35](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts:35>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:691>)。

## F-094 · P3 · 评估外部数据解析失败缺少边界诊断

范围　测试与评估。原始记录 1 条。

**影响**　影响评估证据质量或重跑诊断。

**证据**　local/evals/goal-workflow.ts:198 的 `const args = JSON.parse(payload.arguments ?? '{}') as { task_name?: string }`。从 Codex 原生轨迹拿到的 payload.arguments 是内嵌字符串。即使外层 JSONL 通过 nativeRows，内层参数异常仍可能使整个协调证据提取失败，场景外层会捕捉错误。

**修复建议**　在协调投影中处理无效参数字符串，以 unverified 记录对应事件及位置，保持有效证据。

涉及位置　[local/evals/goal-workflow.ts:198](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:198>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:611>)。

## F-095 · P3 · 评估外部数据解析失败缺少边界诊断

范围　测试与评估。原始记录 1 条。

**影响**　影响评估证据质量或重跑诊断。

**证据**　local/evals/goal-workflow.ts:311 的 `const { checks } = gradeSchema.parse(JSON.parse(trace.answer ?? 'null'))`。评分器输出由模型/子进程提供。虽配置 outputSchema 并对结果使用 gradeSchema，语法错误发生在 schema 校验之前，场景失败时依赖外层捕获。

**修复建议**　保留拒绝错误评分的行为，对无效 JSON 与 schema 不匹配分别提供评分证据文件位置。

涉及位置　[local/evals/goal-workflow.ts:311](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:311>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:621>)。

## F-096 · P3 · 评估外部数据解析失败缺少边界诊断

范围　测试与评估。原始记录 1 条。

**影响**　影响评估证据质量或重跑诊断。

**证据**　local/evals/read-context.ts:44 的 `const ids = new Map<string, string>(JSON.parse(await readFile(join(dirname(template), 'ids.json'), 'utf8')))`。从 buildWorld 产生的本地缓存读取 ids.json 并直接转为 Map。缓存可在评估之间复用，损坏或结构错误会让 read-context 评估启动失败。

**修复建议**　复用 copyWorld 的已有 schema 检验，报告缓存路径和生成检查。

涉及位置　[local/evals/read-context.ts:44](</Users/silas/workspace/planloom/local/evals/read-context.ts:44>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:681>)。

## F-097 · P3 · 评估外部数据解析失败缺少边界诊断

范围　测试与评估。原始记录 1 条。

**影响**　影响评估证据质量或重跑诊断。

**证据**　local/evals/goal-write-recovery.ts:33 的 `const { tasks, ...goal } = JSON.parse(body) as { tasks?: Record<string, unknown>[] }`。比较的是隔离故障代理保存的 MCP HTTP 请求体。解析或形状异常会让评估判据中止。其调用位于评估证据比较，生产请求入口独立。

**修复建议**　校验捕获数据的 JSON 和任务结构，在对比结果中区分提交证据无效与业务内容不一致。

涉及位置　[local/evals/goal-write-recovery.ts:33](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts:33>)。

原始明细　[Local 自动检测](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-mechanical.md:651>)。

## F-098 · P3 · 评估发现脚本导入未使用的 readFile

范围　测试与评估。原始记录 1 条。

**影响**　冗余导入扩大读者对文件所做 I/O 的预期。

**证据**　用真实 local/tsconfig.evals.json 开启 noUnusedLocals、noUnusedParameters，discovery.ts:3 报 TS6133。TypeScript 最终在此文件未读取 readFile。

**修复建议**　移除未使用的命名导入，保留其他文件系统辅助。

涉及位置　[local/evals/discovery.ts:3](</Users/silas/workspace/planloom/local/evals/discovery.ts:3>)。

原始明细　[TypeScript 与 Vite](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/typescript-extra.md:627>)。

## F-099 · P3 · 应用或测试中的私有符号已没有内部或外部引用

范围　测试与评估。原始记录 6 条。

**影响**　过时的函数、控件或辅助类型仍和活跃实现一起维护。

**证据**　在项目实际 TS 符号图中逐项核对了模块内外引用，并区分路由注册、CLI 入口和组件扩展面；仅留下两端均无消费者的应用或测试声明。每个符号的 Knip ID、定义行和原文见底账。

**修复建议**　逐符号移除已确认无使用者的声明，保留同一文件中的其余导出和有内部用途的公开类型。

涉及位置　[web/tests/visual-evidence.ts:130](</Users/silas/workspace/planloom/web/tests/visual-evidence.ts:130>) · [web/src/components/common/DesignPills.tsx:5](</Users/silas/workspace/planloom/web/src/components/common/DesignPills.tsx:5>) · [web/src/features/audit/components/EntityHistory.tsx:12](</Users/silas/workspace/planloom/web/src/features/audit/components/EntityHistory.tsx:12>) · [web/src/features/schedule/components/schedulePresentation.ts:15](</Users/silas/workspace/planloom/web/src/features/schedule/components/schedulePresentation.ts:15>) · [web/src/components/common/ListFilters.tsx:8](</Users/silas/workspace/planloom/web/src/components/common/ListFilters.tsx:8>) · [web/src/components/common/ListFilters.tsx:74](</Users/silas/workspace/planloom/web/src/components/common/ListFilters.tsx:74>)。

原始明细　[Knip](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/typescript-extra.md:7>)。

