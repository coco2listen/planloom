# 22: 自主实现规则与交付切片

Type: grilling
Status: resolved
Blocked by: 20, 21, 53, 54, 55

## Question

确定 AFK 规则：契约缺陷上报流程（ticket 标 needs-triage、继续其他 frontier、不改契约与后端逻辑）、截图比对容差、两个视口的横向溢出断言；划定交付切片（初案 S1 核心闭环、S2 目标与任务、S3 复盘与统计、S4 MCP 与 Skill、S5 可靠性/快照/本地服务与全局验收），以及各切片的测试 seam 初案。

## Comments

- 来自 [契约生成探针](47-contract-codegen-probe.md)（2026-11-18）：实现须携带该 ticket Answer「实现必须携带的配置」中的生成器、Jackson、异常处理、Orval 与 Codex 配置；Codex 的 MCP 注册须决定工具审批模式（本机 0.169.0 不设 `default_tools_approval_mode` 时 `approval_policy=never` 下全部工具被拒，原因未确认），影响快捷安装器（ADR 0009）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q16：必测 seam 为业务日期计算、配置切换、发布事务与版本并发，用例清单见该 ticket 的 Q16。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q15、Q16、Q19、Q20、Q7：必测 seam 增加执行时段重叠与并发计时、跨业务日归属、统计去重与层级汇总、作废与永久删除后的统计及历史一致性。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md)：S5 范围包括单文件快照（Q1–Q4）、10 项触发（Q11）、`planloom start`/`stop`/`status` 与退出码（Q12）、启动方式切换（Q5、Q13）、Web 三态连接状态（Q8）、Host/Origin/CSRF 与 MCP 令牌（Q10、Q14）；必测 seam 候选：快照转义与内容闭合、永久删除与关闭备注后的残留处理、并发生成不倒退、Web 专属操作拒绝 MCP 令牌、跨站请求被拒。
- 来自 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md) Q8、Q12：须决定 `docs/design/frontend/tokens/theme.css` 与 `docs/design/frontend/planloom.fig` 的生成一致性自动校验；设计 PNG 与 Web 截图使用同一字体族（PingFang SC）和已验证字重，pixelmatch 固定截图尺寸、DPR、测试系统与浏览器环境，容差按实测标定，不要求不同渲染引擎逐像素相同。
- 来自 [技术选型确认](13-tech-selection.md) 第一轮：
  1. 全局开发约束写入 AFK 规则：Java 数据访问必须用 MyBatis-Plus；按需引入 `hutool-core` 等组件、不引入 `hutool-all`；不自定义与 Hutool、MyBatis-Plus、Spring 或 Java 标准库重复的工具类与包装层；技术变更不改变业务规则；未验证内容不视为已完成。
  2. 切片承担的实现与验收：MyBatis-Plus 动态初始化（`/setup` 后不重启即可用 `DataSource`、`SqlSessionFactory`、Mapper、事务管理器与 Flyway 迁移）落入后端第一个切片，并作为必测 seam；快捷安装器（Web「AI 集成」与 `.command` 共用一套逻辑，冲突检测、幂等、安装后核验）落入 MCP 与 Skill 切片；Java 25 路径校验、launchd 行为与受隐私保护目录访问落入本地服务切片；MSW 3 兼容验证（失败回退 `2.15.0`）落入前端第一个切片。
  3. 浏览器基线只用 Playwright Chromium，不安排 Safari 或 WebKit 测试；`oasdiff` 固定版本并在门禁脚本中校验。
  4. 测试不用虚假数据库、虚假 Repository 或 Fake Model TDD，重点验证业务约束、事务一致性、状态转换、幂等与用户可见行为。
- 来自 [技术选型确认](13-tech-selection.md) 第二轮：
  1. Q20 工具优先顺序写入 AFK 规则：JDK 标准库 → Spring → Hutool → 必要的业务代码；不为使用 Hutool 而替换更简单的标准库调用，不创建重复的工具类、包装器或通用抽象。
  2. Q23 Lombok 规则写入 AFK 规则：手写 Java 类不手写 getter、setter、构造器、`equals`/`hashCode`、`toString`、builder 与日志字段，改用 Lombok；Spring bean 用 `final` 字段 + `@RequiredArgsConstructor`；不用 `val`/`var`、`@ExtensionMethod`、`@SneakyThrows` 与 `lombok.experimental`；生成代码不要求改用 Lombok。
  3. Q18 安装器安全约束列为 MCP 与 Skill 切片的必测项：只执行受支持的客户端与操作；不把用户输入拼进 shell，固定可执行路径、参数数组传递；同名目标指向其他程序时拒绝覆盖；安装后重读配置核验；重复执行幂等；不读取或输出 MCP 令牌；Claude Code 的 `claude mcp get` 解析不测试、标记 Unverified，无法可靠判定已有配置时按冲突处理、不覆盖。
  4. Q19 安装包要求列入本地服务切片：`dist/Planloom-<version>/` 与两个 `.command`；安装前校验 Java 25、Node 24 的实际版本与路径；路径含空格与特殊字符；运行中实例不被覆盖，升级前检查服务状态；产品安装与 AI 集成安装分开。
  5. 后端第一个切片以 [MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md) 的结论为准，探针中的 Unverified 或 Failed 项须在该切片中处理或上报。
  6. Q22 列为 MCP 与 Skill 切片的安装器验收项：
     1. 两个 `.command` 探测 `claude`、`codex`、`node`，记录 `command -v` 返回的稳定入口（不解析 Homebrew 符号链接的版本目标），且须是存在、可执行的绝对路径（排除 alias、function 与无效路径）；脚本自身验证双击运行时的实际 `PATH`。
     2. Web 入口只用记录的绝对路径，子进程显式设置包含程序目录与必要系统目录的 `PATH`（兼容 `#!/usr/bin/env node` 入口），参数安全传递、不拼接 shell 命令；不依赖 launchd 默认 `PATH`。
     3. 区分并分别提示「程序未安装」「路径已失效」「执行失败」；路径缺失或失效时提示重新运行 `安装 AI 集成.command`，不猜测目录、不静默换用其他程序、不解析 nvm 配置。
     4. 重新运行脚本只更新路径记录，不覆盖用户已有的其他 MCP 或 Skill 配置。
     5. 验收须从 launchd 启动的正式安装版实测 Web 入口为 Codex 安装 MCP 与 Skill，记录 Verified 或 Failed（Claude Code 不测试，标记 Unverified）；不实现常见目录自动搜索、登录 shell 解析或自定义 Node 版本管理器。
- 来自 [技术选型确认](13-tech-selection.md) 第三轮 Q24–Q26：AFK 规则须强制要求 agent 在 `server/`、`web/` 新建目录、文件或类型前先读 [代码结构与复用规范](../../../docs/engineering/code-structure.md)，并遵守其中的分包与复用约束：后端按业务模块 + Controller → Service → Mapper 分层，前端按 feature 组织；HTTP 请求与响应直接用生成模型，不另写同形 DTO/VO；生成代码与手写代码隔离、不手改生成文件；不预建空目录、样板文件、`BaseController`/`BaseService`、通用 CRUD 包装器、全局状态库或重复的工具与组件；复用前先检查现有实现。Lombok 与 `record` 分工见 Q23 第 9 条。code-review 的 Standards 轴以该规范为依据之一。
- 来自 [技术选型确认](13-tech-selection.md) 第四轮：
  1. Q29 Skill 与 MCP 只用 Codex 验收：安装、注册、工具发现、调用、权限校验、异常处理与 Skill 触发和执行，都用真实 Codex 客户端加实际运行的 Planloom 服务验收，不以 Mock 或配置文件检查判定成功。不安排 Claude Code 测试，不编写 Claude Code 专用用例，不要求 Claude Code 验证结果；Claude Code 的安装支持保留，兼容性一律标记 Unverified，不得宣称通过验收。
  2. Q28 测试隔离：Vitest 测试放在被测源码旁，收集范围 `src/**/*.test.{ts,tsx}`；Playwright 只收集 `web/tests/`（`testDir: './tests'`）。
  3. Q27 模块命名：以 [代码结构与复用规范](../../../docs/engineering/code-structure.md) 第 2 节为唯一清单。
- 来自 [技术选型确认](13-tech-selection.md) 第五轮 Q30：MCP 与 Skill 切片的评估执行器只用真实 Codex 客户端（`codex exec --json`，依据 JSONL 轨迹与服务端结果判定），不运行 `skill-creator` 的 `claude -p` 脚本或 `mcp-builder` 的 Anthropic API 脚本；复用 `evals/evals.json` 与 MCP 问题集；优先复用已验证的 Codex 原生评估工具，否则只写最小运行脚本（读用例、执行 Codex、保存轨迹、检查断言），不开发通用 Agent 评估框架；每个用例用独立临时规划空间与数据库，不修改真实用户数据；用最小必要权限，不默认使用 `--dangerously-bypass-approvals-and-sandbox`；保存每个用例的结果、失败原因与必要轨迹，支持重复评估。MCP 评估覆盖工具发现、真实调用、参数校验、权限拒绝、服务不可用、版本冲突与业务结果。
- 来自 [技术选型确认](13-tech-selection.md) 第五轮 Q31：
  1. 测试隔离为所有切片的必测前置：Spring Boot、CLI、`planloom-mcp`、`planloom-integrations` 支持 `PLANLOOM_HOME`，设置后只用指定目录、无效时明确失败、不回退真实目录；每个测试使用独立的配置目录、规划空间、SQLite 数据库、端口、MCP 令牌、日志与快照；启动前验证配置路径与服务身份，结束后清理临时服务，不停止或修改真实运行实例；正式安装版与 LaunchAgent 不设置 `PLANLOOM_HOME`。
  2. Codex 评估隔离：MCP 临时注册并传递测试 `PLANLOOM_HOME`；Skill 放在测试工作目录 `.agents/skills/` 并用 `-C` 指向；评估前核验实际加载的 Skill 与 MCP，存在用户级同名 Skill 干扰时不判通过，必要时改用测试 `HOME` 与 Codex 配置环境；独立 `CODEX_HOME` 的认证须实测并经正常授权解决，不复制真实凭据；只读场景用 `-s read-only`，写入测试限制在临时工作区，MCP 写入只连测试数据库。
  3. 安装器测试隔离：临时 `HOME` 与 `CODEX_HOME`，先实测 `codex mcp add/get` 的读写位置与行为；覆盖同名冲突、重复安装、符号链接、路径失效与结果核验；Web 子进程继承测试环境；不修改真实 Codex 配置与 `~/.agents/skills/`。
  4. 真实环境安装验收（Q22 第 12 条）：执行前必须单独取得用户明确确认；未获确认不执行任何真实安装、覆盖、删除或修复，结果标记 Unverified；获授权后遵守幂等与不覆盖规则，并报告修改范围与最终配置状态。
- 来自 [技术选型确认](13-tech-selection.md) 第六轮 Q32–Q36：图结构、排程冲突与状态转换不引入图库、求解器、规则引擎或状态机框架。必测项：任务依赖、任务父子与阶段先后的环检测（自环、指向祖先或后代、跨目标的环、批量变更共同形成的环，有环时整体回滚）；校验与写入位于同一 Spring `IMMEDIATE` 写事务，代码中不重复执行 `BEGIN IMMEDIATE`（**Unverified**，由本切片验证）；依赖只按直接前置判定，前置未完成时即使同日更早安排也报告「依赖不满足」，前置已取消时带「依赖已取消」标记；发布时以最新状态重新校验；非法状态转换返回明确业务错误。
- 来自 [数据库设计](14-database-design.md) 第一轮至第三轮（结构草案见 [schema-draft.sql](../assets/schema-draft.sql)，以定稿后的 `docs/design/database/schema.md` 为准）：
  - 后端第一个切片：显式注册 MyBatis-Plus 内置的 `DefaultIdentifierGenerator(1, 1)`；读池、写池与 Flyway 用的原始数据源都启用外键；约束违例经 Spring + MyBatis 后统一是 `UncategorizedSQLException`，业务错误翻译须沿 cause 链找到 `SQLiteException`，按 `getResultCode()` 与消息标记（如 `SEGMENT_OVERLAP`）映射。
  - 必测项（数据库只是兜底，服务层逻辑须实测）：
    - 业务日固化（向前、向后连续，以及配置变更生效日期的校验）；
    - 作息例外按新配置重新解析；
    - 归属区间维护、物化、更正的应用顺序与持续生效；
    - 执行时段的重叠与运行中计时，计划外活动的连带作废与恢复；
    - 同字段冲突检测（`field_revision` 与 `baseVersion` 取交集）；
    - 幂等重放，含资源已删除；
    - 待确认变更确认时的重新校验与失效；
    - 永久删除矩阵与 `field_revision` 清理；
    - 统计去重，以及「未记录」不等于 0。
- 来自 [数据库设计](14-database-design.md) 定稿：Flyway `V1` 以 [schema.md](../../../docs/design/database/schema.md) 为准编写，[schema-draft.sql](../assets/schema-draft.sql) 是与之一致的 SQL 草案，数据库级回归可复用 [schema-checks/constraints.sh](../assets/schema-checks/constraints.sh)。补充必测项：作息例外锚定的解析与变更预览（只改时区、日界提前与推后、首末段无效、内部缺口与重叠、单时段全天、夏令时 Gap 与 Overlap，用例见 [exception-anchor.jsh](../assets/schema-checks/exception-anchor.jsh)）；递归 CTE 经 MyBatis XML 在 Spring `IMMEDIATE` 事务内与写入同一连接、无重复 `BEGIN`、并发写入不能绕过、批量成环整体回滚；`schema.md` 第 8 节列出的全部 Unverified 项。
- 来自 [核心页面效果图](16-core-page-visuals.md) 的设计方法调整（2026-11-15）：像素比对中的「设计 PNG」指 OpenPencil 导出图 `docs/design/frontend/exports/<page>-<宽度>.png`，不是 `reference/` 下的 ChatGPT 效果图；页面以导出图定稿。
- 来自 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md)（2026-11-16）：
  - 浮层与弹窗的交互行为以 Components 页 Dialog/Confirm、Popover/Panel 的组件说明为规格，由 `web/tests/` 的 Playwright 测试验收，例如 Esc 关闭后焦点回到触发元素、编辑型有未保存修改时点击外部不关闭、提交中主按钮禁用并防重复提交；动效时长按 CSS 数值核对，不做像素比对。
  - 数值与日期用 PingFang SC 默认比例数字，不加 `tabular-nums`（ADR 0003）。
  - 每次从 `.fig` 导出设计 PNG 后运行 `docs/design/frontend/tools/check-text.mjs`。
- 来自 [day-review 设计](31-day-review-design.md) 2026-11-16 用户决定：[页面布局与滚动规范](../../../docs/design/frontend/page-layout.md) 的侧栏吸附（短侧栏吸顶、长侧栏双向吸附、距视口上下各 16px、顶部导航不固定）列入前端切片的验收，规范中的 Playwright 条件在 1440×900 与 1366×768 两个视口、每个适用页面上运行；实现手段由开发阶段决定，不得以栏内滚动条代替吸附。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第一轮 Q3、Q11–Q17（2026-11-18 用户确认，不可降级，见 [ADR 0012](../../../docs/adr/0012-result-wrapper-and-api-model-naming.md)）：
  1. AFK 规则写入强制约束：所有业务 API 成功响应用 `com.planloom.common.result.Result<T>`，不另建包装类、不用 `Result<Object>`/原始类型/Map 绕过；错误用契约生成的 `Problem`（`application/problem+json`），全局异常处理覆盖业务异常、参数校验、JSON 解析与 Spring Security 拒绝，保留真实状态码；类命名 DTO/VO 后缀、Entity 无后缀，生成模型只在 `com.planloom.generated.model`，不手写重复模型（[代码结构与复用规范](../../../docs/engineering/code-structure.md) 第 3 节第 4、7、8 条）。
  2. 契约生成验收（后端第一个切片与前端第一个切片）：生成的 Java `*Api` 接口返回 `ResponseEntity<Result<XxxVO>>`、不存在独立 Java 包装类；`Result<T>` 映射所用的生成器配置或定制模板纳入版本管理并有回归验证；`openapi-request-validator-mockmvc` 覆盖成功、各类错误与 `202` 路径；Orval hook 返回完整包装类型且 mutator 不隐式解包；DTO/VO 名称落到 Java、TS 与 Zod 生成结果；Redocly 规则校验 `security` 与 `x-mcp-tool` 一致、2xx 响应引用 `*Result` schema。
  3. MCP 切片验收：读取工具返回 `data`，写入工具以 `outcome` 区分 `APPLIED`/`PENDING_CHANGE`，错误保留 `Problem.code` 与细节并以 `isError: true` 返回，`202` 不被视为变更已生效；只用真实 Codex 验收。
  4. code-review 的 Standards 轴把以上约束与 ADR 0012 作为检查依据：出现独立响应包装类、绕过泛型、手写与生成模型同形的 DTO/VO、命名不合后缀规范、mutator 隐式解包或统一返回 `200` 均判为违规。
  5. 权限验收：未声明 `x-mcp-tool` 的业务 operation 以真实 HTTP 测试证明拒绝 MCP 令牌，无效 MCP 令牌不回退为 Web 渠道。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第二轮 Q19–Q25（2026-11-18 用户确认），列入对应切片的验收：
  1. 聚合读取一致性：一次页面聚合读取在同一只读事务内完成（经 ADR 0005 的读池路由）、用统一的当前时刻；读取未来日期不固化业务日；无 N+1 查询。
  2. 预览确认一致性：执行时在同一写事务中重新检查相关对象版本、影响范围与业务条件，预览之后新增或删除关联对象、业务影响与预览有实质差异时拒绝并要求重新预览；预览不写业务数据与修订记录。
  3. 字段级差异来源：按字段计算 `sources`、去重并按首次发生排序，恢复到基准值的字段不显示差异，来源只依据修订记录。
  4. `allowedActions`：枚举值、结合渠道权限（MCP 读取不暴露 Web 专属动作）、写入时仍完整校验；跨业务日、计时变化、写入成功或版本冲突后刷新读取模型。
  5. 状态转换只经动作 operation，`PATCH` 带 `status` 或借字段组合绕过重大操作确认的请求被拒绝。
- 来自 [API 草案与 MCP 工具映射](15-api-draft.md) 第四轮 Q30：按渠道拆分的 operation 以真实 HTTP 测试验收——Web 专属与 MCP 专属 operation 互相拒绝对方凭据；请求含不属于该 DTO 的字段时返回 `400 VALIDATION_FAILED`，不静默忽略；两个渠道写同一对象共享版本号与同字段冲突检测。
- 来自 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第二轮（2026-11-19 用户确认）：
  1. 服务正常启动时的数据库升级沿用 `useExistingPlanningSpace` 的安全边界（第二轮 Q16）：迁移前用 `VACUUM INTO` 生成唯一命名的临时备份并做完整性检查；Flyway 只 `validate` 与 `migrate`，不自动 `clean`、`repair` 或改写迁移历史；迁移后做 `integrity_check`、`foreign_key_check` 与结构检查；成功后移除临时备份，移除失败或迁移失败时不开放业务 API，并报告恢复文件的位置；数据库版本高于程序或无法读取时拒绝启动业务 API，不自动修复。
  2. 启动时的恢复与清理：识别中断的初始化与升级（以真实目录、数据库与迁移历史为准）；处理 `snapshot_state` 中遗留的失效状态并清理受控的快照临时文件；初始化第 4 步已提交但数据源未切换时识别为已完成。
  3. 实现切片的验收项：第一轮 Q6 与第二轮 Q20 的必测场景（见 ticket 52 Answer），以及快照生成的最终检查、正式文件替换与标记失效的业务事务之间的互斥；`code-structure.md` 第 13 条第 7、8 项（快照 Bean 拆分与外部操作超时）。
  4. 只读打开已有 SQLite 数据库的方式须实测不产生 WAL、SHM 文件且能读到已提交的 WAL 内容（Unverified）。
- 来自 [契约草案：setup、settings、snapshot 与 integration](52-contract-setup-settings.md) 第三轮（2026-11-19 用户确认），须写入对应实现切片的验收条件，不得遗漏：
  1. **已知问题**：契约探针的 `ChannelFilter` 对无效 MCP 令牌返回 403，契约要求 401 `MCP_TOKEN_INVALID` 并带 `WWW-Authenticate`、不回退为 Web 渠道（ticket 48 Q10）。请求防护切片须修正，并以真实 HTTP 测试覆盖全部 operation（含健康检查）。
  2. 快照发布按 `schema.md` `snapshot_state` 状态规则：短写事务内复核失效序号、原子替换、按条件清除；须实测各中断位置的恢复（替换前、替换后提交前、提交后），文件替换成功而提交失败时保留失效状态；异常退出后清理受控的临时 HTML 与临时备份文件。
  3. 临时迁移备份移除失败的恢复（schema.md `planning_space` 说明）：持久化已完成步骤、不开放业务 API、`resumeSetup` 只继续清理、用户已手动移除时核实后完成、异常退出后不重复备份或迁移、只清理可可靠识别的受控备份。
  4. 本 ticket 依赖 [MCP 与 Skill 评估种子数据](53-mcp-eval-seed-data.md) 的评估方案设计，不要求业务代码实现前完成真实评估；53 不得反向依赖本 ticket。
- 来自 [MCP 与 Skill 评估种子数据](53-mcp-eval-seed-data.md)（2026-11-19 用户确认），列入 MCP 与 Skill 切片及后端第一个切片的验收：
  1. 测试业务时钟（[ADR 0013](../../../docs/adr/0013-test-business-clock.md)）：业务当前时刻只来自注入的 `Clock`，每次请求取一次；`MetaObjectHandler`、数据库默认值与后台业务任务不得绕过；`test-clock.json` 的 `FIXED`/`RUNNING` 模式、`RUNNING` 沿用运行锚点、只允许向前、线程安全、文件无效时在业务处理前失败；安装版发现该文件或变量即拒绝启动；不接管雪花 ID 与各类超时。
  2. 种子模板（第二轮 Q5）：构建器经正式 API 构建完整世界与空白世界；缓存键含 schema 版本、种子定义哈希、后端构建指纹、构建器指纹及影响构建的时间与配置；正常停服并处理 WAL 后从一致状态复制；克隆时按用例重新生成令牌、端口并绑定路径。
  3. 环境叠加层（第三轮 Q11）：`DEGRADED` 须实测服务能启动并报告该状态，不成立时更换真实故障条件，不得把启动失败当作通过；令牌无效核对 HTTP 401 与 MCP `isError` 的实际映射。
  4. 续接探针（第三轮 Q15）：先实测 `codex exec resume --json` 对工作目录、沙箱、Skill、MCP 与 JSONL 的继承；不成立时多轮场景标记 BLOCKED（评估基础设施失败），不退回单轮竞态注入。
  5. 判定（第一轮 Q3、第三轮 Q12、Q14）：确定性投影与期望快照比对；核对非预期写入及副作用，读取 API 无法观察的副作用记为验证盲区；区分契约工具清单、MCP 实际暴露与 Codex 实际发现的工具，无完整发现证据时如实记录边界。
- 来自 [设计缺口补画](54-design-gap-fill.md) 批次 1（2026-11-19 用户决定）：settings「服务异常」（`DEGRADED`）照常显示规划空间路径，因此 `getPlanningSpace` 在数据库不可用时不得依赖数据库，路径从应用配置读取；未初始化时业务路由（含 `/settings`）进入 `/setup`，已打开的页面收到 409 `NOT_INITIALIZED` 时整页提示「规划空间尚未初始化」（无顶栏）。
- 来自 [设计缺口补画](54-design-gap-fill.md) 批次 2（2026-11-19 用户决定）：stats 分类占比由 `shareBasisPoints` 四舍五入到 0.1% 显示，不为凑 100% 调整，环形图按各项 `actualSeconds` 之和画构成，中心与计划内/计划外构成用去重总量，`overlapSeconds > 0` 时显示共享投入说明；日视图用 `recordedBucketCount`，不画记录日均线。作息页保存按周模板、作息设置、复习默认间隔分别记录结果，重试只提交失败的对象。`confirmPendingChange` 返回 200 时按 `data.status` 显示，`INVALIDATED` 不提示成功；rules 页的新规则提议来自 `RuleListVO.newRuleProposals`，显示在规则列表上方单独分区。已停用活动标签在行内提供「恢复启用」（`enableActivityTag`），409 同名冲突时不合并、不改名。

## Answer

> 部分已被取代（2026-11-21）：与 `/setup`、初始化、初始化接续、接入已有规划空间或 `NOT_INITIALIZED` 有关的结论已由 [ADR 0015](../../../docs/adr/0015-planning-space-auto-provisioning.md) 与 [加减法讨论](../../planloom-trim/issues/01-trim-grilling.md) 需求 1 取代。

2026-11-19 用户确认第一轮 Q1–Q5 和第二轮 Q6–Q8。

### 自主实现规则

1. **冻结契约缺陷（Q2）**：在本地实现票跟踪器新建 `Status: needs-triage` 的票，记录冻结版本、operation、最小复现、预期与实际结果、受影响的验收项及依赖。暂停依赖该决定的工作，继续可独立推进的票。实现偏离有效契约时修正实现并复验。确认是冻结契约缺陷时，保持契约、生成模型与业务语义一致，等待现有 HITL 契约变更流程。契约生成与验证沿用 [ADR 0006](../../../docs/adr/0006-openapi-contract-and-toolchain.md)、[ADR 0012](../../../docs/adr/0012-result-wrapper-and-api-model-naming.md) 和 [契约生成探针](47-contract-codegen-probe.md) 的必需配置。
2. **实现约束**：沿用 [代码结构与复用规范](../../../docs/engineering/code-structure.md)、[技术选型确认](13-tech-selection.md) 和 `AGENTS.md` 的强制条款。新建 `server/`、`web/` 下的目录、文件或类型前先读结构规范。业务写入随功能实现适用的权限、版本、幂等、事务及审计，业务时刻取注入的 `Clock`。`code-review` 的基线为集成分支起点，Standards 轴核对已定规范，Spec 轴核对切片 spec 与票据。
3. **截图容差与溢出（Q3）**：前端首片在固定 macOS、锁定版 Playwright Chromium、PingFang SC 字体和已验证字重、DPR、视口及测试数据的条件下，以已确认的 OpenPencil 导出 PNG 为参考。用重复截图和已知布局偏移校准 `pixelmatch`，保留差异图、环境与阈值，证明门槛能捕捉用于校准的偏移。数值由实测决定。同一 Playwright 页面用例在 `1440×900`、`1366×768` 各自独立保存 `document.documentElement.scrollWidth - document.documentElement.clientWidth`，两个期望快照均为 `0`。侧栏吸附等行为按[页面布局与滚动规范](../../../docs/design/frontend/page-layout.md)单独核验可观察输出。
4. **主题令牌一致性（Q4）**：`planloom.fig` 或 `tokens/theme.css` 变更时及最终集成验收时，用锁定版 OpenPencil 重新导出到临时输出，与受版本控制的 `theme.css` 逐字节比较。当前用 OpenPencil `0.16.0` 运行 `openpencil tokens docs/design/frontend/planloom.fig --format tailwind` 并对照文件，差异为空。视觉门槛和页面运行时检查留待实现实测。
5. **Codex 审批（Q5）**：隔离的非交互评估仅对临时注册的 Planloom MCP 设置 `default_tools_approval_mode="approve"`，按探针要求关闭 `codex exec` 的 stdin。正式安装器沿用客户端官方 CLI 并保留用户原有的审批设置，以正常审批流程验证调用。真实环境安装仍需按 [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md) 单独授权，缺授权的验收记为 Unverified。Claude Code 保留安装支持，兼容性记为 Unverified。

### 交付切片与测试 seam 初案（Q1、Q6–Q8）

五片均为有可观察结果的集成里程碑。表中的依赖描述整片验收的前置条件，`/to-tickets` 再按实际依赖划出可独立推进的实现票。完整产品在 S5 做正式安装和全局验收。

| 切片 | 交付边界与整片验收前置 | 测试 seam 初案 |
|---|---|---|
| S1 核心闭环 | 首片。Web 初始化规划空间，初始化后动态激活数据源与 MyBatis-Plus，接入同版本已有空间，使用正式 Flyway、业务时钟和请求防护。配置作息并启用生活标签的「纳入计划与记录」，测试以 MCP Bearer 经真实 HTTP `replaceDraft` 创建含生活计划项的草稿，在 Web 审核、发布为正式计划，推进到对应业务日期后开始、停止计时并读取结果。覆盖首片的日计划、草稿、计划版本、执行及作息能力。`TASK` 计划项随 S2 验收，`REVIEW` 计划项随 S3 验收。 | `/setup` 后不重启即可读写；生成契约与 MSW 兼容；真实 HTTP 渠道、认证和请求防护（含无效令牌的 `401 MCP_TOKEN_INVALID`）；MockMvc 加真实 SQLite 验证日界、作息、发布事务、草稿版本与幂等、时段重叠和并发计时；打包 JAR 的 Playwright 验收首条完整路径、视觉与保存反馈。 |
| S2 目标、任务、规则与决策 | 依赖 S1 的运行与日计划基础。交付目标、阶段、里程碑、任务、规则、决策和待确认变更，接通任务可排程、归属和任务计划项。任务完成确认、撤销完成、复习默认间隔与相应复习序列的开启或作废、`completePlanItemWithTask` 同片验收。 | 经真实 HTTP／MockMvc 校验归属、图约束、预览依据、提议生效或失效、同字段冲突、组合完成和复习序列的事务回滚。Playwright 验收任务及目标入口、规则、决策、提议审核和完成确认。 |
| S3 复盘、复习与统计 | 依赖 S1 的日计划与执行事实、S2 的目标归属与复习序列。交付 `day-review`、复盘确认、复习可排程与达标／撤销、复习计划项，以及历史查询与统计。审计记录在各业务写入所在切片落地。S3 验收跨片读取，涉及 S5 才开放的永久删除场景在 S5 联验。 | 真实 SQLite 上经 API 验证复盘仅记录确认、轮次顺序与幂等、跨业务日与归属口径、统计去重、未记录与零、变更历史分页与性能。Playwright 验收复盘和统计页及关联操作。 |
| S4 MCP 与 Skill | 真实业务评估依赖 S1–S3 的 API。交付 TypeScript stdio MCP、Goal Planning、Plan Tomorrow 与内部 Review Scheduler、共用 AI 安装器及隔离验收。覆盖冻结契约的 51 个工具、已确认的 46 个 Skill 用例、工具发现、异常与触发用例；真实环境正式安装版另在 S5 联验。 | 正式 API 构建隔离种子，真实 Codex → MCP → HTTP → Planloom。比对 JSONL、回答与服务端结果的确定性投影；核对实际工具暴露与发现范围，验证续接和异常环境。隔离环境走安装器正常入口，验证路径、冲突、重复执行及安装后核验。 |
| S5 快照、本地服务与全局验收 | 依赖前四片已集成。交付 HTML 只读快照、正式安装包和两个 `.command`、`planloom start`／`stop`／`status`、启动方式切换、已有规划空间的升级与恢复。完成跨片快照触发、连接状态、正式安装版及全局回归，包含从 launchd 启动的正式安装版经 Web 安装 AI 集成的联合验收。 | 从打包与 CLI／Web 正式入口验证 macOS 运行、升级备份及恢复、路径与权限。验证快照内容转义、禁用备注、并发和中断恢复、失效与残留、服务停止后直接打开文件。通过最终集成检查全部页面、渠道和真实业务链路。 |

**永久删除与快照（Q7）**。按 [数据库设计的 `snapshot_state` 触发表](../../../docs/design/database/schema.md#snapshot_state) 将会标记快照失效的永久删除对应的预览（契约有定义时）、执行、同事务失效标记、提交后刷新和残留提示一起交付到 S5。作废、恢复及无需触发快照的删除随各业务切片交付。正式计划发布、计划层修改与复盘确认先在各自切片验收业务结果，在 S5 联验对应的快照刷新行为。触发清单以数据库设计原表为准。

**测试与交接（Q8）**。用 Expect Test 比较确定性、可观察的结果与版本控制中的期望，审阅期望变动。事务、版本与幂等优先经 MockMvc、真实 SQLite 与正式 Flyway 验证。渠道与请求防护用真实 HTTP。跨层与浏览器行为用打包后的 JAR、独立规划空间和 Playwright。各片按 `PLANLOOM_HOME` 等已定边界隔离测试数据和服务。`/to-spec` 确认具体测试 seam，并把[实现阶段验收清单](../assets/implementation-acceptance.md)与本票 Comments 的必测项逐项落到切片，跨片项登记交付与联验位置。`/to-tickets` 再确认实现票及依赖。运行结果在对应切片记 Verified、Failed 或 Unverified，并附证据或具体缺口。
