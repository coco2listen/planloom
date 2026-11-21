# S4 MCP 与 Skill

Status: ready-for-agent

## Problem Statement

用户在外部 AI 对话中继续规划目标或安排明天，需要从同一规划空间接续最新规则、决策、草稿和执行事实。用户也需要知道调用是否保存了规划、生成了待确认变更，或暂时无法核实结果。安装入口要能报告真实状态并保留用户已有的客户端配置。

## Solution

用户可以在 Web「AI 集成」或「安装 AI 集成.command」安装 Planloom MCP 和两个主 Skill。Codex 可以直接查询已保存的事实，或按意图运行 Goal Planning 和 Plan Tomorrow。Plan Tomorrow 内部加载 Review Scheduler。AI 经 MCP 读取业务事实、保存用户允许的规划，用户在 Web 审核并发布正式计划、确认待确认变更及记录执行结果。整片通过真实 Codex 接入运行中的 Planloom 验收。

## User Stories

1. 作为 Codex 用户，我希望在 Web 一次选择 MCP 和 Skill 安装项，以便直接连接规划空间。
2. 作为命令行用户，我希望双击「安装 AI 集成.command」也能完成安装，以便在合适的入口配置客户端。
3. 作为已安装 Planloom 的用户，我希望在仓库外也能使用两个主 Skill，以便继续不同项目的规划。
4. 作为有同名 MCP 或 Skill 的用户，我希望看到实际冲突和处理方法，以便保留现有配置并继续安装其他项目。
5. 作为重复运行安装的用户，我希望安装器逐项核对实际配置，以便分辨已安装、本次安装成功和结果待核实。
6. 作为升级过本机工具的用户，我希望区分程序未安装、路径已失效或执行失败，以便采取相应的处理方式。
7. 作为 Claude Code 用户，我希望保留快捷安装入口并看到兼容性未验证，以便据实理解当前支持情况。
8. 作为只想查近期投入或草稿的用户，我希望直接得到只读查询结果，以便继续当前对话。
9. 作为服务未启动或未初始化的用户，我希望在规划开始时得到对应提示，以便恢复必要条件。
10. 作为继续长期规划的用户，我希望 Goal Planning 先定位已有目标、阶段、规则和决策，以便从上次确认的内容接续。
11. 作为确定目标路线的用户，我希望逐层澄清成果、里程碑和近期任务，并能确认、跳过或稍后处理关键问题，以便在资料充分时再保存。
12. 作为已确认一组目标、阶段和近期任务的用户，我希望整组结构及相互引用一次保存，以便后续读取一致的路线。
13. 作为修改目标路线的用户，我希望 AI 说明受影响的阶段和下游承诺，并把重大变更提交给 Web 审核，以便掌握生效时机。
14. 作为调整里程碑或历史归属的用户，我希望 AI 说明延期或更正的影响与确认位置，以便先核对再确认。
15. 作为回到原对话的用户，我希望 AI 读取待确认变更的实际状态，以便只在变更已生效后继续关联操作。
16. 作为曾拒绝待确认变更的用户，我希望无新事实时 AI 尊重我的裁决，以便避免同一提议反复出现。
17. 作为从两个渠道修改同一对象的用户，我希望看到冲突字段的当前值、拟写入值和来源，以便裁决。
18. 作为需要安排明天的用户，我希望 Plan Tomorrow 按业务日界确定下一个业务日期，以便午夜后仍能安排正确日期。
19. 作为还在估算明日负荷的用户，我希望仅预览请求只在对话中给出方案，以便比较后再决定是否保存。
20. 作为明确要求安排明天且已完成必要裁决的用户，我希望首份草稿可以保存并提供 Web 审核入口，以便稍后正式发布。
21. 作为已在 Web 编辑草稿的用户，我希望先看到新增、删除、移动、修改以及会覆盖我改动的内容，以便裁决后再更新。
22. 作为已经发布正式计划的用户，我希望明日规划给出可在 Web 执行的局部调整建议，以便继续使用已生效的计划。
23. 作为有运行中计时或未决定任务后续安排的用户，我希望 AI 询问实际结果和处置意愿，以便后续规划依据真实情况。
24. 作为配置了作息的用户，我希望计划采用实际上可分配的时段及专注、休息设置，以便保留固定占用、自由时间和必要休息。
25. 作为开启研究建议的用户，我希望先看到依据及其局限并自行决定是否采纳，以便在草稿中保留可信的安排理由。
26. 作为遇到规则冲突的用户，我希望看到各项约束对安排的影响，以便明确裁决。
27. 作为准备间隔复习的用户，我希望只安排到期且可排程的当前轮次，以便按上次真实的复习完成日期接续。
28. 作为可用时段零散的用户，我希望同一轮可分块并覆盖完整范围、纠错和重试，以便在 Web 核对是否达标。
29. 作为需要确认任务完成或复习达标的用户，我希望 AI 引导至对应 Web 操作，以便亲自记录完成结果。
30. 作为调用结果不明确的用户，我希望 AI 先读回核对是否已经保存，以便防止重复创建或覆盖。
31. 作为查询统计和变更历史的用户，我希望得到可追溯的投入、业务日期和变更来源，以便判断变化的事实。
32. 作为验收人，我希望在隔离规划空间复跑实际工具与自然语言场景，以便根据轨迹、回答和服务端事实确认每个结果。

## Implementation Decisions

1. **整片验收前置**。S1 提供可启动服务、请求防护、可控业务时钟、作息及草稿和执行 API。S2 提供目标、任务、规则、决策、待确认变更和复习序列创建的 API。S3 提供复盘、复习、任务执行历史、统计和变更历史 API。真实业务评估与安装后联通依赖前三片。正式安装包及 launchd 启动后的 Web 安装联验在 S5。
2. **MCP 接入**。TypeScript MCP 进程使用锁定的 `@modelcontextprotocol/server` v2 和 stdio，保留 `serveStdio` 默认兼容模式。按 ADR 0014 在 `local/` 中对照契约 `1.2.0` 手写 fetch 客户端连接本机 Spring Boot，并按 HTTP 状态手写 Zod 4 响应 schema 做运行时校验。响应不启用严格校验，以兼容新增字段。注册表和契约的 51 个 `x-mcp-tool` 一一对应，MCP `tools/list` 的工具名和输入 schema 存为 Expect Test 快照，变化时对照契约人工审阅，构建不读取契约文件。工具描述明确对象 ID 为十进制字符串。提议工具 schema 只暴露适用的 `aiNote`、`supersedesPendingChangeId` 等 MCP 字段，排除 `previewBasis`。每次请求重读本机令牌，服务重启轮换令牌无需重新注册。
3. **结果适配与重放**。读取工具返回业务 `data`，保留 `null`。写入返回结构化 `APPLIED` 或 `PENDING_CHANGE`，已有 `WriteOutcomeVO` 原样传递，202 提供待确认变更与 Web 审核位置。错误以 `isError: true` 保留 `Problem.code` 和细节。MCP 为每次写入生成 `Idempotency-Key`，工具入参无此字段。连接中断、超时等结果不明时，本次调用只重试一次，使用相同键与请求内容；仍无法确认则返回 `RESULT_UNVERIFIED`，由 Skill 先读回核实。明确业务错误直接返回。服务停止时返回 `SERVICE_UNAVAILABLE`、提示 `planloom start`，由用户启动，MCP 不排队或重放写入。
4. **规划边界**。Goal Planning 和 Plan Tomorrow 是两个独立主 Skill，Review Scheduler 随 Plan Tomorrow 安装并由它显式加载。纯查询直接使用只读 MCP。两个主流程先检查 Planloom 健康与初始化，分别处理 MCP 未注册、服务停止、`DEGRADED` 和 `UP` 但未初始化。发布、成果证明、目标或任务完成、里程碑达成、复习达标、复盘确认和永久删除由用户在 Web 执行。AI 在执行侧按权限写处置意愿。
5. **Goal Planning**。按有效规划、规则和决策逐层澄清，读取相关资料、依赖和受影响对象，保存已明确授权的普通修改与决策。一次 `create_goal` 用 `clientRef` 建立同次新建对象的引用。重大路线变更走 `change_goal_route`，延期单独提议，历史归属更正明确业务日期和新旧目标。通过 `webPath` 告知审核位置，待实际读到 `APPLIED` 后再进行依赖操作。按待确认、已拒绝、已失效、被取代的实际状态接续。同字段冲突展示现值、拟写值与来源，由用户裁决后按最新版本提交。
6. **Plan Tomorrow**。只为 `nextBusinessDay.businessDate` 排具体日计划。读取当天执行、现有草稿与修订、有效作息、可排程资格、全部适用规则和相关决策。按实际执行记录区分进行中和未完成，复盘未确认只提醒，处置意愿未明确时先询问。按适用范围取规则，冲突交用户裁决，待确认的新规则不参与排程。按生活标签和有效作息安排相应生活计划项。仅预览则在对话展示方案。既无正式计划也无活动草稿，且必要裁决完成后保存首稿。更新已有草稿时按稳定计划项 ID 比较，指出可能覆盖的用户改动并取得裁决，提交完整草稿及草稿 ID 与版本。`DRAFT_CHANGED`、日期变化或排程冲突后重读与重新裁决。已发布时转为建议。安排理由、未安排原因和容量依据随草稿保留。
7. **作息设置契约**。`get_effective_schedule` 返回 `focusMinutes`、`restMinutes`、`researchAdviceEnabled` 及按日期返回的 `days`。默认分别是 50 分钟、10 分钟、关闭，设置经 Web 修改。作息未配置时预算为 `null`，提示先配置并暂停排程和保存。已配置零预算时保留 `0` 并说明未安排原因。旧响应缺字段时提供可被 Skill 识别的校验错误，提示将服务与 MCP 更新至支持 `1.2.0` 的版本。开启研究建议时说明依据、限制与不确定性，经采纳才改排并记录 `aiReason`。
8. **Review Scheduler**。用 `list_due_review_rounds` 按目标日期读取到期轮次，每序列最多取一个已到期且可排程的当前轮次，关联原任务。允许同一业务日期分块，所有块绑定同一 `reviewSequenceId` 和轮次，共同覆盖锁定范围及完成标准，写明主动回忆、错漏纠正和完整重试。容量不够时减少轮次或请用户调整优先顺序。Web 确认达标后推进轮次，后续到期日依据实际复习完成日期。
9. **共用安装器**。Web 与 `.command` 入口共用 `planloom-integrations` 及结构化结果。通过官方 CLI 在用户级注册已构建的 MCP 程序，为两个主 Skill 建立符号链接。记录 `command -v` 返回的稳定、存在且可执行的绝对路径，排除 alias 与 function，保留有效符号链接路径。Web 用已记录路径、显式 `PATH` 和参数数组调用，兼容 `#!/usr/bin/env node`。区分程序未安装、路径已失效与执行失败，路径缺失或失效时提示重新运行安装脚本。重跑可更新记录，保留已有其他注册和链接。安装只接受契约枚举项，写入前检查冲突并串行处理，安装后重读真实配置。安装器不读取令牌，运行结果不含凭据或完整配置，正式安装保留用户审批设置。
10. **安装交互**。Web 用 `getIntegrationStatus` 实时读取，失败显示 `UNKNOWN` 和已知原因。`installIntegrations` 接受所选安装项并设进程超时，部分失败按项呈现。冲突只显示当前指向及处理方法。并发第二个请求返回 409 `INTEGRATION_INSTALL_IN_PROGRESS`，安装器无法产出任何项结果返回 500 `INTEGRATION_INSTALLER_UNAVAILABLE`。`UNCONFIRMED` 应呈现结果待核实，刷新以实际读取为准。Claude Code 保留安装，兼容性始终为 `UNVERIFIED`。同名注册无法可靠判定时按冲突处理。
11. **评估隔离与重置**。按定稿种子目录用正式 API 构建完整世界与只有初始化默认数据的空白世界，逐业务日推进隔离时钟，保留 Web 与 MCP 两种实际写入来源。锚定 2026-03-18 21:30、`Asia/Shanghai`、日界 04:00，跨午夜场景推进到 2026-03-19 01:30，此时的业务日期仍为 3 月 18 日。校验模板后正常停服、处理 WAL，再从一致 SQLite 状态复制。schema 版本、种子定义哈希、服务和构建器指纹、相关时钟或配置变化时重建。每例分配独立 `PLANLOOM_HOME`、规划空间、数据库、端口、访问令牌、日志、快照和工作目录，核对服务身份并只清理该临时实例。无效隔离目录明确失败且不回退真实目录。状态叠加后确定比较基线，环境叠加和轮间干预独立记录。用可消歧的稳定标识关联真实 ID，保留改名后的对象身份。
12. **真实 Codex 运行**。从独立工作目录加载两个主 Skill，临时注册并传递测试 `PLANLOOM_HOME`，核实实际加载的 Skill 与 MCP。必要时用测试 `HOME` 和 `CODEX_HOME`，通过正常授权解决认证。隔离非交互评估仅为临时 Planloom MCP 设置 `default_tools_approval_mode="approve"`，并关闭 `codex exec` 的 stdin。按最小权限运行，只读优先 `read-only`，写入限临时工作区与测试库。优先复用已验证的 Codex 原生工具，否则用最小脚本读用例、运行 Codex、保存轨迹和比对投影。提示词、种子、场景与期望沿用原定资产分工。
13. **契约与工程约束**。HTTP 层遵守 ADR 0012 的 `Result<T>`、`application/problem+json` 与 DTO/VO 命名。确认契约存在缺陷时登记 `needs-triage`，写明版本、operation、最小复现、预期与实际、受影响验收及依赖。继续独立工作，依赖缺陷决定的工作等待契约变更流程（经用户确认）。

## Testing Decisions

每个场景只设一个主要入口。业务事务回滚与并发由业务所在切片的 MockMvc 和真实 SQLite 验证，版本冲突与幂等由所在切片的真实 HTTP 验证。后端渠道和请求防护由真实 HTTP 验证。S4 的 Codex 场景观察实际适配、Skill 行为和服务端读回，安装 UI 的关键流程走 Playwright。各入口均用 Expect Test 比较可观察的确定性输出与版本控制中的期望，审阅期望变化。

| 场景 | 主要入口 | 可验收的结果 |
|---|---|---|
| 工具发现与定向调用 | 真实 Codex → stdio MCP → 运行中的服务 | 分别记录契约工具清单、MCP 实际暴露、Codex 实际发现证据，MCP 实际暴露清单以快照保存。51 个工具各至少一次合法的成功调用，读回保留业务数据，区分写入生效与 202 待确认。发现清单排除 Web 专属操作，提议 schema 只含本渠道合法字段。无法证明 Codex 完整发现时登记缺口。 |
| 适配异常与写入结果待核实 | 真实 Codex 定向调用 | 覆盖参数校验含多余字段、无效令牌、服务停止、版本冲突和业务规则拒绝，保留各类问题码和细节。观察同一调用的 HTTP 401 `MCP_TOKEN_INVALID` 到 MCP `isError` 映射。区分草稿 `DRAFT_CHANGED` 与字段级 `VERSION_CONFLICT`。请求已提交但响应丢失时观察同键同请求重试及读回只有一次业务结果，持续无法确认时报告 `RESULT_UNVERIFIED`。 |
| 健康与运行环境 | 真实 Codex 运行主 Skill | 未初始化引导 Web 初始化，停机提示 `planloom start`，缺少 MCP 指向安装入口。先用隔离副本的真实故障确认服务能运行并报告 `DEGRADED`，再验 Skill 暂停业务调用。若候选故障只造成启动失败，改用可达到预期状态的真实故障条件。 |
| 实际规划与触发边界 | 真实 Codex 自然语言触发 | 执行已定 46 例，Goal Planning 19 例、Plan Tomorrow 27 例，合计 31 个正向、15 个负向，4 个复习场景从 Plan Tomorrow 进入。核对 Skill 加载、关键读写顺序、确认与最终持久化。正向用自然提示，纯查询允许使用只读 MCP。无法区分 Skill 实际触发时记录未验证。 |
| 作息设置与版本兼容 | 真实 Codex 定向读取及对应的主流程用例 | 定向读取覆盖默认值、非默认 35/15、开关真假、历史日期中的当前设置、周模板与整日例外、未配置的 `null` 和配置后零预算。旧服务响应缺字段时可识别并暂停排程。两个开关场景用相同设置与研究材料。关闭时按作息和优先顺序给方案，开启时说明限制，得到采纳后才改排并记录理由。 |
| 轮间干预与续接 | 真实 Codex `codex exec resume --json` | 先实测续接继承工作目录、沙箱、Skill、MCP 和 JSONL。首轮完成预定读取且尚未执行目标写入才注入改动。对主动重读与被拒后重读的允许路径分别保存期望投影，保留重新裁决证据。无法续接时按评估基础设施问题记 `BLOCKED`，不改成单轮注入。 |
| 统计与历史问答 | 真实 Codex 执行评估问答 | 10 个问答核对 JSONL 中的实际答复，含 `null` 与 0、不完整周期和共享投入占比。统计默认参数与无效参数分别使用定向工具用例，核对无效参数返回对应错误。 |
| 草稿修订与任务详情的 MCP 上下文开销 | 真实 Codex 调用指定 MCP 工具 | 对 `list_draft_revisions`、`get_task_detail` 分别实测 MCP 上下文开销，记录调用、客户端版本和实际可观测量，服务响应与查询证据复用 S1、S2/S3。`listTaskExecutionHistory` 为 Web 专属，由 S3 验收。草稿修订完整保留，发现响应范围问题时走契约变更流程（经用户确认）。 |
| 隔离安装与读回 | 隔离环境的「安装 AI 集成.command」及真实客户端 CLI | 先实测 `codex mcp add/get` 在临时 `HOME`、`CODEX_HOME` 的配置读写位置。覆盖隔离环境路径探测、符号链接稳定入口、含空格及特殊字符路径、程序未安装、路径失效、执行失败、重复安装和拒绝不支持的安装项。正式包双击的实际 `PATH` 在 S5 联验。安装后重读，并在独立对话目录用正常审批实测已安装的 MCP 和两个主 Skill。保留原审批设置，真实用户配置保持原样，输出无令牌或凭据。 |
| Web 安装结果与并发 | 打包 JAR 的 Playwright Chromium，连接隔离的真实安装器 | 同名 MCP 指向其他程序时显示冲突及处理方式，原配置逐字节保留，Skill 安装照常完成。部分成功、无法确认与执行失败各据实际结果呈现。第二个并发安装返回 409，Web 子进程继承隔离环境。从「设置 → AI 集成」分别核对两个客户端的 MCP 与 Skill 结果，结果待核实时重新读取。安装数量取真实配置的 `installedCount` 与 `expectedCount`，Claude Code 保留兼容性未验证提示。S5 验正式运行环境的新增边界。 |
| 契约独立性 | 临时移走 `docs/contracts/openapi.yaml` 后的全量构建与测试 | `local/` 的 MCP 与安装器构建和测试、后端 `mvn verify`、前端构建与测试全部通过，验证后恢复文件。一次性验收，不设常驻测试。 |

投影保留关键先后、所有模型写入尝试及结果、评估器干预和必要回答事实。用正式读取 API 与状态叠加后的基线比较，结合变更历史核对非预期写入、实际渠道及 `viaPendingChange`。保留业务日期、到期时间、时长、对象关系和文本事实。明确正式读取无法观察的副作用范围。记录每例结果、失败原因与必要轨迹，未实测项为 Unverified，实际执行按结果记 Verified 或 Failed。

复用 MCP 传输探针的真实 Codex stdio 调用，以及定稿用例与种子投影。契约生成探针当时使用生成的客户端，只作为 Codex 侧处理读取、200、202 与 Problem 转换的语义参照。探针只作为已有证据，产品行为由整片实测。

## Out of Scope

- Web 托管或启动 AI、后台定时排程、AI 自动发布、Review Scheduler 独立触发或安装。
- Claude Code 兼容性验收、Claude Code 或 Anthropic API 评估执行、通用 Agent 评估平台、MCP HTTP 传输兜底。
- 搜索常见程序目录、解析登录 shell、管理 Node 版本或直接改写客户端配置。
- 正式安装包和 launchd 启动后从 Web 安装 Codex 集成的正式环境联验。S5 执行前须单独取得用户明确授权，缺少授权时保留 Unverified 并记录缺口。

## Further Notes

- [S1 核心闭环](../planloom-s1-core-loop/spec.md)、[S2 目标、任务、规则与决策](../planloom-s2-goals-tasks-rules/spec.md)、[S3 复盘、复习与统计](../planloom-s3-review-stats/spec.md)、[S5 快照、本地服务与全局验收](../planloom-s5-local-release/spec.md)及[实现阶段验收清单](../planloom-clarify/assets/implementation-acceptance.md)记录前置与跨片联验。
- 交付边界和实现规则见[切片决策票](../planloom-clarify/issues/22-afk-rules-and-slices.md)。接口依据见[API 契约（设计文档）](../../docs/contracts/openapi.yaml)、[ADR 0014](../../docs/adr/0014-openapi-as-design-document.md)、[契约 1.2.0 修订](../planloom-clarify/issues/56-contract-schedule-planning-settings.md)、[契约生成探针](../planloom-clarify/issues/47-contract-codegen-probe.md)及[API 与 MCP 映射](../planloom-clarify/issues/15-api-draft.md)。
- 规划流程及用例依据见 [Goal Planning](../../skills/goal-planning/SKILL.md)、[Plan Tomorrow](../../skills/plan-tomorrow/SKILL.md)、[Review Scheduler](../../skills/plan-tomorrow/references/review-scheduler/SKILL.md)、[Skill 草稿与评估用例](../planloom-clarify/issues/21-skill-drafts.md)、[评估种子与场景](../planloom-clarify/issues/53-mcp-eval-seed-data.md)及[业务需求 F07、F64–F69](../../docs/ideas/ideas.md)。
- 分发、隔离和交互依据见 [ADR 0009](../../docs/adr/0009-skill-and-mcp-distribution.md)、[ADR 0013](../../docs/adr/0013-test-business-clock.md)、[技术选型 Q18、Q22、Q29–Q31](../planloom-clarify/issues/13-tech-selection.md)、[MCP 传输探针](../planloom-clarify/issues/23-mcp-transport-probe.md)、[设置与 AI 集成契约决策](../planloom-clarify/issues/52-contract-setup-settings.md)、[交互状态依据](../planloom-clarify/issues/54-design-gap-fill.md)及[正式设置画板与变体](../planloom-figma-ia/assets/review.html#page=settings)。
