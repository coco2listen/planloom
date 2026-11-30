# local · AI 主观审查

每个小节对应一个独立盲审批次，保留原始评分、理由和全部发现。跨维度可能命中同一根因。附有复核说明的条目以复核结论为准，原始评分供对照。

## 01 · 跨模块架构（84/100，2 条）

维度 `cross_module_architecture`。

MCP 的工具组和传输层容易定位，本地命令也已有共享基础能力的清晰先例。所有权最难判断的两处是跨业务域的待审变更契约，以及安装和日常启停共同依赖的 launchd 作业识别逻辑。

整体接近 80 分所描述的“基础扎实但不均衡”，常规工具调用的依赖方向清楚，两个问题也都能局部修复。待审状态变更和 launchd 兼容性调整均需要跨入口核对，因此尚未达到 90 分所描述的仅有孤立轻微偏差。

### local-AI-01.01 · 多个业务域依赖 `rule-create.ts` 才能读取通用的待审变更契约

原始标识 `local/1/pending_change_contract_owned_by_rule_creation`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)、[local/src/mcp/pending-change.ts](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts>)、[local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)、[local/src/mcp/task.ts](</Users/silas/workspace/planloom/local/src/mcp/task.ts>)、[local/src/mcp/read-context.ts](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts>)。

证据

- `rule-create.ts:42` 起定义的状态、目标类型和响应结构包含 `GOAL`、`MILESTONE`、`TASK`、`RULE`。同一模块还导入 `registerWriteTool` 并注册 `create_rule`。
- `pending-change.ts` 的两个只读工具，以及 `goal-responses.ts`、`task.ts`，均从 `rule-create.ts` 取得响应结构。`read-context.ts:173` 则为历史响应重新枚举全部五种状态。新增状态需要同时找到这两处定义，否则同一状态可能在两个读取入口得到不同的校验结果。

建议　将通用的待审变更状态、目标类型和响应结构移入 `pending-change-response.ts`，让规则、目标、任务和查询模块直接引用它。历史查询复用同一个状态枚举，规则创建专用的响应扩展保留在 `rule-create.ts`。

### local-AI-01.02 · 安装器和服务 CLI 各自实现了同一个 launchd 作业识别协议

原始标识 `local/1/launchd_job_inspection_duplicated`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)、[local/src/planloom.ts](</Users/silas/workspace/planloom/local/src/planloom.ts>)。

证据

- `install-planloom.ts` 的 `checkStopped` 执行 `launchctl print`，识别 `Could not find service`，用正则读取 `state`、`pid`、`path`，再与手动和自动启动的 plist 路径比对。
- `planloom.ts` 的 `job()` 对同一命令和错误文本做判断，使用另一套字段解析函数读取相同字段，再比对两个 plist 路径。调整 launchd 输出兼容性或作业归属判断时，需要分别修改安装和日常启停入口。

建议　提取一个小型 launchd 作业检查函数，接收目标名称、允许的 plist 路径和超时，统一返回作业字段、作业缺失或状态未知。安装器继续负责端口检查和安装放行条件，服务 CLI 继续负责启停决策。

## 02 · 高层设计（82/100，2 条）

维度 `high_level_elegance`。

MCP 子系统的领域归属清晰，开发者可以从服务入口一路找到某个工具的定义和公共协议行为。本地管理侧的命令职责也容易辨认，但修改客户端注册格式或启动配置时，需要额外追踪同一契约分布在哪些位置。

整体接近 80 分的“扎实但不均衡”锚点。MCP 的分解可以作为新增能力的可靠范例，因此略高于该锚点；集成安装模块混合多种变更原因，而 launchd 配置已有可举例验证的判定差异，距离 90 分所要求的轻微边界模糊仍有差距。

### local-AI-02.01 · 客户端注册格式与安装事务共用一个实现模块，格式变更缺少明确归属

原始标识 `local/2/integration_registration_ownership`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- updateCodexRegistration 和 insertInlineRegistration 处理 TOML 语法，writeClaudeRegistration 处理 JSON；对应的读取、识别逻辑也在同一文件。
- 同一模块中的 IntegrationInstaller 还负责 Skill 收据、过期链接的归属核验、应用锁和项目锁。install 持锁调度各项操作并生成最终状态，这些职责与客户端配置序列化有独立的变更原因。

建议　把 Codex TOML 和 Claude JSON 的注册识别与改写函数按客户端成组移出，向 IntegrationInstaller 暴露读取注册状态和生成配置内容的窄接口。目录校验、加锁、原子写入和最终状态汇总继续由安装流程负责。

### local-AI-02.02 · 安装器和运行时分别定义 launchd 配置身份，导致同一文件得到不同判断

原始标识 `local/2/launchd_configuration_ownership`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)、[local/src/planloom.ts](</Users/silas/workspace/planloom/local/src/planloom.ts>)。

证据

- install-planloom.ts 的 plist 写出 WorkingDirectory 和 Java 命令。existingLoginConfiguration 核对工作目录和末尾的 server.jar，但没有检查首个命令是否为绝对路径。
- planloom.ts 的 launchConfiguration 核对首个命令是否为绝对路径和末尾的 server.jar，却不检查 WorkingDirectory。对于其余字段均正确、仅工作目录不同的登录配置，运行时可识别它，而安装器会报告 INSTALL_PATH_CONFLICT。

建议　为两个入口提取共同的 Planloom 作业身份判定，明确哪些字段用于确认归属。将升级兼容条件和运行时可执行性检查分别留在对应调用方，并以工作目录不同、Java 路径为相对路径的样例固定两种判断的预期结果。

**复核结论**　本条针对 plist 文件判型，local/1/launchd_job_inspection_duplicated 针对 live launchctl print 输出，两者并非同一代码路径。运行时绝对 Java 路径校验属于可执行性，安装器对工作目录的校验用于判断是否可覆盖，逻辑差异可包含刻意的准入差别。若归并为同一 launchd 配置和作业归属主题，应保留这两个不同的证据面，避免直接推断用户配置会被错误覆盖。

复核位置 [local/src/install-planloom.ts:76](</Users/silas/workspace/planloom/local/src/install-planloom.ts:76>)、[local/src/install-planloom.ts:106](</Users/silas/workspace/planloom/local/src/install-planloom.ts:106>)、[local/src/planloom.ts:82](</Users/silas/workspace/planloom/local/src/planloom.ts:82>)、[local/src/planloom.ts:98](</Users/silas/workspace/planloom/local/src/planloom.ts:98>)。

## 03 · 约定一致性（92/100，1 条）

维度 `convention_outlier`。

MCP 工具的文件名和注册入口可预测，评估脚本也沿用相同的运行隔离方式。最明显的例外是待处理变更的契约归属，文件名低估了该定义影响的领域范围。

整体符合 90 分档的特征：从一个领域转到相邻领域，大部分已知约定都能直接沿用。共享响应的位置会给维护者造成一次具体的查找障碍，但各调用方仍复用同一份定义，因此扣分集中在可发现性。

### local-AI-03.01 · 跨领域的待处理变更契约藏在规则创建模块中

原始标识 `local/3/pending_change_contract_in_rule_create`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [local/src/mcp/pending-change.ts](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts>)、[local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)、[local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)、[local/src/mcp/task.ts](</Users/silas/workspace/planloom/local/src/mcp/task.ts>)、[local/src/mcp/rule.ts](</Users/silas/workspace/planloom/local/src/mcp/rule.ts>)。

证据

- `rule-create.ts:42` 起定义状态、目标类型和响应结构，`changeType` 同时包含 `MILESTONE_POSTPONE`、`TASK_ATTRIBUTION_CORRECTION` 和 `RULE_CREATE`。
- `pending-change.ts` 的列表和详情工具都使用这份契约，`goal-responses.ts` 还用它派生目标、里程碑和路线变更响应。

建议　将共享待处理变更契约及其所需的预览定义移到已有的 `pending-change.ts`，让任务、目标和规则模块直接从那里导入。调整依赖时检查预览定义引用的规则类型，避免形成循环导入，并保留现有响应校验。

**复核结论**　两条都指出通用 Pending Change 工具输出契约位于 rule-create.ts，导致 goal、task 和专用的只读查询反向引用规则创建模块。同一根因只计一项。 关联 `local/1/pending_change_contract_owned_by_rule_creation`。

复核位置 [local/src/mcp/rule-create.ts:42](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts:42>)、[local/src/mcp/read-context.ts:173](</Users/silas/workspace/planloom/local/src/mcp/read-context.ts:173>)。

## 04 · 错误处理一致性（80/100，4 条）

维度 `error_consistency`。

开发者通常可以预测 MCP 业务错误和未确认写入如何返回，CLI 的服务状态探测也保留了证据不足时的独立状态。较难预测的是调用方取消和本地安装 I/O 失败：相同的取消操作可能越过不同的错误边界，而安装诊断有时会指向错误的操作阶段。

整体接近 80 分的“稳健但不均衡”锚点。共享工具边界、受约束的重试和二次状态探测使常规故障可追踪，但读取取消可能显示为服务故障，安装失败也可能得到与现场不符的恢复提示，这些差异会实际影响调用方判断。

### local-AI-04.01 · 同一 MCP 读取请求在发送前取消会抛出取消原因，在传输中取消却会返回服务故障。

原始标识 `local/4/read_abort_becomes_service_failure`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/src/mcp/http.ts](</Users/silas/workspace/planloom/local/src/mcp/http.ts>)、[local/src/mcp/tools.ts](</Users/silas/workspace/planloom/local/src/mcp/tools.ts>)。

证据

- sendPlanloom 在发送前调用 request.signal?.throwIfAborted()，但 fetch 的 catch 在原因不是 ECONNREFUSED 时一律抛出 uncertain()。读取成功响应正文时被取消，同样会进入 uncertain()。
- registerReadTool 使用默认不重试的 requestPlanloom。传输中的取消因此被 registerPlanloomTool 转为带 SERVICE_UNAVAILABLE 的工具结果，发送前的取消则原样抛出。

建议　在 fetch 和响应正文的 catch 中先调用 request.signal?.throwIfAborted()，再分类传输故障。这样调用方取消保留原始原因，内部超时仍走现有路径。覆盖发送前、等待响应和读取正文三个取消时机。

**复核结论**　仅重分类用户对只读 MCP 工具的显式取消，避免将增加传播 throwIfAborted 的建议机械套用于写入请求，因为 HTTP 带幂等键的写入不确定态、读回和重试路径自有约定。内部超时也保留当前语义。

复核位置 [local/src/mcp/tools.ts:49](</Users/silas/workspace/planloom/local/src/mcp/tools.ts:49>)、[local/src/mcp/http.ts:125](</Users/silas/workspace/planloom/local/src/mcp/http.ts:125>)、[local/src/mcp/http.ts:145](</Users/silas/workspace/planloom/local/src/mcp/http.ts:145>)、[local/src/mcp/http.ts:177](</Users/silas/workspace/planloom/local/src/mcp/http.ts:177>)。

### local-AI-04.02 · 发行清单缺失时，无法检查版本标记也会触发旧版发行包的兼容路径。

原始标识 `local/4/release_probe_hides_io_failure`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- 第 99–104 行的 isFile 对任何 statSync 异常都返回 false。第 514–521 行的 #releaseManifest 在清单不存在时用它检查 integration-release.js，返回 false 就接受无清单布局。
- 因此，标记路径的符号链接循环等检查错误与标记确实缺失产生同一结果。#skillRelease 随后可以在没有发行清单摘要比对的情况下继续。相邻的 readOptionalFile 已经只对 ENOENT 返回缺失。

建议　在版本标记探测处使用 statSync(path, { throwIfNoEntry: false })?.isFile()，让无法完成检查的错误传播到现有验证失败边界。保留标记确实不存在时的旧版兼容行为。

**复核结论**　只核实了 guard 把读取/系统错误与真正缺失混同，有可能错入存量兼容分支。作用域是已有本机安装目录的幂等校验。没有已观察到越权、数据损坏或攻击复现。

复核位置 [local/src/planloom-integrations.ts:99](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:99>)、[local/src/planloom-integrations.ts:514](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:514>)、[local/src/planloom-integrations.ts:529](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:529>)。

### local-AI-04.03 · Skill 链接创建后，回执持久化失败会被报告为无法核对发行包或已安装文件。

原始标识 `local/4/skill_receipt_write_reported_as_verification`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- #installSkills 第 918–938 行将链接操作失败记录为执行失败，但第 940 行创建回执路径并调用 saveRecord 时仍处于外层 try 中。第 948–949 行把这里的权限、磁盘写入及原子替换错误全部映射为 VERIFICATION_FAILED。
- 回执保存发生在 symlinkSync 之后。调用方可能已看到新链接，却只收到检查发行包的提示，无法判断失败的是安装记录写入。

建议　在回执路径创建和 saveRecord 周围单独处理写入错误，返回现有 EXECUTION_FAILED，并注明链接可能已创建、回执未能保存。将 VERIFICATION_FAILED 留给发行包、回执和链接状态的读取核验。

### local-AI-04.04 · 创建 CLI 快捷入口遇到权限或磁盘错误时，安装器仍提示已保留原有入口。

原始标识 `local/4/cli_link_failure_reported_as_existing_entry`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)。

证据

- ensureLink 对已有不匹配入口显式产生 INSTALL_PATH_CONFLICT，但它调用的 lstatSync、readlinkSync 和 symlinkSync 也会抛出文件系统错误。
- 第 198–202 行对所有异常输出同一句“保留已有的命令行入口”。例如 ~/.local/bin 已存在但不可写且入口尚不存在时，symlinkSync 可以失败，此时没有可保留的入口。

建议　区分已确认的入口冲突与检查或创建失败。后者提示未能建立快捷入口，附上文件系统错误码和已有的直接运行路径，同时保留快捷入口失败不撤销主安装的行为。

## 05 · 命名质量（91/100，2 条）

维度 `naming_quality`。

新成员可以从注册入口和响应类型的名字读出涉及的实体与操作，文件名也沿用相同的业务词汇。最容易读错的地方是写入边界：一处需要打开实现才能确定谁包装响应，另一处需要沿调用链才能确定何时写盘。

业务模块之间的命名足够一致，整体符合 90 分附近的表现，高于 80 分所描述的经常性阅读阻力。共享选项的歧义会在任务、规则和目标工具中反复出现，因此距离 100 分所要求的可直接从名称预测行为仍有差距。

### local-AI-05.01 · outcome: "wrapped" 让调用者难以判断谁负责包装写入结果

原始标识 `local/5/wrapped_outcome_hides_envelope_owner`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/mcp/write.ts](</Users/silas/workspace/planloom/local/src/mcp/write.ts>)、[local/src/mcp/task.ts](</Users/silas/workspace/planloom/local/src/mcp/task.ts>)、[local/src/mcp/rule.ts](</Users/silas/workspace/planloom/local/src/mcp/rule.ts>)、[local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)、[local/src/mcp/goal-tools.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts>)。

证据

- writePlanloom 在 outcome === "wrapped" 时直接返回服务端 data，默认分支才创建带 outcome 的对象。
- task.ts:186 和 rule.ts:63 等调用点只写 outcome: "wrapped"，单看注册代码无法判断此选项描述输入响应的形状还是要求适配器执行的操作。

建议　将选项及对应参数改为 responseMode?: "passthrough"，同步更新注册调用点。这样调用者能直接看出启用该选项后会原样返回服务端响应。

### local-AI-05.02 · writeClaudeRegistration 的名字暗示已写盘，实际仅返回配置字节

原始标识 `local/5/write_claude_registration_only_builds_content`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- 第 325 行的函数接收 previous 和 entry，成功路径返回 Buffer。第 822 行的调用者接收该 Buffer，第 828 行才把它交给 saveAtomically。

建议　将函数及其调用点改名为 buildClaudeRegistrationContent，使读者能从名称区分内容生成与后续写盘。

## 06 · 抽象适切性（91/100，2 条）

维度 `abstraction_fitness`。

开发者可以在各工具模块直接看到输入约束、请求路径和响应模式，同时复用 MCP 注册层对协议细节的处理。追踪待审批变更的定义需要跨入规则创建模块，安装器的一处状态类型也要求调用方补足判断。

整体符合 90 分档。读写注册层和客户端配置检查都减少了调用方需要掌握的细节，两项缺陷分别影响共享契约的查找和一个安装分支的类型收窄，尚未形成 80 分档所描述的反复穿越低价值层级的负担。

### local-AI-06.01 · 跨功能的待审批变更契约由规则创建模块持有

原始标识 `local/6/pending_change_contract_in_rule_creation`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)、[local/src/mcp/pending-change.ts](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts>)、[local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)、[local/src/mcp/task.ts](</Users/silas/workspace/planloom/local/src/mcp/task.ts>)、[local/src/mcp/rule.ts](</Users/silas/workspace/planloom/local/src/mcp/rule.ts>)。

证据

- src/mcp/rule-create.ts:42 起定义 pendingChangeStatus、pendingChangeTargetType 和 pendingChangeResponse。目标类型同时覆盖 GOAL、MILESTONE、TASK 和 RULE。
- src/mcp/pending-change.ts:3 从规则创建模块导入这三项定义。src/mcp/goal-responses.ts:179 起还以同一响应模式派生目标暂停、恢复和取消等契约。

建议　将三个共享定义及其必需的基础模式移入独立的 pending-change-schema.ts，让查询、目标、任务和规则模块直接导入。规则创建专用的请求与响应派生模式仍由 rule-create.ts 持有。

**复核结论**　同一个状态集合、目标类型和输出模式被归属到规则创建模块，读查询和目标动作被迫跨模块依赖，没有新增独立缺陷。 关联 `local/1/pending_change_contract_owned_by_rule_creation`。

复核位置 [local/src/mcp/rule-create.ts:42](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts:42>)、[local/src/mcp/pending-change.ts:3](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts:3>)、[local/src/mcp/goal-responses.ts:179](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts:179>)。

### local-AI-06.02 · Program 类型允许 AVAILABLE 状态缺少可执行路径

原始标识 `local/6/program_status_loses_path_invariant`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- 第 55 行将 programPath 定义为可选。第 94 行的 getProgram 只在路径未提供时返回 NOT_INSTALLED，返回 AVAILABLE 或 PATH_INVALID 时均附带路径。
- 第 759 行的 #installMcp 在判断 AVAILABLE 后仍需检查 programPath，第 783 行才将该路径传给 #writeClaude。

建议　把 Program 改为以 program 为判别字段的联合类型。让 AVAILABLE 和 PATH_INVALID 携带必填的 programPath，NOT_INSTALLED 只携带状态，随后将安装入口的判断简化为状态检查。

**复核结论**　类型确实表达不出 AVAILABLE 必有路径。已核对 getProgram 对 AVAILABLE 和 PATH_INVALID 均填路径，安装器也检查必填路径，目前未发现能正常产生矛盾状态的分支。建议只调整内部类型，保留现有 JSON 状态形状。

复核位置 [local/src/planloom-integrations.ts:55](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:55>)、[local/src/planloom-integrations.ts:94](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:94>)、[local/src/planloom-integrations.ts:759](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:759>)、[local/src/planloom-integrations.ts:783](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:783>)。

## 07 · 依赖健康（95/100，0 条）

维度 `dependency_health`。

五个直接生产依赖都能追溯到具体需求，协议处理、校验和 HTTP 传输各有一致的实现方式。依赖选择最集中的地方是安装器，主要原因是它需要在已有配置中精确修改一项，同时保留用户的其他内容。

直接依赖用途明确，生产模块的静态导入方向清晰，整体优于 90 分所描述的轻微重叠状态。单个 JSON 编辑路径使用了能力更广的 YAML 库，加上快照不足以核实锁文件中的传递版本，因此没有足够依据评为满分。

## 08 · 局部实现（89/100，1 条）

维度 `low_level_elegance`。

常用筛选约束、原子写入和旧收据兼容都有明确的局部边界，开发者通常可以就地理解分支的目的。阅读客户端安装流程时负担更高，尤其需要区分暂存命令成功、项目配置写入和安装结果读回三个事件。

相对于 80 分所代表的扎实但不均衡，所检查的底层操作有更稳定的控制流，旧收据兼容也没有让新旧路径贯穿整个函数。距离 100 分的示范水平仍有具体差距：安装结果依赖一个只能通过追踪生产端提前返回路径才能解释的布尔值。

### local-AI-08.01 · `#installMcp` 的 `written` 混合表达暂存命令成功和项目写入进度

原始标识 `local/8/mcp_write_signal_ambiguity`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- `#writeClaude` 在 `#callClaude` 返回后立即根据 `result.status === 0` 构造 `outcome.written`。暂存配置缺失或注册校验未通过时，它在 `saveAtomically` 之前返回同一个 `outcome`。
- `#installMcp` 将这个值赋给 `written`，与 `#writeCodex` 的返回值共用同一个分支。安装状态读回后，`if (written)` 决定是否报告 `UNCONFIRMED`。

建议　保留现有读回顺序和公开结果，把两个布尔变量换成一个描述当前判定依据的内部结果，例如 `reported_success`、`timed_out`、`failed`。在各客户端分支直接产生该结果，让 `UNCONFIRMED` 明确对应操作报告成功但读回未确认的情况。

**复核结论**　Claude CLI 的缓存暂存结果可在真实项目写入之前回传 written=true，可能让执行或生成失败被误分类 UNCONFIRMED。写后以实际项目读回为准的路径应保留。原流程先检查所有权，确认其余字段并原子替换，应保持 ADR 0009 对本机项目级配置的保护；此单独发现并不证明覆盖或数据损坏。

复核位置 [local/src/planloom-integrations.ts:783](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:783>)、[local/src/planloom-integrations.ts:788](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:788>)、[local/src/planloom-integrations.ts:817](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:817>)、[local/src/planloom-integrations.ts:828](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:828>)、[docs/adr/0009-skill-and-mcp-distribution.md:28](</Users/silas/workspace/planloom/docs/adr/0009-skill-and-mcp-distribution.md:28>)。

## 09 · 模块协作（83/100，2 条）

维度 `mid_level_elegance`。

沿着一个读取工具从注册追到 HTTP 响应，输入、校验和错误交接都很清楚。写入恢复同样有明确的责任边界，但审核链接的位置和启动配置的有效性仍取决于经过哪个入口。

整体接近 80 分的“扎实但不均衡”：公共适配层承担了大多数协议细节，开发者通常可以照着相邻工具扩展。两处偏差直接影响调用方取值或 CLI 能否采用安装配置，使集成方仍需对照两条实现，距离 90 分所要求的可预测性尚有差距。

### local-AI-09.01 · 同属待审核结果，目标暂停和路线变更却把审核链接放在不同层级

原始标识 `local/9/pending_review_path_depends_on_wire_shape`。置信度 `high`。复核分类 **维护性建议**。

涉及文件 [local/src/mcp/write.ts](</Users/silas/workspace/planloom/local/src/mcp/write.ts>)、[local/src/mcp/goal-tools.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts>)、[local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)。

证据

- `goal-tools.ts` 为目标暂停等操作声明 `pendingOutcome(schema)` 和 `outcome: "wrapped"`。`writePlanloom` 对这条路径直接返回 `data`；该 schema 只要求 `pendingChange.webPath`，不保证顶层有 `webPath`。
- 同文件的路线变更和阶段切换声明裸提案 schema。`writePlanloom` 对其 202 响应构造 `{ outcome: "PENDING_CHANGE", pendingChange: data, webPath: proposal.data.webPath }`。调用方即便已经判断 `outcome`，仍需知道具体工具的适配方式才能信赖顶层链接。

建议　在 `writePlanloom` 中为两种已验证的 202 响应选出 `pendingChange`，统一从它生成顶层 `webPath`，保留原有字段和已应用结果。用目标暂停和路线变更各验证一次，使相同的 MCP 读取方式适用于两者。

**复核结论**　裸提议和 WriteOutcomeVO 适配结果的顶层 webPath 不统一确实增加调用者分支，但已批准 API 草案 Q27 允许这两类响应且 webPath 必需位置是 PendingChangeVO。正式 goal-planning 流程明确要求写工具返回待确认之后再次调用 get_pending_change 核对状态和链接。不能认定现有业务契约或正常规划流程丢失审核链接。

复核位置 [local/src/mcp/write.ts:27](</Users/silas/workspace/planloom/local/src/mcp/write.ts:27>)、[local/src/mcp/goal-tools.ts:115](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts:115>)、[.scratch/planloom-clarify/issues/15-api-draft.md:242](</Users/silas/workspace/planloom/.scratch/planloom-clarify/issues/15-api-draft.md:242>)、[skills/goal-planning/references/planloom.md:53](</Users/silas/workspace/planloom/skills/goal-planning/references/planloom.md:53>)。

### local-AI-09.02 · 安装器认可的登录启动配置可能被 CLI 拒绝，CLI 也可能采用安装器判为冲突的配置

原始标识 `local/9/launch_plist_validation_diverges`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)、[local/src/planloom.ts](</Users/silas/workspace/planloom/local/src/planloom.ts>)。

证据

- 安装器的 `existingLoginConfiguration` 校验 `WorkingDirectory === app` 和参数末项为 `server.jar`，但不校验首项 Java 路径。其余字段正确时，相对 Java 路径可以通过这一步。
- CLI 的 `launchConfiguration` 要求参数首项为绝对路径，却没有校验 `WorkingDirectory`。因此，仅改变 Java 路径或工作目录，就能让两个入口对同一份自动启动 plist 得出相反结论。

建议　提取一个针对已解析 plist 的校验函数，显式传入预期标签、应用目录和自动启动状态，统一检查工作目录、Java 绝对路径和 JAR 路径。安装器和 CLI 继续分别负责读取文件及呈现错误。

**复核结论**　两条引用相同的 existingLoginConfiguration 与 launchConfiguration 校验差异。保留 Java 路径与工作目录两个例子，并区分安装器写前归属核验与运行时可执行性，未发现错误启动或覆盖的实例。 关联 `local/2/launchd_configuration_ownership`。

复核位置 [local/src/install-planloom.ts:106](</Users/silas/workspace/planloom/local/src/install-planloom.ts:106>)、[local/src/planloom.ts:98](</Users/silas/workspace/planloom/local/src/planloom.ts:98>)。

## 10 · 测试策略（82/100，3 条）

维度 `test_strategy`。

开发者修改 MCP 传输、写入重试或跨进程安装时，有通过真实入口和可观察副作用编写的测试保护关键契约。薄弱处集中在结果判定和失败诊断：安装响应的无关字段会扩大快照差异，launchd 探针也可能把环境准备失败呈现为产品行为变化。

真实进程、协议客户端和故障注入使整体略高于 80 分的“扎实但不均衡”锚点。距离 90 分仍有差距，因为宽快照覆盖一整组安装场景，两个探针控制流问题又降低了关键生命周期测试失败时的可信度。

### local-AI-10.01 · 目录校验测试将完整状态报告纳入快照，扩大了契约无关改动的影响

原始标识 `local/10/installation_reports_as_wide_snapshots`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/test/planloom-integrations.test.mjs](</Users/silas/workspace/planloom/local/test/planloom-integrations.test.mjs>)、[local/test/__snapshots__/planloom-integrations.test.mjs.snap](</Users/silas/workspace/planloom/local/test/__snapshots__/planloom-integrations.test.mjs.snap>)。

证据

- 第 77 行起的目录校验用例对九种路径调用 status，将每个路径和完整调用结果一起传给 f.snapshot(results)。共用辅助函数仅归一化沙箱路径和 checkedAt；同文件安装测试生成的外部快照共 1250 行。
- 测试关注目录拒绝原因和别名解析，但 status 报告中其他客户端字段的变化也会改变预期结果。

建议　将九种路径改为表驱动断言，每行只比较退出状态、预期拒绝原因或解析后的项目路径。公开输出格式可保留一份代表性快照。

**复核结论**　可缩小目录行为用例的快照投影，保留完整安装状态例覆盖产品契约与原有 Expect Test。项目禁止以逐值或谓词断言替换快照。

复核位置 [local/test/planloom-integrations.test.mjs:77](</Users/silas/workspace/planloom/local/test/planloom-integrations.test.mjs:77>)、[AGENTS.md](</Users/silas/workspace/planloom/AGENTS.md>)。

### local-AI-10.02 · launchd 作业已消失时，清理代码可能覆盖原始异常或丢弃探测结果

原始标识 `local/10/launchd_cleanup_masks_probe_failure`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/test/planloom-cli-launchd.test.mjs](</Users/silas/workspace/planloom/local/test/planloom-cli-launchd.test.mjs>)。

证据

- runProbe 在 finally 中无条件调用 launchctl('print', target)。该辅助函数使用 execFileSync，目标不存在时会抛错。例如 bootstrap 未成功时，清理阶段的 print 异常会取代最初的 bootstrap 异常。

建议　清理查询使用可检查退出状态的调用，允许本次作业不存在。查询成功后保留现有的配置路径归属检查，再终止和卸载作业。

### local-AI-10.03 · 健康探测超时后仍采集身份不符和停止超时场景的结果

原始标识 `local/10/launchd_probe_continues_without_readiness`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/test/planloom-cli-launchd.test.mjs](</Users/silas/workspace/planloom/local/test/planloom-cli-launchd.test.mjs>)。

证据

- bootstrap 和 kickstart 后，runProbe 最多轮询 50 次，每次失败后等待 100 毫秒。循环正常耗尽与健康检查成功都会进入相同的 status、stop 调用，因此快照差异无法区分服务尚未就绪和待测行为退化。

建议　记录健康检查是否成功。耗尽重试时抛出带探针名称的就绪错误，只有观察到服务响应后才采集 status 和 stop 结果。

## 11 · API 接口一致性（81/100，3 条）

维度 `api_surface_coherence`。

多数 MCP 工具使用具名参数、统一的对象 ID 和明确的版本字段。调用方可以从一个任务状态操作推断其余操作的用法，但在编写通用写入处理器、翻阅任务历史或根据工具 schema 构造规则查询时，仍需要了解各端点的例外。

整体接近 80 分的「扎实但不均衡」锚点。输入和错误处理具有可复用的约定，足以支撑常见调用；相同写入结果跨工具出现不同形状，加上无法消费的游标，使问题超出了 90 分锚点所指的轻微差异。

### local-AI-11.01 · 相同的写入结果标签要求调用方按工具名选择载荷路径

原始标识 `local/11/write_outcome_payload_shape`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [local/src/mcp/write.ts](</Users/silas/workspace/planloom/local/src/mcp/write.ts>)、[local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)、[local/src/mcp/rule.ts](</Users/silas/workspace/planloom/local/src/mcp/rule.ts>)、[local/src/mcp/goal-tools.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts>)。

证据

- `update_rule_text` 通过默认分支返回 `{ outcome: 'APPLIED', data }`，而 `create_rule` 的 201 分支通过 `outcome: 'wrapped'` 直接返回 `{ outcome: 'APPLIED', rule }`。同一个规则对象需要从两个不同字段读取。
- 目标路线变更的 202 默认分支保证顶层 `webPath` 存在。目标状态变更的 202 分支直接透传 `pendingOutcome(schema)`，其契约只保证 `pendingChange` 内的审核路径。仿照路线变更读取顶层路径的客户端无法依赖该字段。

建议　在 `writePlanloom` 的 MCP 边界统一提供 `APPLIED.data` 和 `PENDING_CHANGE.pendingChange.webPath`。兼容期保留已有的 `rule`、`milestone` 和顶层 `webPath` 字段，并用创建规则、更新规则和两种目标提案验证同一个结果读取器。

**复核结论**　规则创建和更新的成功数据字段确有不同，这部分保留为工具 API 一致性问题。关于顶层 webPath 的证据已在 local/9/pending_review_path_depends_on_wire_shape 覆盖，且批准的 Q27 要求的是待确认变更中的路径。

复核位置 [local/src/mcp/rule.ts:52](</Users/silas/workspace/planloom/local/src/mcp/rule.ts:52>)、[local/src/mcp/rule-create.ts:121](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts:121>)、[local/src/mcp/write.ts:27](</Users/silas/workspace/planloom/local/src/mcp/write.ts:27>)、[.scratch/planloom-clarify/issues/15-api-draft.md:242](</Users/silas/workspace/planloom/.scratch/planloom-clarify/issues/15-api-draft.md:242>)。

### local-AI-11.02 · 任务详情返回 `executionHistoryNextCursor`，MCP 调用方无法用它读取下一页

原始标识 `local/11/task_history_cursor_without_consumer`。置信度 `high`。复核分类 **符合既有设计，调用说明可改进**。

涉及文件 [local/src/mcp/task.ts](</Users/silas/workspace/planloom/local/src/mcp/task.ts>)、[local/src/mcp/pending-change.ts](</Users/silas/workspace/planloom/local/src/mcp/pending-change.ts>)、[local/src/mcp/plan.ts](</Users/silas/workspace/planloom/local/src/mcp/plan.ts>)。

证据

- `taskDetail` 同时返回 `recentExecutionDays` 和 `executionHistoryNextCursor`。`get_task_detail` 的严格输入 schema 只接受 `taskId`，请求也只构造 `/api/tasks/${taskId}`。
- `list_pending_changes` 和 `list_draft_revisions` 都允许将上一页的 `nextCursor` 作为 `before` 传回。任务工具没有消费执行历史游标的对应操作，非空游标也无法推进读取。

建议　如果 MCP 支持完整历史，暴露与服务端分页契约对应的读取入口，并在 `get_task_detail` 描述中指明工具和参数。如果该工具只提供近期摘要，则从 MCP 结果中省略该游标，并说明可读取的历史范围。

**复核结论**　任务执行历史分页明确由已评审 OpenAPI 和 TaskController 声明 Web-only，当前 MCP 工具权限范围按批准设计执行。MCP 回执暴露游标却没有给出用途可作为纯契约易读性意见；不要将其修复为新增 MCP 工具、添加 @McpTool 或扩大权限。若确需 MCP 分页，先由用户确认新的业务和权限范围。

复核位置 [local/src/mcp/task.ts:64](</Users/silas/workspace/planloom/local/src/mcp/task.ts:64>)、[local/src/mcp/task.ts:113](</Users/silas/workspace/planloom/local/src/mcp/task.ts:113>)、[server/src/main/java/com/planloom/task/controller/TaskController.java:182](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java:182>)、[docs/contracts/openapi.yaml:6947](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:6947>)。

### local-AI-11.03 · `list_rules` 接受其工具说明声明无效的过滤条件组合

原始标识 `local/11/rule_list_filter_modes`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/src/mcp/rule.ts](</Users/silas/workspace/planloom/local/src/mcp/rule.ts>)。

证据

- `list_rules` 声明 `includeDisabled` 只能在未提供 `date` 时使用，`goalIds` 只能在提供 `date` 时使用。三个字段却都独立可选，`request` 直接把通过校验的参数传给 `queryPath`。
- 调用方只传 `goalIds` 即可通过工具层校验。带 `date` 的调用显式传入文档默认值 `includeDisabled: false` 也能通过，尽管该字段在此模式下被声明为不可用。

建议　保留现有工具名，为输入 schema 增加两条跨字段约束，并在工具发现所用的 JSON Schema 中表达相同条件。让两种合法调用继续通过，对冲突字段在工具边界给出具体错误。

**复核结论**　无效组合通过 MCP 输入模式，随后由 RuleController 按已批准的 400 规则拒绝。工具层早校验可减少一次请求和改善错误说明；后端现有拒绝本身正确，不能写作无效输入变成了成功业务操作。

复核位置 [local/src/mcp/rule.ts:40](</Users/silas/workspace/planloom/local/src/mcp/rule.ts:40>)、[server/src/main/java/com/planloom/rule/controller/RuleController.java:69](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/rule/controller/RuleController.java:69>)、[docs/contracts/openapi.yaml:9326](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:9326>)。

## 12 · 授权一致性（94/100，1 条）

维度 `authorization_consistency`。

开发者可以从普通读取、写入和定制读取工具追踪到同一个鉴权入口。提案查询和 Web 审批的分工也一致，主要薄弱点在于只读工具声明缺少 HTTP 方法约束。

共享传输层和重试时的身份核对使本仓库的 MCP 客户端达到 90 分档以上。现有调用与只读声明一致，但新增工具仍可能在类型检查通过的情况下违反这一声明，因此未达到 100 分档。

### local-AI-12.01 · 只读工具注册契约允许写入请求，与对 MCP 客户端声明的只读标记冲突。

原始标识 `local/12/readonly_tool_accepts_mutating_method`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/src/mcp/tools.ts](</Users/silas/workspace/planloom/local/src/mcp/tools.ts>)、[local/src/mcp/http.ts](</Users/silas/workspace/planloom/local/src/mcp/http.ts>)、[local/src/mcp/write.ts](</Users/silas/workspace/planloom/local/src/mcp/write.ts>)。

证据

- `registerReadTool` 将工具标记为只读，并把 `options.request(args)` 的结果直接传给 `requestPlanloom`。该返回类型接受 `POST`、`PUT`、`PATCH` 和 `DELETE`。
- 对应的写入注册入口已用 `WriteRequest` 限制 HTTP 方法。只读入口缺少对称约束，因此未来的注册错误可以通过类型检查。

建议　在 `registerReadTool` 的请求返回类型上添加 `& { method?: "GET" }`，保留省略方法时默认使用 GET 的现有行为。

**复核结论**　类型允许未来错误配置且注解不会静态验证路由方法；当前 registerReadTool 的已注册调用按默认 GET 发送，请求与服务端显式渠道/工具权限继续独立校验。描述为适配器类型约束缺口，避免现有越权或攻击已发生的结论。只读注册收窄 HTTP method 即可，不应调整服务端权限授权范围。

复核位置 [local/src/mcp/tools.ts:43](</Users/silas/workspace/planloom/local/src/mcp/tools.ts:43>)、[local/src/mcp/http.ts:142](</Users/silas/workspace/planloom/local/src/mcp/http.ts:142>)、[local/src/mcp/write.ts:11](</Users/silas/workspace/planloom/local/src/mcp/write.ts:11>)、[server/src/main/java/com/planloom/config/SecurityConfig.java:220](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/SecurityConfig.java:220>)。

## 13 · 机械生成式冗余（94/100，1 条）

维度 `ai_generated_debt`。

工具注册把协议细节集中在一处，任务状态变更也能从操作名和说明直接读懂。集成代码的注释解释了难以从实现推断的外部约束。最明显的重复集中在两个筛选辅助函数。

整体优于 90 分锚点所描述的“基本清晰、局部有样板”：所查的注册层有具体职责，较长的集成模块也有能指导维护的注释。筛选校验仍有三份需要同步理解的实现，因此距离 100 分的示范水平有小幅差距。

### local-AI-13.01 · 任务和目标筛选重复实现了共享的字符串数组唯一性校验。

原始标识 `local/13/duplicated_unique_filter_validation`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/mcp/task.ts](</Users/silas/workspace/planloom/local/src/mcp/task.ts>)、[local/src/mcp/goal-tools.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-tools.ts>)、[local/src/mcp/schemas.ts](</Users/silas/workspace/planloom/local/src/mcp/schemas.ts>)。

证据

- `task.ts:83` 的 `uniqueFilter` 和 `goal-tools.ts:118` 的 `uniqueFilters` 都用 `Set.size` 对比数组长度，再设置 `uniqueItems: true`。`schemas.ts:10` 的 `uniqueStrings` 已封装这两步。
- 两个局部函数的调用点均传入字符串或枚举模式。它们共同附加 `.min(1)` 和 `.optional()`，但重复值错误文案略有差异。

建议　在 `schemas.ts` 中保留一个供任务和目标共用的 `uniqueFilter(item)`，实现为 `uniqueStrings(z.array(item).min(1)).optional()`，并删除两个局部版本。若目标工具的现有错误文案属于调用契约，可让 `uniqueStrings` 接受可选消息以保留它。

## 14 · 迁移完整性（92/100，1 条）

维度 `incomplete_migration`。

开发者可以在明确的边界处理旧版服务响应和历史安装记录，两处兼容逻辑各有具体用途。发现的迁移残留集中在技能状态查询的失败路径，旧版数量假设仍会进入调用方看到的结果。

整体符合 90 分档的特征：正常调用路径清晰，旧作息契约也有明确的升级提示。技能数量的回退值会造成可观察的误报，使这项迁移尚未达到所有旧行为均有明确依据的 100 分标准。

### local-AI-14.01 · 读取技能发布清单失败时，状态接口仍报告预期有两个技能

原始标识 `local/14/legacy_skill_count_on_release_failure`。置信度 `high`。复核分类 **既有回退设计，需注明适用条件**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)、[local/src/integration-release.ts](</Users/silas/workspace/planloom/local/src/integration-release.ts>)。

证据

- `releaseSkills` 根据发布目录生成技能集合。`#skillStatus` 成功读取集合后使用 `Object.keys(skills).length`，因此数量取决于发布内容。
- `legacySkillCount` 固定为 2。`#skillStatus` 在读取发布信息前以它初始化 `expectedCount`，读取失败后将该值传给 `skillStatus`。结果虽然标为 `UNKNOWN`，仍含有具体的 `expectedCount: 2`。

建议　移除 `legacySkillCount`。让状态契约在发布数量尚未读取时用 `null` 表示未知，并保留读取成功后得到的实际数量，即使后续链接检查失败。增加一个三技能发布包的状态用例，分别覆盖清单读取失败和读取成功后检查失败。

**复核结论**　当前发行确有两个主 Skill，服务端同样以 EXPECTED_SKILLS=2 补全不可用状态。预期数是非空正整数的现有契约，前端在 installedCount=null 时直接显示无法确认。未来发行规模变化时需要同步校验 fallback，当前无证据说明用户看到错误计数。建议写作未来维护限制，保留当前 UNKNOWN 契约。

复核位置 [local/src/planloom-integrations.ts:580](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:580>)、[server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:78](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:78>)、[server/src/main/java/com/planloom/integration/model/vo/SkillIntegrationStatusVO.java:24](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/integration/model/vo/SkillIntegrationStatusVO.java:24>)、[web/src/features/integration/components/IntegrationPanel.tsx:576](</Users/silas/workspace/planloom/web/src/features/integration/components/IntegrationPanel.tsx:576>)、[docs/adr/0009-skill-and-mcp-distribution.md:34](</Users/silas/workspace/planloom/docs/adr/0009-skill-and-mcp-distribution.md:34>)。

## 15 · 包与目录组织（84/100，1 条）

维度 `package_organization`。

生产入口、MCP 实现和具体工作流场景都有清晰的定位线索。主要导航成本集中在评估顶层，通用运行设施和单个工作流的契约共用一个目录。

整体处于结构良好、局部需要整理的区间。38 个顶层评估文件中存在可由真实导入验证的归属问题，限制了评分；生产侧的单向依赖和场景目录的内聚性使这一判断局限于评估子系统。

### local-AI-15.01 · `evals/` 将共享运行设施和工作流专属契约放在同一层，拆散了场景与契约。

原始标识 `local/15/evals_root_mixes_harness_and_workflow_ownership`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/evals/run.ts](</Users/silas/workspace/planloom/local/evals/run.ts>)、[local/evals/codex.ts](</Users/silas/workspace/planloom/local/evals/codex.ts>)、[local/evals/instance.ts](</Users/silas/workspace/planloom/local/evals/instance.ts>)、[local/evals/goal-workflow-cases.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow-cases.ts>)、[local/evals/scenarios/goal-workflow/create-authorized.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-authorized.ts>)。

证据

- `run.ts` 编排评估并确定输出目录，`codex.ts` 启动子进程，`instance.ts` 管理隔离实例。这些文件服务于运行设施。与它们并列的 `goal-workflow-cases.ts` 却定义了场景专属的 `WorkflowCase`，由场景通过 `../../goal-workflow-cases.ts` 引入。

建议　第一步，用 `rg -n 'goal-workflow-cases|import\.meta\.url' evals` 盘点导入及文件位置相关逻辑，将 `goal-workflow-cases.ts` 移到 `evals/scenarios/goal-workflow/` 并更新所有引用。第二步，将 `codex.ts`、`instance.ts` 移入 `evals/harness/`，更新相对导入及相对资源路径，保留 `evals/run.ts` 入口和原有证据输出位置。每步用 `rg -n 'goal-workflow-cases|codex\.ts|instance\.ts'` 检查引用，用 `npm run build` 验证解析。最后运行 `npm test`，再通过现有入口执行 `MCP-directed-get_health`，检查实例启动及证据落盘位置。

## 16 · 初始化耦合（91/100，1 条）

维度 `initialization_coupling`。

MCP 工具由启动入口显式注册，本地服务连接在工具调用时建立。初始化耦合集中在目标工作流评估入口，该入口在选择运行模式之前就解析了两种模式的配置。

显式传递服务器实例和按请求解析连接配置，使主要运行路径符合约 90 分的“整体稳定、局部启动脆弱”锚点。证据重评分的启动失败可以独立复现，影响限于一个评估入口。

### local-AI-16.01 · `--score-evidence` 在读取已有证据前校验仅实时执行需要的路径

原始标识 `local/16/evidence_replay_requires_live_runner_paths`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/evals/goal-workflow.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts>)、[local/evals/instance.ts](</Users/silas/workspace/planloom/local/evals/instance.ts>)。

证据

- `evals/goal-workflow.ts:17` 和第 19 行在模块求值时调用 `absoluteSetting()`。`jar` 和 `mcpEntry` 只在 `execute()` 中用于启动服务和配置会话。`scoreEvidence()` 调用的评分流程无需这两个值。
- 在 Node.js v24.22.3 执行 `PLANLOOM_TEST_JAR=relative.jar node evals/goal-workflow.ts --score-evidence create-rejected /unused`，得到 `Error: PLANLOOM_TEST_JAR 必须指向绝对路径`。堆栈指向 `evals/goal-workflow.ts:17:13`，程序尚未检查证据目录。

建议　将 `jar` 和 `mcpEntry` 的 `absoluteSetting()` 调用移入 `execute()` 开头。用相同命令验证重评分能进入证据目录检查，同时验证实时执行仍会拒绝相对路径。

**复核结论**　文档明确支持对已有轨迹重新评分，源代码会在识别参数前验证两个实时运行路径还包括认证和 Skill 路径。建议把与证据无关的实时路径验证移入启动分支，依然在评估输出与证据目录两者之间做必要校验，保留重评分写入新目录的行为。

复核位置 [local/evals/goal-workflow.ts:17](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:17>)、[local/evals/goal-workflow.ts:19](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts:19>)、[local/evals/scenarios/goal-planning.md:21](</Users/silas/workspace/planloom/local/evals/scenarios/goal-planning.md:21>)。

## 17 · 设计一致性（83/100，3 条）

维度 `design_coherence`。

工作流目录、轨迹解析器和安装器都有可以从调用点辨认的职责。最明显的例外是明日计划评估，读者需要跨多个数字分支才能还原一个场景；共享评估驱动对多轮场景的完成条件也只表达了一半。

整体属于设计良好、局部存在维护阻力的区间。动态入口和协议固有的分支没有拉低评分，主要扣分来自新增场景时需要同步修改多处，以及遗漏一轮提示后仍可能进入快照验收。

**自动线索的盲审复核（原记录已列在机械附录）**

- [local/evals/codex-approval.ts](</Users/silas/workspace/planloom/local/evals/codex-approval.ts>) · dismissed · 批次未附单独理由，原信号 d6aee687c4f7e06b。
- [local/evals/codex.ts](</Users/silas/workspace/planloom/local/evals/codex.ts>) · dismissed · 批次未附单独理由，原信号 d83dbc5826835e6c。
- [local/evals/goal-conflict-stats-history.ts](</Users/silas/workspace/planloom/local/evals/goal-conflict-stats-history.ts>) · dismissed · 批次未附单独理由，原信号 eaa0e65a7db0f2ec。
- [local/evals/goal-planning-journey.ts](</Users/silas/workspace/planloom/local/evals/goal-planning-journey.ts>) · dismissed · 批次未附单独理由，原信号 2f9e7a5086c86162。
- [local/evals/goal-planning.ts](</Users/silas/workspace/planloom/local/evals/goal-planning.ts>) · dismissed · 批次未附单独理由，原信号 621be6b3c5fb4352。
- [local/evals/goal-proposals.ts](</Users/silas/workspace/planloom/local/evals/goal-proposals.ts>) · dismissed · 批次未附单独理由，原信号 92c3690e781d8d38。
- [local/evals/goal-workflow-research.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow-research.ts>) · dismissed · 工作流运行器将此文件的路径作为 `researchFixture` 传入。
- [local/evals/goal-workflow.ts](</Users/silas/workspace/planloom/local/evals/goal-workflow.ts>) · dismissed · 批次未附单独理由，原信号 655da22363780fd2。
- [local/evals/goal-write-recovery.ts](</Users/silas/workspace/planloom/local/evals/goal-write-recovery.ts>) · dismissed · 批次未附单独理由，原信号 e4a3fadffffa3f54。
- [local/evals/inspector-journey.ts](</Users/silas/workspace/planloom/local/evals/inspector-journey.ts>) · dismissed · 批次未附单独理由，原信号 14e8d787ee527387。
- [local/evals/installed-journey.ts](</Users/silas/workspace/planloom/local/evals/installed-journey.ts>) · dismissed · 批次未附单独理由，原信号 649d30351c3147c8。
- [local/evals/plan-arbitration.ts](</Users/silas/workspace/planloom/local/evals/plan-arbitration.ts>) · dismissed · 批次未附单独理由，原信号 fe6b66146c0a18e4。
- [local/evals/plan-tomorrow.ts](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts>) · dismissed · 文件顶层调用 `runSkillScenarios`。已单列其内部场景分派问题。
- [local/evals/review-scheduler.ts](</Users/silas/workspace/planloom/local/evals/review-scheduler.ts>) · dismissed · 批次未附单独理由，原信号 590a106395ed67ca。
- [local/evals/scenarios/goal-workflow/create-rejected.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/create-rejected.ts>) · dismissed · 批次未附单独理由，原信号 e0a397b32e8e78f2。
- [local/evals/scenarios/goal-workflow/independent-goals.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/independent-goals.ts>) · dismissed · 批次未附单独理由，原信号 156f5b39d892155e。
- [local/evals/scenarios/goal-workflow/known-operation-and-read.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/known-operation-and-read.ts>) · dismissed · 批次未附单独理由，原信号 d66a3c65491dd5a8。
- [local/evals/scenarios/goal-workflow/resume-after-local-task.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-after-local-task.ts>) · dismissed · 批次未附单独理由，原信号 04fc1bd22890d4b5。
- [local/evals/scenarios/goal-workflow/resume-web-confirmation.ts](</Users/silas/workspace/planloom/local/evals/scenarios/goal-workflow/resume-web-confirmation.ts>) · dismissed · 批次未附单独理由，原信号 129b2c3c4fee4c23。
- [local/evals/skill-rollout.ts](</Users/silas/workspace/planloom/local/evals/skill-rollout.ts>) · dismissed · 批次未附单独理由，原信号 b3ecc24d1365dd4c。
- [local/evals/world.ts](</Users/silas/workspace/planloom/local/evals/world.ts>) · dismissed · 批次未附单独理由，原信号 da9caed983159863。
- [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>) · dismissed · `test/install-planloom.test.mjs` 直接启动编译后的入口。
- [local/src/planloom.ts](</Users/silas/workspace/planloom/local/src/planloom.ts>) · dismissed · `bin/planloom` 通过 `exec` 启动 `dist/planloom.js`。
- [local/evals/adapter-errors.ts](</Users/silas/workspace/planloom/local/evals/adapter-errors.ts>) · dismissed · 批次未附单独理由，原信号 e5c7d32c7c10d95b。
- [local/evals/discovery.ts](</Users/silas/workspace/planloom/local/evals/discovery.ts>) · dismissed · 协议交互和快照共同验证客户端发现结果；证据目录的重复已归入共享问题。
- [local/evals/goal-tools.ts](</Users/silas/workspace/planloom/local/evals/goal-tools.ts>) · dismissed · 批次未附单独理由，原信号 af1f4d291489a25c。
- [local/evals/plan-tools.ts](</Users/silas/workspace/planloom/local/evals/plan-tools.ts>) · dismissed · 批次未附单独理由，原信号 c84fd2fc3831c766。
- [local/evals/read-context.ts](</Users/silas/workspace/planloom/local/evals/read-context.ts>) · dismissed · 批次未附单独理由，原信号 99b863b8e85c4622。
- [local/evals/rules.ts](</Users/silas/workspace/planloom/local/evals/rules.ts>) · dismissed · 种子、指令和投影共同验证规则操作；共用的证据目录策略已单列。
- [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>) · dismissed · 安装、状态查询和写后验证共用注册身份判定，客户端格式差异已封装在具名函数中。没有发现按扫描所得函数簇拆文件会改善调用方的证据。

### local-AI-17.01 · 明日计划场景的定义分散在多段按数字 ID 分派的代码中

原始标识 `local/17/tomorrow_case_policy_scattered`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/evals/plan-tomorrow.ts](</Users/silas/workspace/planloom/local/evals/plan-tomorrow.ts>)。

证据

- 场景 5 在第 263、297、396 行分别选择候选读取、回答判据和未排期任务投影。第 421 行还从数组位置用 `17 + index` 推导后续场景的 ID，调整顺序会改变所选逻辑。

建议　给每个场景显式声明稳定的 ID，并将它特有的输入和投影判据放在同一条场景定义中。保留共用的执行、读回和快照处理。可从场景 5 开始迁移，并核对现有快照。

### local-AI-17.02 · 场景驱动允许在仍有预定提示时进入快照验收

原始标识 `local/17/skill_turn_completion_contract`。置信度 `high`。复核分类 **预防性改进**。

涉及文件 [local/evals/skill-scenarios.ts](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts>)。

证据

- `turn` 按 `index` 从 `[prompt.prompt, ...(prompt.turns ?? [])]` 取值，越界即报错。`scenario.run` 返回后直接调用 `compareSnapshot`，若场景实现少调用一次 `turn`，最后一条提示不会执行，驱动也不会报告遗漏。

建议　在执行前生成一次提示列表，在比较快照前核对已消费轮数；错误中给出场景名、预期轮数和实际轮数。如果确有允许提前结束的场景，在该场景定义中显式表达条件。

**复核结论**　现驱动确实只拒绝多跑轮次，少跑不会单独判定；未确认任何现有预期用例遗漏轮次。若各场景已批准所有已声明步骤必跑，加入与已执行轮数关联的可观察诊断或现有快照字段，保留真实 Codex 轨迹和 Expect Test。

复核位置 [local/evals/skill-scenarios.ts:81](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:81>)、[local/evals/skill-scenarios.ts:92](</Users/silas/workspace/planloom/local/evals/skill-scenarios.ts:92>)、[docs/adr/0009-skill-and-mcp-distribution.md:13](</Users/silas/workspace/planloom/docs/adr/0009-skill-and-mcp-distribution.md:13>)。

### local-AI-17.03 · 独立评估入口重复维护同一套证据目录约定

原始标识 `local/17/eval_evidence_directory_policy`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/evals/context-cost.ts](</Users/silas/workspace/planloom/local/evals/context-cost.ts>)、[local/evals/discovery.ts](</Users/silas/workspace/planloom/local/evals/discovery.ts>)、[local/evals/rules.ts](</Users/silas/workspace/planloom/local/evals/rules.ts>)。

证据

- 三个入口均解析 `PLANLOOM_EVAL_OUTPUT` 和默认 `.runs`，以 `0o700` 创建父目录，用场景前缀调用 `mkdtemp`，再打印证据路径。变化集中在前缀，目录策略的改动却要逐个入口同步。

建议　抽出一个按前缀创建并返回证据目录的小函数。场景继续自行管理服务生命周期、选择种子和生成快照。

## 18 · 契约一致性（87/100，2 条）

维度 `contract_coherence`。

MCP 工具的正常返回路径具有可核对的契约。开发者可以从工具描述一路追踪到状态码、数据 schema 和最终输出，但在共享 HTTP 层处理取消、或扩展只读注册接口时，仍需要了解实现细节。

整体高于 80 分所描述的经常遇到 API 意外的水平，尤其是按状态码验证响应和明确建模空草稿的做法。距离 90 分仍有差距，因为取消时序会改变所有经该路径读取的调用者所见的错误，而只读注册接口还允许实现与客户端声明分离。

### local-AI-18.01 · 读取请求发出后，调用者取消会被报告为服务不可用

原始标识 `local/18/read_abort_reported_as_service_failure`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [local/src/mcp/http.ts](</Users/silas/workspace/planloom/local/src/mcp/http.ts>)、[local/src/mcp/tools.ts](</Users/silas/workspace/planloom/local/src/mcp/tools.ts>)。

证据

- `requestPlanloom` 和 `sendPlanloom` 在发送前调用 `request.signal?.throwIfAborted()`，此时调用者收到信号携带的取消原因。
- `sendPlanloom` 将调用者的信号传给 `fetch`，但其 catch 仅区分 `ECONNREFUSED` 和其他异常。等待响应期间取消会进入 `uncertain()`。`registerReadTool` 使用默认的 `retryUncertain = false`，随后 `registerPlanloomTool` 将该异常序列化为带 `SERVICE_UNAVAILABLE` 的工具错误。

建议　在 `fetch` 和响应体读取的 catch 开头调用 `request.signal?.throwIfAborted()`，再处理网络错误及内部超时。用同一个取消原因分别在发送前和等待响应时取消读取，验证两条路径均保留该原因。

**复核结论**　同一中止时机与 PlanloomError 的 SERVICE_UNAVAILABLE 分类。原结果对 GET 和已发送写入仍应区别处理。 关联 `local/4/read_abort_becomes_service_failure`。

复核位置 [local/src/mcp/http.ts:125](</Users/silas/workspace/planloom/local/src/mcp/http.ts:125>)、[local/src/mcp/http.ts:145](</Users/silas/workspace/planloom/local/src/mcp/http.ts:145>)、[local/src/mcp/tools.ts:35](</Users/silas/workspace/planloom/local/src/mcp/tools.ts:35>)。

### local-AI-18.02 · 只读工具注册接口允许提交写入请求，同时向客户端声明只读

原始标识 `local/18/readonly_registration_accepts_write_methods`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [local/src/mcp/tools.ts](</Users/silas/workspace/planloom/local/src/mcp/tools.ts>)、[local/src/mcp/http.ts](</Users/silas/workspace/planloom/local/src/mcp/http.ts>)、[local/src/mcp/write.ts](</Users/silas/workspace/planloom/local/src/mcp/write.ts>)。

证据

- `registerReadTool` 接受完整的 `PlanloomRequest`，因此提供 `method: "DELETE"` 的请求构造器也符合签名。包装器固定传入 `readOnlyHint: true`，随后将构造器返回的 `method` 原样交给 `requestPlanloom`。
- `sendPlanloom` 仅在 `method` 缺省时使用 GET。写入侧的 `WriteRequest` 已将方法限制为四种写入方法，读取侧缺少对应约束。本项是注册接口允许的错误组合，未发现现有读取工具实际发送 DELETE。

建议　将 `registerReadTool` 请求回调的返回类型收窄为只允许 `method?: "GET"` 和 `body?: never`，保留现有读取工具省略方法的用法。验证 GET 注册通过类型检查，而 DELETE 注册被拒绝。

**复核结论**　同一只读注册接口的请求方法类型约束缺口。保留 raw 未发现当前调用存在写请求的限定。 关联 `local/12/readonly_tool_accepts_mutating_method`。

复核位置 [local/src/mcp/tools.ts:43](</Users/silas/workspace/planloom/local/src/mcp/tools.ts:43>)、[local/src/mcp/http.ts:142](</Users/silas/workspace/planloom/local/src/mcp/http.ts:142>)。

## 19 · 逻辑清晰度（84/100，3 条）

维度 `logic_clarity`。

服务控制和 MCP 写入都有明确的状态判断，开发者可以沿着条件追踪一次停止或重试为何发生。集成安装路径较不均衡，嵌套仓库会暴露信任查找的边界错误，另有两个结果分支不能准确描述执行经过。

整体接近 80 分的“扎实但不均衡”档。重试和进程控制中的关键条件能从源码直接验证，支撑了略高于该锚点的评分。信任查找会影响用户看到的集成状态，命令入口创建失败也会得到错误诊断，因此尚未达到仅有轻微阅读障碍的水平。

### local-AI-19.01 · 嵌套仓库可能被报告为已获得外层仓库的信任

原始标识 `local/19/trust_skips_project_git_root`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- `#trust` 先查项目路径的显式配置。未命中时，循环从 `dirname(project)` 开始，直接跳过 `project/.git`。
- 若 `/outer` 已获信任，而 `/outer/inner` 是有独立 `.git` 且无显式信任记录的仓库，查询 `/outer/inner` 会命中 `/outer/.git` 并返回 `true`。`#mcpStatus` 据此返回 `INSTALLED`。

建议　保留显式项目配置的优先级，再从 `project` 自身向上查找首个 `.git`。用同一个已获信任的外层仓库验证两个用例：普通子目录应继承仓库信任，独立内层仓库应按自己的根目录判断。

**复核结论**　从 dirname(project) 开始查 .git，确实会忽略当前目录的 Git 根，项目自身无显式信任配置时可能选择外层根的记录。#mcpStatus 只用这个结果决定状态展示，Planloom 没有通过该流程写用户信任策略或替 Codex 批准运行。应标成误报客户端连接状态，真实 Codex 的嵌套仓库规则和受影响版本有待独立确认，不作权限绕过结论。

复核位置 [local/src/planloom-integrations.ts:604](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:604>)、[local/src/planloom-integrations.ts:611](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:611>)、[local/src/planloom-integrations.ts:671](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:671>)、[docs/adr/0009-skill-and-mcp-distribution.md:34](</Users/silas/workspace/planloom/docs/adr/0009-skill-and-mcp-distribution.md:34>)。

### local-AI-19.02 · Skill 安装完成后的 `ALREADY_INSTALLED` 分支不可达

原始标识 `local/19/skill_install_unreachable_unchanged_outcome`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- `#installSkills` 在摘要相等、所有检查均已安装、无过期项时提前返回 `ALREADY_INSTALLED`。
- 末尾的 `changed` 使用同一批安装前数据。到达这里意味着至少一个提前返回条件不成立，此时 `changed` 必为真。安装后重新读取的 `after` 不会改变这些安装前数据。

建议　保留开头的幂等判断。末尾核实 `after.state === 'INSTALLED'` 时直接返回 `INSTALLED`，删除重复条件和不可达分支。

### local-AI-19.03 · 首次创建 CLI 入口失败也会提示已保留现有入口

原始标识 `local/19/cli_link_failure_misreported_as_existing`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)。

证据

- `ensureLink` 在入口不存在时调用 `symlinkSync`，在已有不兼容入口时报告 `INSTALL_PATH_CONFLICT`。调用处的无条件 `catch` 将两条失败路径都转换为“保留已有的命令行入口”。
- 例如，`.local/bin` 已存在且可读取但不可写、`planloom` 入口尚不存在时，创建链接会因权限失败。此时直接运行的备用路径仍有用，但提示错误地暗示已有一个入口。

建议　只在确认路径冲突时提示保留原入口。对创建链接时的文件系统错误，提示入口创建失败，附上错误原因并保留直接运行的备用路径。

**复核结论**　同一 ensureLink 创建失败与入口冲突被统一转成“保留已有的命令行入口”。 关联 `local/4/cli_link_failure_reported_as_existing_entry`。

复核位置 [local/src/install-planloom.ts:198](</Users/silas/workspace/planloom/local/src/install-planloom.ts:198>)。

## 20 · 类型安全（87/100，4 条）

维度 `type_safety`。

开发者通常可以依靠响应 schema 和判别联合判断哪些字段可用。精度损失主要发生在通用写入适配层和安装入口：前者丢掉已经掌握的类型信息，后者假定原始参数一定齐全。

运行时验证与静态推导共用定义，整体优于 80 分锚点所描述的经常性失配。共用写入接口影响多个工具，缺少安装参数也确实会让 undefined 到达文件系统调用，因此略低于 90 分所对应的少量轻微缺口。

### local-AI-20.01 · writePlanloom 的两种返回模式都丢失了具体响应类型

原始标识 `local/20/write_result_schema_erased`。置信度 `high`。复核分类 **盲审发现**。

涉及文件 [local/src/mcp/write.ts](</Users/silas/workspace/planloom/local/src/mcp/write.ts>)、[local/src/mcp/http.ts](</Users/silas/workspace/planloom/local/src/mcp/http.ts>)、[local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)。

证据

- write.ts 的 WriteRequest 将响应表固定为 Record<number, z.ZodType>。writePlanloom 的 wrapped 分支直接返回 data，使整个函数的推导结果成为 Promise<unknown>，默认模式返回的 outcome 也无法供调用方收窄。
- rule-create.ts 已分别为 201 和 202 传入 applied 与 pending schema。HTTP 层验证了这两种结果，写入函数的签名却没有保留它们。

建议　让 WriteRequest 和 writePlanloom 保留响应表的泛型，并为 wrapped 和默认模式声明重载。前者返回 schema 输出，后者返回以 APPLIED 和 PENDING_CHANGE 为判别值的联合。

### local-AI-20.02 · 安装入口允许缺少 release 或 javaPath 的参数数组

原始标识 `local/20/installer_argv_required_positions`。置信度 `high`。复核分类 **有条件成立**。

涉及文件 [local/src/install-planloom.ts](</Users/silas/workspace/planloom/local/src/install-planloom.ts>)、[local/tsconfig.json](</Users/silas/workspace/planloom/local/tsconfig.json>)。

证据

- install(process.argv.slice(2)) 直接把原始参数传给解构 string[] 的 install。当前编译配置下 javaPath 的静态类型是 string，但少于两个参数时它实际为 undefined，函数随后调用 realpathSync(javaPath)。

建议　在 CLI 入口解构并检查 release 与 javaPath，再将二者作为必填 string 参数传给 install，同时保留其余参数现有的可选行为。

**复核结论**　正式 .command 入口固定提供 release 和 javaPath；缺参数只影响直接调用安装 JS 或不完整包装入口。Node 的失败会被 top-level catch 输出并置非零退出，发生于开始建应用目录/持锁前。建议给明确的定位参数用法和退出原因，不声称部分安装或数据损坏。

复核位置 [安装 Planloom.command:36](</Users/silas/workspace/planloom/安装 Planloom.command:36>)、[local/src/install-planloom.ts:123](</Users/silas/workspace/planloom/local/src/install-planloom.ts:123>)、[local/src/install-planloom.ts:135](</Users/silas/workspace/planloom/local/src/install-planloom.ts:135>)、[local/src/install-planloom.ts:212](</Users/silas/workspace/planloom/local/src/install-planloom.ts:212>)。

### local-AI-20.03 · 目标状态在两处独立定义，规则预览可能与目标读取产生分歧

原始标识 `local/20/duplicate_goal_status_schema`。置信度 `high`。复核分类 **与其他维度有重叠**。

涉及文件 [local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)、[local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)、[local/src/mcp/schemas.ts](</Users/silas/workspace/planloom/local/src/mcp/schemas.ts>)。

证据

- goal-responses.ts 导出 goalStatus，rule-create.ts 在 scope.goals[].status 内重新列出相同的 ACTIVE、PAUSED、COMPLETED 和 CANCELLED。两处描述的是同一目标的状态。
- goal-responses.ts 已从 rule-create.ts 导入 pendingChangeResponse，反向导入 goalStatus 会引入循环依赖。

建议　把 goalStatus 放入两者已依赖的 schemas.ts，让目标响应和规则预览共用同一个枚举 schema，并同步更新其余导入点。

**复核结论**　公共状态枚举重复与 local/1/pending_change_contract_owned_by_rule_creation 有相同依赖方向限制。可合并建议到共享契约模块，同时保留目标状态这一独立重复的证据。当前枚举值一致。

复核位置 [local/src/mcp/goal-responses.ts](</Users/silas/workspace/planloom/local/src/mcp/goal-responses.ts>)、[local/src/mcp/rule-create.ts](</Users/silas/workspace/planloom/local/src/mcp/rule-create.ts>)。

### local-AI-20.04 · 程序集成状态没有表达 AVAILABLE 必然携带路径

原始标识 `local/20/program_availability_path_optional`。置信度 `high`。复核分类 **与另一条重复**。

涉及文件 [local/src/planloom-integrations.ts](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts>)。

证据

- getProgram 仅在输入路径为 undefined 时返回 NOT_INSTALLED，其余两个状态均设置 programPath。Program 却允许构造缺少路径的 AVAILABLE，导致安装分支在检查 AVAILABLE 后还要单独检查 programPath。

建议　将 Program 改为判别联合，让 AVAILABLE 和 PATH_INVALID 携带必填 programPath，让 NOT_INSTALLED 对应缺省路径。安装分支即可通过状态收窄后直接使用路径。

**复核结论**　同一 Program 类型和运行时检查对应的类型精化建议。 关联 `local/6/program_status_loses_path_invariant`。

复核位置 [local/src/planloom-integrations.ts:55](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:55>)、[local/src/planloom-integrations.ts:759](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:759>)。

