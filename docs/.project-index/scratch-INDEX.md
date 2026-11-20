<!-- project-index:begin -->
<!-- 本区域由 project-index 根据实际文件生成；区域外的内容不会被改动。 -->
# 临时资料（.scratch/）

> 上级：[项目文档导航](../INDEX.md)

`.scratch/` 中的临时需求、讨论稿与研究资料；`.scratch/` 内不写索引，由本文件导航。

## `.scratch/planloom-clarify/`

- [Planloom 需求澄清](../../.scratch/planloom-clarify/map.md)：需求澄清 wayfinder map：终点七项产物、全局约定、已决事项索引、待细化事项与排除范围。

## `.scratch/planloom-clarify/assets/`

- [实现阶段验收清单](../../.scratch/planloom-clarify/assets/implementation-acceptance.md)：澄清阶段各 ticket 交给实现切片验证的场景，按渠道、幂等、预览依据、跨模块事务、统计历史与初始化快照分组，列来源、前置条件、预期结果与验证状态。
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
- [22: 自主实现规则与交付切片](../../.scratch/planloom-clarify/issues/22-afk-rules-and-slices.md)：确定契约缺陷上报、截图容差与溢出断言等 AFK 规则，划定交付切片与测试 seam 初案。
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
<!-- project-index:end -->
