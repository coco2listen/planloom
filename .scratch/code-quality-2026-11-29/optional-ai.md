# 默认计分范围以外的 AI 维度

Desloppify 1.0 的内置提示还定义了注释质量和单文件授权／参数校验一致性。二者不参与 20 维原生总分。三个主要程序另用指定两维的盲包运行 Codex 审查，保留逐批原始分数。单独运行时产生的“缺少默认维度”导入提示来自全量默认评分门禁。辅助程序作为一组逐项补查。涉及授权的结论仅依据源码与契约。

## web · 单文件授权与参数校验一致性（88/100，2 条）

共享请求入口和明确的本地服务例外使整体表现高于 80 分所描述的反复出现授权缺口的水平。两处可确认的差异集中在任务 API，却同时影响读取与写入，因此低于 90 分所描述的例外有限且有说明的水平。

### web · task_id_path_segment_inconsistent · 同一任务 ID 在历史查询中按路径段编码，在详情读取和更新中却直接拼接。

涉及文件 [web/src/features/task/api/tasks.ts](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts>)。

证据　`useTaskExecutionHistory` 使用 `encodeURIComponent(taskId)`。`readTaskDetail`、`updateTaskDetails` 和 `transitionTask` 的签名同样接收 `string`，构造 URL 时均直接拼接 `taskId`。包含 URL 保留字符的输入在这些函数中会得到不同的路径解释。

建议　在该文件内统一构造任务资源路径，将 `taskId` 编码为单个路径段，再由详情、历史和写操作追加各自的后缀。

**复核结论**　路由读到的 taskId 直接交给页面，几个辅助函数未使用路径段编码。合法 ID 是十进制字符串，编码差异只影响契约外输入；服务端原目标控制器仍有 ID_PATTERN / Long.parseLong 校验。建议在客户端统一 ID 校验和路径段构造，避免宣称已验证越权或路由能用于跨资源写入。

复核位置 [web/src/routes/tasks.$taskId.tsx:9](</Users/silas/workspace/planloom/web/src/routes/tasks.$taskId.tsx:9>)、[web/src/features/task/api/tasks.ts:100](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:100>)、[web/src/features/task/api/tasks.ts:127](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:127>)、[web/src/features/task/api/tasks.ts:139](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:139>)、[server/src/main/java/com/planloom/task/controller/TaskController.java:458](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java:458>)。

### web · task_version_validation_inconsistent · 同一任务版本字段仅在详情更新时接受非负整数校验。

涉及文件 [web/src/features/task/api/tasks.ts](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts>)。

证据　`updateTaskDetails` 在发出 PATCH 前执行 `taskDetailsSchema.parse(input)`，其中 `baseVersion` 必须是非负整数。`transitionTask`、`previewTaskCompletion` 和 `previewTaskCompletionUndo` 将同名字段直接写入 JSON，因此负数或小数能够从这些客户端入口发出。

建议　提取已有的非负整数版本规则，在同文件所有接收 `baseVersion` 的任务操作中复用，并在发送请求前执行校验。

**复核结论**　只证实前端发送前校验不统一。后端 VersionedActionDTO 和 PreviewedActionDTO 对绑定后的 Long 仍要求非负，不能由前端缺校验直接推论负值通过后端。当前 Boot 4.1.3 BOM Jackson 3.1.8 的 ACCEPT_FLOAT_AS_INT 枚举默认 true，JacksonConfig 未显式关闭，因此也不能未经协议测试承诺小数绑定会被后端拒绝。按 API 非负整数语义共享校验，勿赋予该证据授权影响。

复核位置 [web/src/features/task/api/tasks.ts:109](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:109>)、[web/src/features/task/api/tasks.ts:132](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:132>)、[web/src/features/task/api/tasks.ts:142](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:142>)、[server/src/main/java/com/planloom/common/model/dto/VersionedActionDTO.java:16](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/model/dto/VersionedActionDTO.java:16>)、[server/src/main/java/com/planloom/common/model/dto/PreviewedActionDTO.java:13](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/model/dto/PreviewedActionDTO.java:13>)、[server/src/main/java/com/planloom/config/JacksonConfig.java:27](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/JacksonConfig.java:27>)。

## web · 注释质量（95/100，1 条）

这些跨模块实例优于 80 分所代表的“整体可靠但不均衡”：开发者能直接从代码旁读到领域边界和容差的理由。坐标公式仍需要手工推导，使整体表现与 100 分的示范水平有小幅距离。

### web · deadline_coordinate_comment · 截止日期坐标注释缺少公式含义，所引许可文件也没有规则说明

涉及文件 [web/src/features/goal/pages/goal-deadline-window.ts](</Users/silas/workspace/planloom/web/src/features/goal/pages/goal-deadline-window.ts>)、[web/src/features/goal/pages/LICENSE-panelui.txt](</Users/silas/workspace/planloom/web/src/features/goal/pages/LICENSE-panelui.txt>)。

证据　goalDeadlinePosition 内的 position 先将日期偏移限制在 0 到 duration，再以 5 + offset * (44 / duration) 换算。第 41 行只给出 PanelUI 版本和许可路径，未说明 5 是起始坐标、44 是跨度。

建议　保留现有来源署名，在同一条注释中补充“将裁剪后的日期窗口线性映射到横坐标 5–49”，并将 LICENSE-panelui.txt 明确标为许可出处。

## server · 注释质量（91/100，1 条）

整体符合 90 分档的表现。跨模块的注释给出了能与实现对应的理由，已确认的阅读障碍集中在一个回调契约，影响局部且容易修正。

### server · preview_mapper_two_pass_contract · 路线预览的 map 参数文档遗漏了两遍遍历约定

涉及文件 [server/src/main/java/com/planloom/goal/service/RoutePreviewReferences.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/RoutePreviewReferences.java>)。

证据　两个重载均将 map 说明为“访问预览引用”。列表重载第一次对每个 proposal 调用 map.apply，将引用加入 refs 并忽略返回的预览；若 refs 非空，第二次调用的返回值才进入结果列表。单项重载委托给列表重载。

建议　在列表重载的 @param map 中写明，回调应把给定转换应用到各引用并返回重建的预览；收集引用后可能对同一预览再次调用，因此应避免副作用。单项重载引用这段约定即可。

**复核结论**　第一次遍历只收集标识并忽略返回值。第二次遍历仅在有引用时重建结果，用于在读回时重新解析和按存储口径裁剪展示细节。建议 Javadoc 声明回调可被应用两次且不应产生副作用；保留未落库的新记录输入和原有批量查询边界。

复核位置 [server/src/main/java/com/planloom/goal/service/RoutePreviewReferences.java:37](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/RoutePreviewReferences.java:37>)、[server/src/main/java/com/planloom/goal/service/RoutePreviewReferences.java:51](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/RoutePreviewReferences.java:51>)、[server/src/main/java/com/planloom/goal/service/RoutePreviewReferences.java:64](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/goal/service/RoutePreviewReferences.java:64>)。

## server · 单文件授权与参数校验一致性（94/100，1 条）

集中推导渠道权限和一致的参数约束使实现高于 90 分所描述的基本一致水平。过滤器仍依赖下游正确处理未匹配请求，因此未达到 100 分所要求的完整覆盖。

### server · unmatched_api_skips_channel_check · 未识别的 API 操作会跳过渠道权限判断

涉及文件 [server/src/main/java/com/planloom/config/SecurityConfig.java](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java>)。

证据　`operations.stream()` 查找匹配操作后，渠道拒绝分支以 `operation.isPresent()` 为前提。结果为空时执行 `filter.doFilter`，而安全链末端配置为 `anyRequest().permitAll()`。

建议　为未匹配的 `/api/` 请求定义明确的终止行为，并通过请求级测试核对未知路径、错误 HTTP 方法及框架生成的 OPTIONS 响应，保留预期的 HTTP 语义。

**复核结论**　操作列表为空时不走渠道拒绝的静态事实成立；来源、Bearer 和 CSRF 仍先运行。当前业务 OpenAPI 控制器由同一个 requestMappingHandlerMapping 发现并被用于构造权限规则，已搜索到的全仓代码没有额外注册可命中而没有进入该表的 /api 业务 HandlerMapping。未匹配项可代表真正缺失或方法不受支持的资源，缺少证据支持现有可调用的未授权 API。保留未来映射漂移防线，以授权和常规 404/405 的现有契约为约束，勿一概建议把所有不存在的路径变成 403。

复核位置 [server/src/main/java/com/planloom/config/SecurityConfig.java:64](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java:64>)、[server/src/main/java/com/planloom/config/SecurityConfig.java:76](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java:76>)、[server/src/main/java/com/planloom/config/SecurityConfig.java:184](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java:184>)、[server/src/main/java/com/planloom/config/SecurityConfig.java:220](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java:220>)、[server/src/main/java/com/planloom/config/ApiMediaTypesConfig.java:20](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/ApiMediaTypesConfig.java:20>)、[server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:122](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:122>)、[docs/adr/0014-openapi-as-design-document.md:10](</Users/silas/workspace/planloom/docs/adr/0014-openapi-as-design-document.md:10>)。

## local · 注释质量（91/100，2 条）

整体符合 90 分档所描述的情形：关键路径有可靠的设计说明，理解上的阻力集中在少数位置。两处缺陷都可以就地修正，其中收据注释会让排查首次安装中断的人预期一个实际不存在的旧版本。

### local · receipt_comment_assumes_existing_registration · 写前收据注释将更新路径的两个版本描述为所有注册的行为

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据　第 825 行写着“在写入前记录两个精确版本”。第 827 行明确区分两条路径：existing === undefined 时保存 [entry]，更新时保存 [existing, entry]；第 829 行在替换成功后保存 [entry]。

建议　将第 825 行改为“写前记录新注册项；更新时同时保留旧项，以便中断后仍能核实归属并重试。”

**复核结论**　首次安装只保存新版本，更新前记录旧版和新版以支持中断恢复。调整文档明确两个分支，不能把条件错误读成初次注册必须拥有旧版本。

复核位置 [local/src/planloom-integrations.ts:825](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:825>)、[local/src/planloom-integrations.ts:827](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:827>)、[local/src/planloom-integrations.ts:829](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:829>)。

### local · config_splice_offset_units_unexplained · 配置原位写入的偏移换算缺少对字符位置与原始字节位置的说明

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据　writeClaudeRegistration 第 330 行解释了如何保持解析位置，第 343–345 行才将文本位置换算为 Buffer 字节位置。insertInlineRegistration 第 361 行把相同的换算和 BOM 长度补偿写在一个表达式中，下一行直接用结果切分原始 Buffer。

建议　在两处换算旁各补一句：“解析器给出解码后的字符串位置；按前缀的 UTF-8 字节数定位，并补回解码时移除的 BOM 长度。”

**复核结论**　语法节点报告文本位置，原始 Buffer 切片使用字节偏移，BOM 位置按原字节数补偿。保留现有按 UTF-8 字节及 BOM 的逻辑，解释其必要性即可；ADR 0009 要求对用户配置其他内容逐字节保留。

复核位置 [local/src/planloom-integrations.ts:343](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:343>)、[local/src/planloom-integrations.ts:361](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:361>)、[docs/adr/0009-skill-and-mcp-distribution.md:29](</Users/silas/workspace/planloom/docs/adr/0009-skill-and-mcp-distribution.md:29>)。

## local · 单文件授权与参数校验一致性（96/100，1 条）

共用请求出口使同文件内的读写处理函数保持一致，整体高于 80 分所代表的反复出现校验缺口的水平。实体历史查询的例外有明确的字段说明，但缺少对应的组合校验，因此尚未达到 100 分所要求的全面一致。

### local · history_current_id_not_scoped · `list_entity_history` 对所有实体类型都接受单例标识 `current`。

涉及文件 [local/src/mcp/read-context.ts](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts>)。

证据　`entityId` 使用 `z.union([id, z.literal("current")])`。字段说明将 `current` 用于 `SCHEDULE_SETTING` 和 `REPETITION_SETTING`，但输入模式未根据 `entityType` 限制该值。 处理函数直接使用两个字段构造 `/api/history/${entityType}/${entityId}`，因此不符合说明的组合会通过 MCP 输入校验并被转发。

建议　在现有输入对象上增加组合校验。遇到 `entityId === "current"` 时，要求 `entityType` 为两个设置单例之一，并将校验错误定位到 `entityId`。

**复核结论**　工具 schema 未限定实体与标识的组合。后端 parseId 仅在 type.singleton() 且等于 current 时映射固定 ID；非单例 current 及单例数字均抛显式校验错误。因而这是提前拒绝非法输入可以改善的可用性缺口，现有后端不会让该组合读到其他对象或改变权限。

复核位置 [local/src/mcp/read-context.ts:202](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:202>)、[local/src/mcp/read-context.ts:206](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:206>)、[server/src/main/java/com/planloom/audit/controller/EntityHistoryController.java:50](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/controller/EntityHistoryController.java:50>)、[server/src/main/java/com/planloom/audit/service/impl/EntityHistoryServiceImpl.java:406](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/audit/service/impl/EntityHistoryServiceImpl.java:406>)。

## 辅助工具 · 注释质量（83/100，2 条）

发布锁文件、业务时钟和回环测试注释交代了约束与操作原因。契约检查仍引用已退出的生成流程，JSX 工具则把结构比较描述为逐字比较。

### 辅助工具 · AUX-OPT-01 · 契约校验注释将当前规则归因于已经退出的代码生成流程

涉及文件 [docs/contracts/redocly-plugin.mjs:54](</Users/silas/workspace/planloom/docs/contracts/redocly-plugin.mjs:54>)、[docs/contracts/contract-checks.py:8](</Users/silas/workspace/planloom/docs/contracts/contract-checks.py:8>)、[docs/adr/0014-openapi-as-design-document.md:11](</Users/silas/workspace/planloom/docs/adr/0014-openapi-as-design-document.md:11>)。

证据　Redocly 注释用 Orval 丢失 null 分支解释规则，Python 文档还以生成 Object 解释空对象限制。ADR 0014 将 OpenAPI 设为设计文档，前端与后端手写模型，编译和测试已与设计文件解耦。原解释无法说明规则目前是否仍属于评审约定。

建议　依据仍有效的设计约定说明规则的目的，并引用当前规则来源。在约定未确认前只修正文档语义，直接调整检查行为需独立评审。

### 辅助工具 · AUX-OPT-02 · JSX 差异工具宣称逐字一致，实际比较选定的 JSON 字段

涉及文件 [docs/design/frontend/tools/jsx-diff.mjs:3](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:3>)、[docs/design/frontend/tools/jsx-diff.mjs:12](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:12>)、[docs/design/frontend/tools/jsx-diff.mjs:32](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:32>)、[docs/design/frontend/tools/jsx-diff.mjs:40](</Users/silas/workspace/planloom/docs/design/frontend/tools/jsx-diff.mjs:40>)。

证据　脚本先 JSON.parse，再通过 inputs、sections、boards 的差异计算 same。JSX 字段一样且文件缩进或空格不同会输出「逐字一致」，其他顶级字段变化也不影响退出状态。

建议　将文件头和实际输出改为「比较范围内的快照一致」，并列明参与比较的字段。若接口需要逐字检查，则用专门的字节比对并单列结果。

## 辅助工具 · 单文件授权与参数校验一致性（79/100，1 条）

辅助范围含本地命令参数和结构化输入的入口。安装器对程序路径采取固定的绝对路径和可执行性检查，规划脚本的任务范围开关却采用真值判断。测试接收器只调用回环服务。辅助脚本没有服务端路由、管理员旁路或角色决策，相关准则不适用。

### 辅助工具 · AUX-OPT-03 · 规划范围的任务专用布尔参数接受字符串并错误省略阶段

涉及文件 [skills/goal-planning/scripts/planning-progress.mjs:33](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:33>)、[skills/goal-planning/scripts/planning-progress.mjs:67](</Users/silas/workspace/planloom/skills/goal-planning/scripts/planning-progress.mjs:67>)、[skills/goal-planning/references/multiple-goals.md:42](</Users/silas/workspace/planloom/skills/goal-planning/references/multiple-goals.md:42>)。

证据　只完成阶段 01 并请求进入阶段 09 时，taskOnly=false 正常拒绝并列出 02–08。相同输入传 taskOnly="false" 时成功输出 02–08 不适用。脚本要求 completed 中为整数，控制省略规则的 taskOnly 却按 JavaScript 真值处理。

建议　在任何阶段规则前校验 taskOnly 为布尔值，对非法字符串输出指向字段的诊断。增加一个 false 与字符串形式的 Expect Test，核对两者的不同失败原因。

