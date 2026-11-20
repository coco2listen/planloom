<!-- project-index:begin -->
<!-- 本区域由 project-index 根据实际文件生成；区域外的内容不会被改动。 -->
# 临时资料（.scratch/）

> 上级：[项目文档导航](../INDEX.md)

`.scratch/` 中的临时需求、讨论稿与研究资料；`.scratch/` 内不写索引，由本文件导航。

## `.scratch/openapi-decoupling/`

- [前后端代码与接口契约解耦及代码规范整改](../../.scratch/openapi-decoupling/spec.md)：将接口契约降为纯设计文档、前后端停用代码生成改为按模块手写模型与接口代码，并统一 Controller 注解、Javadoc、格式化门禁与 VS Code 问题清理的需求规格。

## `.scratch/openapi-decoupling/issues/`

- [01: 文档与 ADR 改为“契约只是设计文档”](../../.scratch/openapi-decoupling/issues/01-docs-and-adr.md)：新写 ADR 取代 ADR 0006，并同步 ADR 0010、ADR 0012、代码结构规范与 AGENTS.md，确立契约仅为设计文档的工单。
- [02: 检查工具接入（只报告）、Spring Boot 4.1.3 与 ECJ 基线](../../.scratch/openapi-decoupling/issues/02-check-tooling-and-baseline.md)：以只报告模式接入 Spotless、p3c-pmd 与 -Xlint，升级 Spring Boot 4.1.3，提交共享 VS Code 配置并统计 ECJ 问题基线的工单。
- [03: `@McpTool` 声明调用方权限](../../.scratch/openapi-decoupling/issues/03-mcp-tool-annotation.md)：用 Controller 方法上的 @McpTool 注解替代读取契约来构建 Web/MCP 调用权限表的工单。
- [04: 手写公共错误模型](../../.scratch/openapi-decoupling/issues/04-common-error-model.md)：把 Problem 与 ProblemCode 改为公共异常包中手写源码且错误响应保持不变的工单。
- [05: settings 与 setup 模块手写模型](../../.scratch/openapi-decoupling/issues/05-settings-setup-models.md)：settings 与 setup 模块改用按 dto/vo/enums 分目录手写的 record 模型的工单。
- [06: schedule 模块手写模型](../../.scratch/openapi-decoupling/issues/06-schedule-models.md)：schedule 模块改用手写模型并保持两个 PATCH 接口 JsonNullable 语义的工单。
- [07: dayplan 与 execution 模块手写模型](../../.scratch/openapi-decoupling/issues/07-dayplan-execution-models.md)：dayplan 与 execution 模块一并改用手写模型并保持五个 PATCH 接口语义的工单。
- [08: 移除后端代码生成和契约校验](../../.scratch/openapi-decoupling/issues/08-remove-backend-codegen.md)：移除后端 openapi-generator、生成模型包与契约校验依赖并验证后端不读契约的工单。
- [09: Controller 统一使用 `@Operation` 注解样式](../../.scratch/openapi-decoupling/issues/09-controller-annotations.md)：所有 Controller 改为 @Operation 加类级 /api 前缀与专用映射注解样式的工单。
- [10: 按阿里巴巴规范补齐 Javadoc](../../.scratch/openapi-decoupling/issues/10-javadoc.md)：按阿里巴巴规范为类、接口方法、Controller 方法、枚举与常量补齐中文 Javadoc 的工单。
- [11: 格式化、警告修复与门禁正式启用](../../.scratch/openapi-decoupling/issues/11-format-warnings-gates.md)：统一格式与换行、修复弃用 API 与空指针警告并把 Spotless 与 p3c 改为阻断门禁的工单。
- [12: 前端公共请求层改造与 settings、setup 接口手写](../../.scratch/openapi-decoupling/issues/12-web-http-settings-setup.md)：前端公共请求层改为手写共用请求函数并手写 settings、setup 接口代码的工单。
- [13: 前端 schedule 接口手写](../../.scratch/openapi-decoupling/issues/13-web-schedule.md)：前端作息页面改用手写请求函数、类型、hooks 与 zod 校验的工单。
- [14: 前端 dayplan 与 execution 接口手写](../../.scratch/openapi-decoupling/issues/14-web-dayplan-execution.md)：前端日计划、草稿、执行页面及共用布局改用手写接口代码的工单。
- [15: 移除 Orval，验证代码不再依赖契约](../../.scratch/openapi-decoupling/issues/15-remove-orval-and-verify.md)：删除 Orval 并在移走契约文件的状态下验证前后端全量构建与测试的工单。

## `.scratch/planloom-clarify/`

- [Planloom 需求澄清](../../.scratch/planloom-clarify/map.md)：需求澄清 wayfinder map：终点七项产物、全局约定、已决事项索引、待细化事项与排除范围。

## `.scratch/planloom-clarify/assets/`

- [实现阶段验收清单](../../.scratch/planloom-clarify/assets/implementation-acceptance.md)：逐场景登记 S1–S5 的交付和最终联验，覆盖澄清验收项与切片决策票 Comments，保留运行时验证状态和证据。
- [Planloom 需求事实清单](../../.scratch/planloom-clarify/assets/requirements-inventory.md)：从需求原文梳理的 Web 操作、候选页面、MCP 读写与禁止事项、Skill、核心实体及 20 个需求疑点，附原文行号。
- [Planloom 页面清单与 sitemap](../../.scratch/planloom-clarify/assets/sitemap.md)：Web 各页面的路由、设计画板与一句话职责，以及主导航、默认入口、离线 HTML 快照与三个核心页面。

## `.scratch/planloom-clarify/assets/api-coverage/`

- [dayplan、execution、dayreview 契约覆盖对照](../../.scratch/planloom-clarify/assets/api-coverage/dayplan-execution-dayreview.md)：day-plan、day-draft、day-review、day-versions 四页 88 张画板与 dayplan、execution、dayreview 契约 operation、DTO/VO 的逐项覆盖对照，含设计缺口、待对账事项与 ticket 15 Comments 的去向。
- [契约冻结覆盖验收总表](../../.scratch/planloom-clarify/assets/api-coverage/freeze-acceptance.md)：汇总 openapi.yaml 1.0.0 冻结时各页画板数、五张模块覆盖表的状态计数、167 个 operation 的覆盖归属、权限、幂等与静态门禁结果。
- [goal、task、pendingchange、decision 契约覆盖对照](../../.scratch/planloom-clarify/assets/api-coverage/goal-task-pendingchange-decision.md)：goal-detail、task-detail、task-list、goal-list 与 rules 决策区画板对 goal、task、pendingchange、decision 契约 operation、DTO/VO 的逐项覆盖对照，含 ticket 15 Comments 落实、设计缺口与后续验证事项。
- [前端设计与 API 初步覆盖对照](../../.scratch/planloom-clarify/assets/api-coverage/initial-coverage.md)：ticket 15 按 planloom.fig 全部页面画板做的 UI 元素到 operation 的初步覆盖对照，已被五张模块覆盖表与冻结总表取代。
- [schedule、rule、repetition 契约覆盖对照](../../.scratch/planloom-clarify/assets/api-coverage/schedule-rule-repetition.md)：schedule、rules 规则区与复习达标入口画板对 schedule、rule、repetition 契约 operation、DTO/VO 的逐项覆盖对照，含 ticket 15 Comments 落实、设计缺口与后续验证事项。
- [setup、settings、snapshot、integration 契约覆盖对照](../../.scratch/planloom-clarify/assets/api-coverage/setup-settings-snapshot-integration.md)：初始化、设置页、HTML 快照、AI 集成与永久删除残留弹窗的画板元素到 operation 与 DTO/VO 的覆盖对照及设计缺口。
- [stats、audit 契约覆盖对照](../../.scratch/planloom-clarify/assets/api-coverage/stats-audit.md)：stats 页面与 goal-detail、task-detail、rules 变更历史画板到 getStats、listEntityHistory 的字段级覆盖对照，以及交契约冻结的设计缺口。

## `.scratch/planloom-clarify/assets/contract-probe/`

- [契约生成探针工程](../../.scratch/planloom-clarify/assets/contract-probe/README.md)：契约生成探针一次性工程的目录结构、证据文件与 Maven、Orval、Redocly、Codex 复现命令。

## `.scratch/planloom-clarify/assets/font-probe/`

- [OpenPencil 字体探针（ticket 24 Q12）](../../.scratch/planloom-clarify/assets/font-probe/README.md)：OpenPencil 0.16.0 headless 导出中文的字体探针：PingFang SC 预加载注册脚本、TTC 拆分脚本、渲染截图与已知字体问题。

## `.scratch/planloom-clarify/issues/`

- [01: 页面清单与页面关系](../../.scratch/planloom-clarify/issues/01-page-inventory.md)：决定 Web 全部页面、页面合并与拆分、初始化与服务状态入口，并选定核心页面。
- [02: 用户确认渠道与 MCP 确认依据](../../.scratch/planloom-clarify/issues/02-confirmation-channels.md)：已决定各用户确认动作的渠道、MCP 重大操作经 Web 待确认变更确认的机制与生命周期，以及同字段冲突、初始化数据安全与规则 Web 可改范围。
- [03: 日计划生命周期](../../.scratch/planloom-clarify/issues/03-daily-plan-lifecycle.md)：决定草稿与正式计划的状态机、草稿更新合并、排程冲突的保存策略、正式计划版本与冻结，以及业务日期与日界、业务时区的规则。
- [04: 执行记录与复盘口径](../../.scratch/planloom-clarify/issues/04-execution-and-review.md)：统一执行状态词汇，决定执行记录修正与删除边界、复盘撤销与补做、计时方式及统计口径。
- [05: 目标与任务模型及可改字段](../../.scratch/planloom-clarify/issues/05-goal-task-model.md)：已决定目标、阶段、里程碑与任务的结构关系和状态机，成果证明的记录方式，Web 可改字段、MCP 写入权限、可排程判定与永久删除规则。
- [06: 作息、规则与复习](../../.scratch/planloom-clarify/issues/06-schedule-rules-review.md)：决定作息日期例外与指定日期规则的分工，以及复习间隔调整、复习记录写入与复习在日计划中的形态。
- [07: HTML 快照与本地服务](../../.scratch/planloom-clarify/issues/07-snapshot-and-service.md)：决定 HTML 只读快照的触发节点、粒度、保存位置与内容项，以及本地服务启动、自启与状态检查机制。
- [08: 后端技术栈检索](../../.scratch/planloom-clarify/issues/08-research-backend-stack.md)：已完成的检索：推荐 Spring Boot 4.1.x + SQLite + Flyway + JdbcClient，含乐观锁与幂等键方案。
- [09: 契约工具链检索](../../.scratch/planloom-clarify/issues/09-research-contract-toolchain.md)：已完成的检索：推荐 openapi-generator spring、orval 双客户端、Redocly lint、mockmvc 校验与 oasdiff。
- [10: 前端技术栈检索](../../.scratch/planloom-clarify/issues/10-research-frontend-stack.md)：已完成的检索：推荐 shadcn/ui（Radix）+ Tailwind v4 + TanStack Router/Query 等前端组合及 TS 版本约束。
- [11: MCP 与 Skill 运行环境检索](../../.scratch/planloom-clarify/issues/11-research-mcp-skill-runtime.md)：已完成的检索：推荐 stdio + TS SDK v2，说明 Codex 对 SKILL.md 的兼容范围与 Skill 目录布局。
- [12: 测试与本地运行检索](../../.scratch/planloom-clarify/issues/12-research-testing-local-runtime.md)：已完成的检索：推荐 pixelmatch 比对设计 PNG、临时文件库数据库测试、LaunchAgent 自启与单端口托管。
- [13: 技术选型确认](../../.scratch/planloom-clarify/issues/13-tech-selection.md)：已决定的技术选型：Java 25 + Spring Boot 4.1 + SQLite + MyBatis-Plus + Flyway、契约工具链、前端配套库、MCP 与 Skill 快捷安装、launchd 本地服务、测试基线、精确版本、图结构与状态转换校验方式，及 ADR 0005–0010 的拆分。
- [14: 数据库设计](../../.scratch/planloom-clarify/issues/14-database-design.md)：已决定的数据库设计：雪花 ID、时间与业务日固化、操作记录与字段修订、同字段冲突与幂等、历史目标归属、日计划快照、执行事实、统计口径、待确认变更、决策、作息例外锚定、按模块的表结构与永久删除规则，定稿于 schema.md。
- [15: API 草案与 MCP 工具映射](../../.scratch/planloom-clarify/issues/15-api-draft.md)：用 api-design 与 contract-first 写出 openapi.yaml 草案，并按允许范围映射 MCP 工具。
- [16: 核心页面效果图](../../.scratch/planloom-clarify/issues/16-core-page-visuals.md)：用户确认 goal-detail 效果图为视觉方向（顶部居中导航、待确认变更占左栏等以图片为准），Comments 汇集三个核心页面的设计输入。
- [17: OpenPencil 复现核心页面并提取设计规范](../../.scratch/planloom-clarify/issues/17-core-page-replica.md)：用 OpenPencil CLI 复现 goal-detail 并搭建其状态画板，提取 Components 页与第一版设计变量交用户确认，含复现依据优先级与 PingFang SC 字体验收条件。
- [18: 其他页面效果图](../../.scratch/planloom-clarify/issues/18-other-page-visuals.md)：把其余 11 个画板拆成逐页设计 ticket，按组件复用顺序串行、状态变体按需拆出，并把全部页面复现收窄为跨页一致性收口。
- [19: 跨页一致性收口](../../.scratch/planloom-clarify/issues/19-full-replica.md)：跨页一致性收口（已确认关闭）：page-day 令牌保持共存的决定、Components 审查与 Switch/Tooltip/Chart-Legend 对齐、TopBar 规则徽标隐藏变体、goal-detail 快照残留画板、覆盖与全量检查结论。
- [20: 契约对账与冻结](../../.scratch/planloom-clarify/issues/20-contract-freeze.md)：逐页核对 API 覆盖页面需求，解决前后端冲突并冻结 openapi.yaml。
- [21: Skill 草稿与评估用例](../../.scratch/planloom-clarify/issues/21-skill-drafts.md)：确认 Goal Planning、Plan Tomorrow 与内部 Review Scheduler 的草稿、Codex 评估用例、断言和触发边界。
- [22: 自主实现规则与交付切片](../../.scratch/planloom-clarify/issues/22-afk-rules-and-slices.md)：定稿冻结契约缺陷上报、截图容差与溢出、主题令牌校验、Codex 审批规则，以及五个交付切片和测试 seam 初案。
- [23: MCP 传输探针验证](../../.scratch/planloom-clarify/issues/23-mcp-transport-probe.md)：用最小探针验证 Codex 是否限制 stdio MCP 进程访问本机 Spring Boot，结论交给技术选型确认。
- [24: 前端组件库与 UI 相关选型确认](../../.scratch/planloom-clarify/issues/24-ui-stack-selection.md)：确认组件库与底座、主题 token 链路、图标、日期选择器、界面字体及日计划缩略时间轴实现等直接影响核心页面效果图的前端选型。
- [25: MyBatis-Plus 动态初始化与 Java 25 组合探针](../../.scratch/planloom-clarify/issues/25-mybatis-plus-dynamic-init-probe.md)：已完成的 AFK 探针：用真实 SQLite 与 Flyway 验证 MyBatis-Plus 在 Java 25、Spring Boot 4.1 下的动态初始化、乐观锁、事务、只读事务路由与 SQLITE_BUSY 处理，含 Verified/Failed/Unverified 结论。
- [26: day-plan 设计](../../.scratch/planloom-clarify/issues/26-day-plan-design.md)：已确认 day-plan 默认页面：全宽日期工具栏加三栏对齐的版面、双轨缩略时间轴、类别色与状态色分工、计划项行与任务详情结构、页面级令牌及新增组件；状态变体拆至 ticket 28。
- [27: day-draft 设计](../../.scratch/planloom-clarify/issues/27-day-draft-design.md)：已确认 day-draft 默认页面：沿用 day-plan 三栏并以审阅面板为右栏、以最近一次 AI 更新前的修订为差异基准、差异标记与排程冲突的视觉区分、不显示内部修订序号及新增组件；状态变体拆至 ticket 29。
- [28: day-plan 状态变体](../../.scratch/planloom-clarify/issues/28-day-plan-state-variants.md)：已定稿 day-plan 的 25 张状态变体：空状态与草稿入口、过去与未来日期、未结束计时、作息未配置、不可排程、连接与保存状态、同字段冲突、复习与生活计划项、各类确认与表单弹窗；day-plan 达到页面确认标准。
- [29: day-draft 状态变体](../../.scratch/planloom-clarify/issues/29-day-draft-state-variants.md)：已定稿 day-draft 的 19 张状态变体：可发布与发布确认、版本变化重新审核、拒绝确认、过期只读、差异关闭与从未被 AI 更新、不可排程与作息未配置、新增与编辑表单、裁决标记、同字段冲突、连接与保存状态、加载中；day-draft 达到页面确认标准。
- [30: Components 组件集布局溢出修复](../../.scratch/planloom-clarify/issues/30-components-layout-overflow.md)：修复 Components 页 Field/Input 等组件集自动换行后容器高度不增长、内容压住下一分区的问题，以及 Dialog/Confirm 无页脚说明时按钮靠左的缺陷，并排查同类问题，保持组件与实例关系。
- [31: day-review 设计](../../.scratch/planloom-clarify/issues/31-day-review-design.md)：在 OpenPencil 中设计复盘页：复盘确认两态、未结束计时提醒、执行事实核对与修正，并决定计划外活动复习达标的入口。
- [32: day-versions 设计](../../.scratch/planloom-clarify/issues/32-day-versions-design.md)：设计日计划的版本历史与比较覆盖层，决定它与 Popover/Panel 侧边面板规范的统一方式和版本比较对象。
- [33: task-detail 设计](../../.scratch/planloom-clarify/issues/33-task-detail-design.md)：设计任务详情页：可改字段与生命周期操作、历史归属更正、子任务与依赖、执行投入、复习序列，以及从日计划跳转与返回的方式。
- [34: task-list 设计](../../.scratch/planloom-clarify/issues/34-task-list-design.md)：设计任务列表页的筛选、排序、归档隐藏与新建独立任务，首次引入列表与筛选组件。
- [35: goal-list 设计](../../.scratch/planloom-clarify/issues/35-goal-list-design.md)：设计目标列表页的状态与归档筛选、进度表达和待确认提议标记，复用任务列表组件。
- [36: schedule 设计](../../.scratch/planloom-clarify/issues/36-schedule-design.md)：设计作息页：周模板与作息例外、未配置状态、活动标签及其颜色分配、专注休息与复习间隔、修改生效预览。
- [37: rules 设计](../../.scratch/planloom-clarify/issues/37-rules-design.md)：设计规则与决策页：规则正文与适用范围编辑、停用恢复、待确认提议与只读决策区。
- [38: stats 设计](../../.scratch/planloom-clarify/issues/38-stats-design.md)：设计统计页：按日周月与目标或类别统计四种投入口径、不完整周期与未计入时段提示，首次引入图表组件。
- [39: settings 设计](../../.scratch/planloom-clarify/issues/39-settings-design.md)：设计设置页：业务日界与时区修改预览、快照区、运行配置与启动方式状态、AI 集成安装状态与入口。
- [40: setup 设计](../../.scratch/planloom-clarify/issues/40-setup-design.md)：设计全屏初始化引导页：单栏 720 版面、位置与基本偏好、三种目录状态与中断接续、四步初始化进度与失败重试，以及 7 张状态变体。
- [41: snapshot 设计](../../.scratch/planloom-clarify/issues/41-snapshot-design.md)：设计离线 HTML 只读快照：按闭合清单的页头与日期分区内容、隐私提示和自包含约束。
- [42: day-review 状态变体](../../.scratch/planloom-clarify/issues/42-day-review-state-variants.md)：day-review 的 18 张状态变体与 day-plan 计划外活动增补的定稿记录：复盘确认状态、过去日期、无正式计划、确认弹窗、修正结束时刻与运行中计时重叠、计划外活动详情与复习达标、冲突、连接与保存状态、加载中。
- [43: 构建与检查提速](../../.scratch/planloom-clarify/issues/43-build-speedup.md)：改造设计构建脚本与检查工具：按页构建临时文件、批量渲染、只检查改动过的画板，并以逐像素回查与耗时对比验收，供后续页面设计 ticket 使用。
- [44: check-overlaps 按画板范围](../../.scratch/planloom-clarify/issues/44-check-overlaps-board-scope.md)：给 check-overlaps 增加按画板范围输出（--boards、--changed）并按画板归组汇总，供页面设计 ticket 只检查改动过的画板。
- [45: 过高画板分段导出](../../.scratch/planloom-clarify/issues/45-tall-board-export.md)：让设计检查工具导出超过 headless 内存上限的高画板（如 Components）：整张 2 倍表面按条缩小、与 CLI 导出逐字节相同，并给 compare-boards 增加基线范围比对的工具 ticket。
- [46: 设计审查优化（三批）](../../.scratch/planloom-clarify/issues/46-design-review-optimization.md)：2026-11-17 全文件设计审查后用户确认的三批优化：导航待确认徽标与 Solid 徽标语义色、task-list 名称搜索与状态列头、次级表面统一与时间轴悬停语义及控制层间距令牌，含定稿回查结果与待重新确认清单。
- [47: 契约生成探针](../../.scratch/planloom-clarify/issues/47-contract-codegen-probe.md)：用锁定版本的真实工具链实测 Result<T> 泛型映射、200/202 双 schema、Problem 校验、PATCH 三态、Orval/Zod 包装类型与 DTO/VO 命名等契约生成假设。
- [48: 契约草案：dayplan、execution 与 dayreview](../../.scratch/planloom-clarify/issues/48-contract-dayplan-execution.md)：在 openapi.yaml 中写出日计划、执行记录与复盘模块的 operation、schema、错误码与 MCP 工具映射。
- [49: 契约草案：goal、task、pendingchange 与 decision](../../.scratch/planloom-clarify/issues/49-contract-goal-task.md)：在 openapi.yaml 中写出目标、任务、待确认变更与决策模块的 operation、schema、错误码与 MCP 工具映射。
- [50: 契约草案：schedule、rule 与 repetition](../../.scratch/planloom-clarify/issues/50-contract-schedule-rule.md)：在 openapi.yaml 中写出作息、规则与复习模块的 operation、schema、错误码与 MCP 工具映射。
- [51: 契约草案：stats 与 audit](../../.scratch/planloom-clarify/issues/51-contract-stats-audit.md)：在 openapi.yaml 中写出统计与变更历史模块的 operation、schema、错误码与 MCP 工具映射，并记录相关数据库调整。
- [52: 契约草案：setup、settings、snapshot 与 integration](../../.scratch/planloom-clarify/issues/52-contract-setup-settings.md)：在 openapi.yaml 中写出初始化、设置、HTML 快照与 AI 集成模块的 operation、schema、错误码与 MCP 工具映射。
- [53: MCP 与 Skill 评估种子数据](../../.scratch/planloom-clarify/issues/53-mcp-eval-seed-data.md)：为 MCP 与 Skill 的 Codex 评估设计稳定、可重复加载并与真实数据隔离的种子数据。
- [54: 设计缺口补画](../../.scratch/planloom-clarify/issues/54-design-gap-fill.md)：已结案：契约冻结后分 5 批修正与补画 planloom.fig 的 36 项设计缺口，含缺口清单、各批决定、评审图与定稿回查结果。
- [55: 冻结契约变更：设计缺口补画提出的修订](../../.scratch/planloom-clarify/issues/55-contract-change-from-gap-fill.md)：记录历史归属更正预览新增业务日期与目标字段的契约 v1.1.0 冻结、两张 task-detail 画板验收和兼容性验证。
- [56: 冻结契约变更：明日规划读取作息设置](../../.scratch/planloom-clarify/issues/56-contract-schedule-planning-settings.md)：确认明日规划读取三项当前作息设置的契约，记录 1.2.0 冻结、兼容性证据及评估场景。
- [57: 精简全站界面文案与布局](../../.scratch/planloom-clarify/issues/57-frontend-copy-and-layout-refinement.md)：记录全站文案与布局精简、设置四分类的历史候选，以及接续定稿后对 S1–S5 实现验收的交接。

## `.scratch/planloom-figma-ia/`

- [Planloom 全站 Figma 重审执行提示词](../../.scratch/planloom-figma-ia/prompts.md)：提供整组票据的启动提示词、七步单票提示词及由统筹 Agent 填写的逐页审查模板。
- [Planloom 全站 Figma 信息架构重审](../../.scratch/planloom-figma-ia/spec.md)：规定全站 Figma 信息架构重审的范围、设计边界、七张票据及最终评审和旧票接续方式。

## `.scratch/planloom-figma-ia/assets/`

- [Planloom 全站设计定稿与验收](../../.scratch/planloom-figma-ia/assets/acceptance.md)：核对正式重建与确认候选的全量像素、默认导出、文字、重叠与令牌，记录两项逐页审查和实现阶段验收。
- [文件、Page 与画板覆盖表](../../.scratch/planloom-figma-ia/assets/coverage.md)：核对三份原始 Figma 的 Page、画板、双基线、独立审查和实施归属，提供正式重建的画板清单。
- [逐页取舍与操作路径](../../.scratch/planloom-figma-ia/assets/decisions.md)：记录主 Agent 逐页作出的清理和层级决定、操作入口变化、保留理由及组件引用面。

## `.scratch/planloom-figma-ia/assets/audits/`

- [planloom · Components 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-Components.md)：记录 planloom 中 Components 的实测画板及组件分区、状态、用法与令牌查阅，分别审查冗余内容和默认密度。
- [planloom · Internal-Only-Canvas 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-Internal-Only-Canvas.md)：记录 planloom 中 Internal-Only-Canvas 的实测画板及内部空画布的节点清单与双项审查适用性，分别审查冗余内容和默认密度。
- [planloom · day-draft 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-day-draft.md)：记录 planloom 中 day-draft 的实测画板及草稿差异、冲突和 AI 取舍原因，分别审查冗余内容和默认密度。
- [planloom · day-plan 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-day-plan.md)：记录 planloom 中 day-plan 的实测画板及执行计时、计划外补录和反馈字段，分别审查冗余内容和默认密度。
- [planloom · day-review 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-day-review.md)：记录 planloom 中 day-review 的实测画板及确认复盘、核对投入和修正执行事实，分别审查冗余内容和默认密度。
- [planloom · day-versions 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-day-versions.md)：记录 planloom 中 day-versions 的实测画板及逐版差异、来源和完整版本，分别审查冗余内容和默认密度。
- [planloom · goal-detail 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-goal-detail.md)：记录 planloom 中 goal-detail 的实测画板及延期提议、里程碑证明及进度，分别审查冗余内容和默认密度。
- [planloom · goal-list 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-goal-list.md)：记录 planloom 中 goal-list 的实测画板及目标比较、创建渠道和搜索筛选，分别审查冗余内容和默认密度。
- [planloom · rules 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-rules.md)：记录 planloom 中 rules 的实测画板及规则范围、提议审核与决策分组，分别审查冗余内容和默认密度。
- [planloom · schedule 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-schedule.md)：记录 planloom 中 schedule 的实测画板及周模板、预算、作息例外和配置，分别审查冗余内容和默认密度。
- [planloom · settings 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-settings.md)：记录 planloom 中 settings 的实测画板及分类设置、服务恢复、隐私和安装结果，分别审查冗余内容和默认密度。
- [planloom · setup 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-setup.md)：记录 planloom 中 setup 的实测画板及初始化表单、已有空间与升级恢复，分别审查冗余内容和默认密度。
- [planloom · snapshot 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-snapshot.md)：记录 planloom 中 snapshot 的实测画板及离线文档时效、隐私和日期导航，分别审查冗余内容和默认密度。
- [planloom · stats 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-stats.md)：记录 planloom 中 stats 的实测画板及四项投入口径、周期和范围对比，分别审查冗余内容和默认密度。
- [planloom · task-detail 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-task-detail.md)：记录 planloom 中 task-detail 的实测画板及完成标准、投入、归属、复习与依赖，分别审查冗余内容和默认密度。
- [planloom · task-list 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/planloom-task-list.md)：记录 planloom 中 task-list 的实测画板及独立任务、筛选、归档和排序，分别审查冗余内容和默认密度。
- [snapshot-v3 · Components 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/snapshot-v3-Components.md)：记录 snapshot-v3 中 Components 的实测画板及组件分区、状态、用法与令牌查阅，分别审查冗余内容和默认密度。
- [snapshot-v3 · Internal-Only-Canvas 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/snapshot-v3-Internal-Only-Canvas.md)：记录 snapshot-v3 中 Internal-Only-Canvas 的实测画板及内部空画布的节点清单与双项审查适用性，分别审查冗余内容和默认密度。
- [snapshot-v3 · snapshot 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/snapshot-v3-snapshot.md)：记录 snapshot-v3 中 snapshot 的实测画板及离线文档时效、隐私和日期导航，分别审查冗余内容和默认密度。
- [snapshot-v4 · Components 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/snapshot-v4-Components.md)：记录 snapshot-v4 中 Components 的实测画板及组件分区、状态、用法与令牌查阅，分别审查冗余内容和默认密度。
- [snapshot-v4 · Internal-Only-Canvas 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/snapshot-v4-Internal-Only-Canvas.md)：记录 snapshot-v4 中 Internal-Only-Canvas 的实测画板及内部空画布的节点清单与双项审查适用性，分别审查冗余内容和默认密度。
- [snapshot-v4 · snapshot 逐页审查](../../.scratch/planloom-figma-ia/assets/audits/snapshot-v4-snapshot.md)：记录 snapshot-v4 中 snapshot 的实测画板及离线文档时效、隐私和日期导航，分别审查冗余内容和默认密度。

## `.scratch/planloom-figma-ia/assets/baseline/`

- [M .scratch/planloom-clarify/assets/goal-detail-build/build.mjs](../../.scratch/planloom-figma-ia/assets/baseline/worktree-at-start.txt)（TXT）：保存接续第 57 票时工作区已有修改和未跟踪项目的 Git 状态清单。

## `.scratch/planloom-figma-ia/issues/`

- [01 盘点 Figma 并保存设计基线](../../.scratch/planloom-figma-ia/issues/01-inventory-and-baseline.md)：从实际设计建立文件、Page 和画板覆盖表，并留存正式设计和当前构建源的可复查基线。
- [02 逐 Page 独立审查并确定跨页方案](../../.scratch/planloom-figma-ia/issues/02-page-audit-and-decisions.md)：安排每个 Figma Page 的独立只读审查，汇总跨页设计决定、能力对照和实施归属。
- [03 收敛共享组件与跨页交互表达](../../.scratch/planloom-figma-ia/issues/03-shared-components.md)：从构建源收敛导航与公共反馈等复用组件、命名和状态规则，并回验引用页面。
- [04 重构日计划、草稿、复盘与版本历史](../../.scratch/planloom-figma-ia/issues/04-daily-planning-and-review.md)：按执行、草稿发布、复盘和版本比较的核心任务重组画板，并验证必要入口和状态。
- [05 重构目标、任务、规则与统计](../../.scratch/planloom-figma-ia/issues/05-goals-tasks-rules-stats.md)：重组对象列表与详情、规则决策及统计解读的首屏信息和操作层级。
- [06 重构作息、设置、初始化与快照](../../.scratch/planloom-figma-ia/issues/06-workspace-and-snapshots.md)：重构作息、设置、初始化及离线快照，处理历史设计证据和额外发现的 Page。
- [07 全站联验、集中评审与设计定稿](../../.scratch/planloom-figma-ia/issues/07-verification-and-handoff.md)：记录全站双项审查、视觉确认、正式重建和静态复验结果，关联设计交付、实现验收与第 57 票结案。

## `.scratch/planloom-s1-core-loop/`

- [S1 核心闭环](../../.scratch/planloom-s1-core-loop/spec.md)：规定初始化和同版本接入、业务日期与作息、生活计划项从草稿到计时的交付结果和测试入口。
- [S1 核心闭环验收记录](../../.scratch/planloom-s1-core-loop/verification.md)：按票据与实现验收场景记录打包 JAR、真实 HTTP、Chromium、持久化和契约实测结果，以及视觉和工程差异。
- [S1 正式视觉验收矩阵](../../.scratch/planloom-s1-core-loop/visual-acceptance.md)：逐一列出 S1 各交付视图对应的正式画板、真实 Chromium 双视口像素差异、区域门槛与仍未完成的验收。

## `.scratch/planloom-s1-core-loop/issues/`

- [01: 从 Web 初始化规划空间并当场读写](../../.scratch/planloom-s1-core-loop/issues/01-initialize-and-write.md)：从受保护的 Web 初始化到同一 JAR 进程读写计划外活动，验证正式迁移、生成契约和首片视觉基线。
- [02: 接续中断初始化并接入同版本空间](../../.scratch/planloom-s1-core-loop/issues/02-resume-and-adopt-workspace.md)：验收同版本接入、首次初始化中断接续、目录只读检查以及真实 SQLite 读写分池和忙锁恢复。
- [03: 按业务日期导航并查看规划空间状态](../../.scratch/planloom-s1-core-loop/issues/03-business-date-and-workspace-status.md)：验收业务日期切换、可推进的隔离时钟、设置路径读回及服务异常和断连反馈。
- [04: 保存周模板和规划偏好，启用生活活动](../../.scratch/planloom-s1-core-loop/issues/04-save-week-template-and-preferences.md)：验收周模板预览及保存竞态、生活标签纳入设置、规划偏好与预算读回和两对象部分成功。
- [05: 用作息例外覆盖一个业务日期](../../.scratch/planloom-s1-core-loop/issues/05-override-and-restore-daily-schedule.md)：验收整日作息例外创建、编辑、删除与重建，以及业务日起止锚定和有效作息读回。
- [06: 管理活动标签的停用与恢复](../../.scratch/planloom-s1-core-loop/issues/06-manage-activity-tags.md)：验收自定义活动标签维护、停用引用阻断、历史引用保留、恢复和同名冲突。
- [07: 经 MCP 创建生活草稿并在 Web 比较和修改](../../.scratch/planloom-s1-core-loop/issues/07-edit-life-draft.md)：从真实 MCP 渠道创建生活草稿，验收 Web 局部编辑、排程冲突、修订来源及响应体量。
- [08: 审核后发布或拒绝草稿](../../.scratch/planloom-s1-core-loop/issues/08-publish-or-reject-draft.md)：验收 Web 发布或拒绝、首版正式计划、草稿身份与版本冲突、失败回滚和幂等重放。
- [09: 预览并安排日界或业务时区变更](../../.scratch/planloom-s1-core-loop/issues/09-schedule-business-day-change.md)：验收日界或业务时区变更的预览依据、生效日期、旧预览拒绝及作息例外重解析。
- [10: 局部调整正式生活计划并比较版本](../../.scratch/planloom-s1-core-loop/issues/10-edit-and-compare-plan-versions.md)：验收正式生活计划的局部调整、标题固化、计划层冻结和相邻版本差异。
- [11: 开始、切换和停止计时](../../.scratch/planloom-s1-core-loop/issues/11-timer-lifecycle.md)：验收计时开始、切换、结束和跨日提醒，以及全局单计时和失败回滚。
- [12: 补录及修正执行时段和备注](../../.scratch/planloom-s1-core-loop/issues/12-backfill-and-correct-execution.md)：验收时段补录和修正、计划外活动、备注编辑、冲突反馈以及结果待核实读回。
- [13: 作废并恢复执行时段、活动和备注](../../.scratch/planloom-s1-core-loop/issues/13-void-and-restore-execution.md)：验收时段、计划外活动与备注的作废恢复、连带变化、冲突回滚和版本控制。
- [14: 联验核心闭环并对账 S1 验收](../../.scratch/planloom-s1-core-loop/issues/14-verify-core-loop.md)：定义生活计划项从配置作息到停止计时读回的整片联验，汇总 S1 验收主证据与跨片归属。

## `.scratch/planloom-s2-goals-tasks-rules/`

- [S2 目标、任务、规则与决策](../../.scratch/planloom-s2-goals-tasks-rules/spec.md)：规定目标路线、任务归属、规则和决策、待确认变更、任务计划项与复习序列开启或作废的交付和验收。

## `.scratch/planloom-s3-review-stats/`

- [S3 复盘、复习与统计](../../.scratch/planloom-s3-review-stats/spec.md)：规定日复盘、复习计划项和达标、任务执行历史、统计与跨模块变更历史读取的交付和联验。

## `.scratch/planloom-s4-mcp-skills/`

- [S4 MCP 与 Skill](../../.scratch/planloom-s4-mcp-skills/spec.md)：规定 51 个 stdio MCP 工具、两个主 Skill 与内部复习子流程、共用 AI 安装器和隔离的真实 Codex 验收。

## `.scratch/planloom-s5-local-release/`

- [S5 快照、本地服务与全局验收](../../.scratch/planloom-s5-local-release/spec.md)：规定 HTML 只读快照、相关永久删除、macOS 正式安装与启动、升级恢复和前四片的最终联验。

## `.scratch/s1-backend-conventions/`

- [S1 后端代码规范整改](../../.scratch/s1-backend-conventions/spec.md)：约定 Controller 路由、业务响应、Service 分层、MyBatis-Plus 查询与两表上限、Java 和 Maven 风格及回归验收。

## `.scratch/s1-backend-conventions/issues/`

- [01: 整理 Maven 配置与版本声明](../../.scratch/s1-backend-conventions/issues/01-maven-versions.md)：维护者可以直接审阅依赖、插件及其版本，并从干净工作目录构建 S1 后端。
- [02: 初始化及接续规划空间](../../.scratch/s1-backend-conventions/issues/02-workspace-setup.md)：用户可以查询初始化状态、创建规划空间并接续已有空间，获得与迁移前一致的状态与响应。
- [03: 查询业务日期及调整日界](../../.scratch/s1-backend-conventions/issues/03-business-day.md)：用户调整日界或查看业务日期时，仍能得到准确的模板生效状态和日期引用信息。
- [04: 管理周模板、作息例外和活动标签](../../.scratch/s1-backend-conventions/issues/04-schedule.md)：用户可以维护周模板、覆盖或恢复指定日期的作息，并查看活动标签引用情况。
- [05: 编辑草稿、发布日计划并查看版本](../../.scratch/s1-backend-conventions/issues/05-day-plan.md)：用户可以编辑、发布或拒绝草稿，修改正式计划条目，并按原有顺序浏览修订和计划版本。
- [06: 记录执行时段及计划外活动](../../.scratch/s1-backend-conventions/issues/06-execution.md)：用户可以为计划条目和计划外活动计时、补录、更正执行时段，以及作废和恢复记录。
- [07: 收尾生成配置、工程规范与全量验收](../../.scratch/s1-backend-conventions/issues/07-integration.md)：记录 58 个 HTTP operation 对账、保留 Mapper XML 的逐条理由、模型生成配置与 S1 后端全量回归验收。
<!-- project-index:end -->
