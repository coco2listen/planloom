# Planloom 需求澄清

Labels: wayfinder:map

## Destination

七项产物全部定稿：全部页面设计已确认、数据库 schema 已确认、`openapi.yaml` 已冻结、技术选型 ADR 已确认、三个 Skill 的 HITL 部分（`SKILL.md` 草稿、`evals/evals.json` 用例与断言、触发描述正反用例）已确认、AFK 实现规则已确认、交付切片已划定。之后交给 `/to-spec` 按切片产出 spec 与 tickets。

## Notes

- 需求原文：`docs/ideas/ideas.md`（第 3 行：只含最终有效功能，缺失的 F 编号视为已删除）。事实清单与 20 个疑点：[requirements-inventory.md](assets/requirements-inventory.md)，只用于定位，结论必须回到原文核对。
- 每个 grilling ticket 调用 `grilling` 与 `domain-modeling`；术语落 `GLOSSARY.md`，难以逆转的取舍落 `docs/adr/`。
- 专项 skill：数据库设计用 `database-schema-designer`；API 用 `api-design` + `contract-first`；设计复现用 `open-pencil`（CLI headless 已验证可建画板、组件并导出 PNG；自动布局画板固定高度需设 `primaryAxisSizingMode = "FIXED"`；CLI 读不到系统字体，中文须按 ADR 0003 预加载注册 PingFang SC 并检查文字完整性）；Skill 用 `skill-creator`；MCP 用 `mcp-builder`（只支持 TypeScript/Python，MCP 为独立进程，经 REST 调用 Spring Boot）。
- 技术前提：前端 React + Vite + TypeScript；后端 Spring Boot；仅 macOS；仅桌面端 1366–1920 宽，设计基准 1440×900；仅简体中文界面，不做 i18n。
- 契约：`docs/contracts/openapi.yaml` 是唯一权威契约；MCP 工具一一映射到 operation，用 `x-mcp-tool` 标注，schema 引用 `components/schemas`。冻结标准：`info.version: 1.0.0`、lint 通过、每个 MCP 工具都有映射、git tag `contract-v1.0.0`；冻结后变更只能走 HITL。生成与校验的必需配置见 [契约生成探针](issues/47-contract-codegen-probe.md) 的「实现必须携带的配置」。全局约定（[API 草案与 MCP 工具映射](issues/15-api-draft.md) 第一轮，2026-11-18 用户确认）：成功响应统一 `Result<T>`、错误 `application/problem+json`、模型 `*DTO`/`*VO` 命名，是不可降级的强制约束（[ADR 0012](../../docs/adr/0012-result-wrapper-and-api-model-naming.md)）；骨架为 `docs/contracts/openapi.yaml`。契约设计同时依据业务规则、数据库设计与 ADR、页面需求与交互规范、`planloom.fig` 实际画板四类资料，模块契约 ticket 须逐页做字段级与交互级覆盖对账（起点为 [初步覆盖对照](assets/api-coverage/initial-coverage.md)），完整覆盖验收在契约冻结时（ticket 15 第三轮用户决定）。
- 页面确认标准：以 OpenPencil 导出图 `docs/design/frontend/exports/<page>-<宽度>.png` 获用户确认为准（ChatGPT 效果图只是设计输入，不作定稿依据）；`docs/design/frontend/planloom.fig` 中有 1440×900 与 1366×768 画板及空、加载、保存失败、同字段冲突等状态变体；组件全部来自 Components 页；确认记录写在对应 ticket 的 `## Answer`。HTML 只读快照按页面对待，走完整设计流程。
- 设计方法：只有先行页面 `goal-detail` 经 ChatGPT 出图定方向（agent 写提示词到 `docs/design/frontend/prompts/<page>.md`，用户手动出图，存为 `docs/design/frontend/reference/<page>-vN.png`），复现后提取 Components 页与令牌；之后的页面由 agent 直接在 OpenPencil 中用 Components 设计，导出图交用户确认。某页导出图的视觉质量被用户整体否定时，该页退回 ChatGPT 出图（届时为该页写提示词，上传 Components 导出图作参考）。`day-plan`、`day-draft` 的 v1 提示词已删除，只保留在提交 `be43f6d` 中供参考。
- `planloom.fig` 只由 [goal-detail-build](assets/goal-detail-build/) 从零重建（必须 `--out`，会覆盖脚本之外的内容）；后续页面扩展该脚本，在 `build.mjs` 的 `PAGES` 中登记（[day-plan 设计](issues/26-day-plan-design.md) 用户决定）。导出后都要运行 `docs/design/frontend/tools/check-text.mjs` 与 `check-overlaps.mjs`（只对删除线设精确例外，见 [day-draft 设计](issues/27-day-draft-design.md)）。流程见 [构建与检查提速](issues/43-build-speedup.md)（ticket 42 之后用户决定）：
  1. 改动前用 `build.mjs --snapshot <基线.json>` 保存生成 JSX 快照，并保存基线 `.fig`：可以用 `git show HEAD:docs/design/frontend/planloom.fig` 取出已提交的文件（它由脚本完整重建写入，已验证与重新构建逐像素一致），也可以用当前脚本完整重建一份（约 3 分钟）。
  2. 迭代时不从零重建产物：`build.mjs --pages <页面…> --out <临时文件>` 只构建 Components 与所列页面（单页约 2 分钟，其中 Components 约 1.7 分钟），拒绝写入 `planloom.fig`。改动波及共享模块时，把受影响的页面加进 `--pages`。
  3. 迭代检查只跑改动过的画板：`check-text.mjs <临时文件> <目录> --changed <基线.json> <新.json>`（或 `--boards <画板名…>`）。Components 分区、令牌或图标有变化时自动检查全部画板；改动 `build.mjs` 中渲染之后的处理步骤时手动全量检查。`check-overlaps.mjs <临时文件> <页面名> --changed <基线.json> <新.json>`（或 `--boards <完整画板名…>`）仍按整页分析，只输出所选画板；共享组件、令牌或图标变化时输出该页全部画板，显式指定不在该页的画板时报错。详见 [check-overlaps 按画板范围](issues/44-check-overlaps-board-scope.md)。
  4. 定稿前只做一次完整重建并写入 `planloom.fig`，然后全量回查：`jsx-diff.mjs` 核对已确认画板的 JSX；`compare-boards.mjs <基线.fig> <新.fig>` 逐像素比对（按「页面 / 名称」配对；Components 因新增组件变高时，另用 `--boards Components --base-area` 证明基线范围内不变，新增区域目视核对）；回查 `exports/`；全量 `check-text`（约 1 分钟）；`lint-diff.mjs` 与基线逐项比对。
  5. 单进程检查工具经 `openpencil.sh --script` 运行 `headless.mjs`，一个进程只能打开一个 `.fig`：不同文件的节点 ID 会重复，渲染缓存会串用矢量。高于 12000 的画板（Components）由 `headless.mjs` 改用整张 2 倍表面按条缩小导出，与 CLI 整张导出逐字节相同；面积上限 3424×26000，超过时报错，届时先压缩画板或重新实测上限（[过高画板分段导出](issues/45-tall-board-export.md)）。
- 页面设计 ticket（[day-review 设计](issues/31-day-review-design.md) 至 [snapshot 设计](issues/41-snapshot-design.md) 及从中拆出的 ticket，拆分见 [其他页面效果图](issues/18-other-page-visuals.md)）：按 `Blocked by` 链串行，不得并行（都修改 `build.mjs` 并从零重建 `planloom.fig`）。每个 ticket 先设计默认页面（1440×900 与 1366×768，导出 `exports/<slug>-<宽度>.png`），缺少的组件与令牌先补进 Components 页并重新导出 `tokens/theme.css`；默认页面确认后决定状态变体是否在本 ticket 内完成。从页面 ticket 拆出的任何 ticket（状态变体或分区续作）都插入串行链：状态变体仿照 [day-plan 状态变体](issues/28-day-plan-state-variants.md) 写明待搭建清单与依据；拆出的 ticket 加进下一个页面 ticket 与 [跨页一致性收口](issues/19-full-replica.md) 的 `Blocked by`。
- 产物位置：设计 `docs/design/frontend/`（`prompts/`、`reference/`、`exports/`、`planloom.fig`、`tokens/`、`tools/`：PingFang SC 预加载的 `openpencil.sh` 与导出后文字完整性检查 `check-text.mjs`、重叠检查 `check-overlaps.mjs`）；数据库 `docs/design/database/schema.md`；契约 `docs/contracts/openapi.yaml`；ADR `docs/adr/`；Skill 源目录 `skills/<name>/`，经快捷安装器链接到用户级 `~/.agents/skills/` 与 `~/.claude/skills/`（[技术选型确认](issues/13-tech-selection.md) 第一轮 Q9）；research 产出在本地分支 `research/<name>`（无远程，不推送）。
- 版本核对：本机 npm 默认 registry 是镜像 `registry.npmmirror.com`，与官方数据不一致。凡 `npm view` 结论都必须加 `--registry https://registry.npmjs.org`；技术选型确认 ticket 需按官方 registry 复核各检索 ticket 中的 npm 版本。
- Skill 与 MCP 的评估、回归与验收只用真实 Codex 客户端（`codex exec --json`），不用 Claude Code 或 Anthropic API 作为执行器；Claude Code 只保留安装支持，兼容性标记 Unverified（[技术选型确认](issues/13-tech-selection.md) 第四轮 Q29、第五轮 Q30）。
- 设计顺序：数据库设计与页面设计并行（前者依据业务规则，后者不依赖表结构）；API 草案在数据库设计与三个核心页面设计（`goal-detail` 复现、`day-plan` 与 `day-draft` 在 OpenPencil 中设计）之后，读取接口按核心页面的数据需求设计；其余模块的 operation 由 [契约生成探针](issues/47-contract-codegen-probe.md) 之后的模块契约草案 ticket（[契约草案：dayplan、execution 与 dayreview](issues/48-contract-dayplan-execution.md) 至 [契约草案：setup、settings、snapshot 与 integration](issues/52-contract-setup-settings.md)）串行写入同一契约文件，再在契约冻结时逐页对账。
- 执行时段冲突反馈：[执行时段冲突反馈规范](../../docs/design/frontend/execution-segment-conflict.md) 是跨页规则（[day-review 状态变体](issues/42-day-review-state-variants.md) 用户决定）——写入执行时段的各入口区分「与已结束执行时段重叠」与「与运行中计时重叠」，后者点名计时并提供「修正结束时刻」，处理后重新校验；后续页面涉及执行时段时沿用。
- 页面布局与滚动：[页面布局与滚动规范](../../docs/design/frontend/page-layout.md) 是跨页规则（[day-review 设计](issues/31-day-review-design.md) 用户决定）——整页自然滚动，顶部导航与日期工具栏不固定；多栏页面的非主栏吸附（短侧栏吸顶，长侧栏双向吸附，距视口上下各 16px），单栏页面与 HTML 快照除外；侧栏比主栏长时接受主栏留白。各页面设计 ticket 须注明主栏；已确认画板不重画，验收见该规范的 Playwright 条件。
- 状态徽标：[状态徽标规范](../../docs/design/frontend/status-badge.md) 是跨页规则（[task-list 设计](issues/34-task-list-design.md) 用户决定）——列表类页面的状态徽标用 `Badge` Soft，对象详情页页头保留 Solid，色调语义一致，警告类标记仍用 Warning Soft；已确认画板不追溯。
- 澄清阶段承担全部 HITL：测试 seam 在 `/to-spec` 确认，tickets 在 `/to-tickets` 审批，`code-review` 基准为集成分支起点，`skill-creator` 的人工评审前移到 Skill 草稿与评估用例 ticket。实现阶段不设 HITL。

## Decisions so far

- [前端技术栈检索](issues/10-research-frontend-stack.md)：推荐 shadcn/ui（Radix）+ Tailwind v4 + TanStack Router/Query + RHF/Zod + date-fns + Recharts，TS 锁 6.0.x，时间轴自研；OpenPencil tokens 可直接接入 shadcn 主题（已实测）。
- [契约工具链检索](issues/09-research-contract-toolchain.md)：推荐 openapi-generator spring（interfaceOnly）+ orval 双客户端 + Redocly lint + mockmvc 响应校验 + oasdiff 防破坏性变更；`x-mcp-tool` 映射需自建；OAS 3.1 限定子集。
- [测试与本地运行检索](issues/12-research-testing-local-runtime.md)：推荐 pixelmatch 直接比对设计 PNG（容差实测标定）、SQLite/H2 临时文件库测试无需 Docker、LaunchAgent 自启、Spring Boot 单端口托管前端。
- [后端技术栈检索](issues/08-research-backend-stack.md)：推荐 Spring Boot 4.1.x + SQLite + Flyway + JdbcClient，版本列乐观锁 + 幂等键表；同字段冲突需另行设计。
- [MCP 与 Skill 运行环境检索](issues/11-research-mcp-skill-runtime.md)：推荐 stdio + TS SDK v2；Codex 兼容 SKILL.md（只读 name/description），Skill 源目录宜放 `.agents/skills/`；Codex 沙箱是否阻断本机网络待探针验证。
- [页面清单与页面关系](issues/01-page-inventory.md)：日计划按日期切换（`/day/:date` 及 `/review`、`/draft` 子视图，不建历史页），另有初始化、目标、任务、作息、规则与决策、统计、设置页与离线 HTML 快照；主导航（后由核心页面效果图改为顶部居中）；核心页面 `day-plan`、`day-draft`、`goal-detail`。详见 [sitemap.md](assets/sitemap.md)。
- [用户确认渠道与 MCP 确认依据](issues/02-confirmation-channels.md)：防 AI 自述；重大操作由 AI 经 MCP 提议为待确认变更、只在 Web 确认（不用 elicitation），绑定目标版本、确认即执行，同对象最多一条 `pending`；Web 可直接暂停/恢复/取消目标与里程碑；同字段冲突由被拒一方渠道二选一；复习达标只在 Web 确认；取舍理由随草稿保存。
- [日计划生命周期](issues/03-daily-plan-lifecycle.md)：业务日期以可配置日界（默认 04:00）与固定业务时区划分（ADR 0001）；每个业务日期最多发布一次，草稿 `published`/`rejected` 终态、过期为派生状态；Plan Tomorrow 整份替换草稿、差异在对话中裁决；排程冲突 Web 保存并提示（草稿未解决不能发布）、MCP 拒绝写入；计划层逐次保存成版本，业务日结束后冻结；不开逻辑原型，改为必测 seam。
- [执行记录与复盘口径](issues/04-execution-and-review.md)：计划项四态执行状态只由用户改变，顺延并入处置意愿；耗时由互不重叠的执行时段累计（开始时刻须属于计划项业务日期）；补录不设窗口，记录先作废、可确认后永久删除；MCP 执行侧只写处置意愿；复盘确认不可撤销、可补做；统计区分计划内与计划外投入，周从周一开始。
- [MCP 传输探针验证](issues/23-mcp-transport-probe.md)：Codex 0.169.0（`read-only` 沙箱）不限制 stdio MCP 进程访问 `127.0.0.1`，选 stdio、无需 HTTP 兜底；Claude Code 协商 `2026-07-28`（`server/discover`），Codex 协商 `2025-06-18`（`initialize`），`serveStdio` 保持默认 `legacy: 'serve'`。
- [目标与任务模型及可改字段](issues/05-goal-task-model.md)：阶段可选且可并行、里程碑直属目标；任务多目标共享、子任务继承根任务归属、投入按发生时归属统计（ADR 0002）；四类对象状态机，完成/达成只在 Web 由用户确认并可撤销；成果证明逐条只由用户在 Web 记录；列出 Web 可改字段与 MCP 写入权限表，扩充重大操作（目标恢复、规则停用与恢复、历史归属更正）并界定重大路线变更；后端判定可排程；永久删除只在 Web 且有阻断项检查。
- [作息、规则与复习](issues/06-schedule-rules-review.md)：唯一作息由周模板与整日作息例外组成，初始为「未配置」，只在 Web 修改；作息例外管时段、指定日期规则管时段内安排；规则范围为目标集合 × 业务日期区间，冲突交用户裁决；复习以原任务上的复习序列承载（四态），轮次与到期日由后端从 Web 达标确认推导，D1/D3/D7/D14/D30 为相邻间隔；新增排程冲突类型「不可排程」，发布时重新校验。
- [HTML 快照与本地服务](issues/07-snapshot-and-service.md)：单个快照文件放在规划空间 `snapshot/`，覆盖 7 个业务日加之后的正式计划，内容为闭合清单，有 10 项触发并与业务事务解耦，永久删除后须处理残留；启动方式为「手动启动」「登录后自动启动」（默认手动、以 macOS 实际配置为准、不自动重启）；`planloom start`/`stop`/`status`；Web 三态连接状态与「结果待核实」；只监听 `127.0.0.1`，Host/Origin/CSRF 防护，MCP 用本机令牌，且不能执行 Web 专属操作。
- [前端组件库与 UI 相关选型确认](issues/24-ui-stack-selection.md)：shadcn/ui（Radix）+ Tailwind v4，OpenPencil token 为唯一主题来源（ADR 0003）；只做浅色主题；`lucide-react` 图标；shadcn Calendar（`zhCN`、周一开始）；PingFang SC 为唯一字体族，OpenPencil 0.16.0 经预加载注册（仅 Regular 已验证）；`day-plan` 为计划项列表 + 自研比例缩略时间轴，不拖拽、不引入日历库（ADR 0004）。
- [MyBatis-Plus 动态初始化与 Java 25 组合探针](issues/25-mybatis-plus-dynamic-init-probe.md)：路由数据源主方案成立，`/setup` 后无需重启；分页须引入 `mybatis-plus-jsqlparser`；只读事务须经自定义事务管理器路由到读池（`LazyConnectionDataSourceProxy` 在 BUSY 后泄漏连接，不可用）；Hikari 须在 `SQLITE_BUSY` 时驱逐连接；JVM 加 `--enable-native-access=ALL-UNNAMED`；崩溃恢复与迁移中途失败为 Unverified。
- [技术选型确认](issues/13-tech-selection.md)：后端 Spring Boot 4.1.2 + Java 25 + SQLite + MyBatis-Plus + Flyway（`/setup` 后无需重启，探针已验证）、OpenAPI 契约工具链、前端配套库、launchd 本地服务与请求防护、Skill/MCP 快捷安装（只用 Codex 验收）、测试基线；ADR 0005–0010 已定稿；第六轮确认图结构、排程冲突与状态转换不新增选型（递归 CTE、`java.time`、服务层显式转换，维持严格依赖规则）。
- [数据库设计](issues/14-database-design.md)：49 张表定稿于 [schema.md](../../docs/design/database/schema.md)；雪花 ID（契约用 string）、业务日按引用固化且连续不可改、作息例外按本地时刻并锚定业务日起止、操作记录 + 字段修订（ADR 0011）与同字段冲突、轻量幂等、归属区间 + 时段物化 + 更正、计划层快照与执行层分离、统计实时聚合、外键全 `RESTRICT` 与永久删除矩阵、递归 CTE 无环校验；数据库级约束已验证，Service、Mapper 与事务集成待实现切片验证。
- [核心页面效果图](issues/16-core-page-visuals.md)：`goal-detail` 按 [goal-detail-v1.png](../../docs/design/frontend/reference/goal-detail-v1.png) 定视觉方向，一切以图片为准；主导航改为顶部居中，待确认变更只占左栏，属性默认三项可展开、历史默认两条另有抽屉，进度不显示整体百分比。
- [OpenPencil 复现核心页面并提取设计规范](issues/17-core-page-replica.md)：`planloom.fig` 含 Components 页（令牌说明与 24 个组件集）与 `goal-detail` 默认 1440/1366 画板、18 张整页变体及局部状态板，导出图与 `tokens/theme.css` 已生成；版面 912/24/440、比例数字（ADR 0003）、确认弹窗统一为 Dialog/Confirm、侧边面板统一为无遮罩的 Popover/Panel、编辑态未保存内容保护规则；交互由实现阶段的 Playwright 验收。
- [day-plan 设计](issues/26-day-plan-design.md)：版面改为全宽日期工具栏 + 三栏（时间轴 128 / 计划 782 / 详情 430，顶端对齐）；双轨缩略时间轴；类别色、状态色、选中色、警示色分工，十类活动标签配色入令牌；day-plan 用页面级背景与边框令牌，与 goal-detail 的共享令牌暂时共存；状态变体拆至 [day-plan 状态变体](issues/28-day-plan-state-variants.md)，完成前 day-plan 未达页面确认标准。
- [day-draft 设计](issues/27-day-draft-design.md)：沿用 day-plan 三栏，右栏为审阅面板（排程冲突、AI 取舍理由）；差异基准为最近一次 AI 更新之前的修订，Diff/Marker 以图标与「类型 · 来源」表达、不占颜色，冲突只用琥珀色；界面不显示内部修订序号；状态变体拆至 [day-draft 状态变体](issues/29-day-draft-state-variants.md)，完成前 day-draft 未达页面确认标准。
- [day-plan 状态变体](issues/28-day-plan-state-variants.md)：25 张变体定稿，day-plan 达到页面确认标准；无选中对象时不显示右栏，过去业务日计划层冻结、未来日期只开放备注，断连与不可靠的服务异常禁用提交，同字段冲突时保存状态区分「其他修改已保存」与待解决字段（`Status/Save` Conflict）；作息未配置示例与过去日期隐藏作息例外入口只是展示约定。
- [day-draft 状态变体](issues/29-day-draft-state-variants.md)：19 张变体定稿，day-draft 达到页面确认标准；发布前弹确认，版本变化时在弹窗内要求重新审核；过期草稿只读；裁决标记按修订推导、措辞中性；草稿同字段冲突按计划项字段检测，在表单内二选一；AI 取舍理由的容量为快照，标「AI 更新时 / 生成时」。
- [Components 组件集布局溢出修复](issues/30-components-layout-overflow.md)：组件集在渲染后固定坐标与尺寸，避开 0.16.0 打开文件时重排变体却不重算尺寸的问题；Dialog/Confirm 与 Popover/Panel 页脚整体靠右，不依赖说明占位；构建实测 Components 容器包含与不重叠；已确认画板中只有「计时中改为已完成」的按钮改为靠右，已获确认。
- [其他页面效果图](issues/18-other-page-visuals.md)：其余 11 个画板各建一个页面设计 ticket，按组件复用顺序串行（day-review → day-versions → task-detail → task-list → goal-list → schedule → rules → stats → settings → setup → snapshot），状态变体由各页按需拆出；[全部页面复现与验收](issues/19-full-replica.md) 收窄为跨页一致性收口。
- [day-review 设计](issues/31-day-review-design.md)：沿用 day-plan 三栏，中栏为待核对提醒、复盘概况（四口径）、计划与实际对比的计划项、计划外活动，右栏复用计划项详情但不提供计划层修改；时间轴为「计划」「实际」双轨；计划外活动复习达标入口两页共用；未来日期重定向到 day-plan；另定跨页侧栏吸附规则（[页面布局与滚动规范](../../docs/design/frontend/page-layout.md)）；状态变体拆至 [day-review 状态变体](issues/42-day-review-state-variants.md)，完成前 day-review 未达页面确认标准。
- [day-review 状态变体](issues/42-day-review-state-variants.md)：18 张变体与 2 张 day-plan 增补定稿，day-review 达到页面确认标准；复盘已确认用 Success、确认后有更新用 Neutral；无正式计划时计划口径显示「—」；计划外活动可选中，两页共用详情（作废、确认任务完成、复习达标与撤销）；运行中计时之后的记录被拒绝时点名计时并提供「修正结束时刻」，另立执行时段冲突反馈规范。
- [构建与检查提速](issues/43-build-speedup.md)：`build.mjs` 新增 `--pages`（拒绝写入产物）与 `--snapshot`，按页面批量渲染；`check-text` 改为单进程，并支持 `--boards`、`--changed`；新增 `jsx-diff`、`compare-boards`、`lint-diff` 工具。完整重建 555→185 s，全量 `check-text` 979→66 s，产物逐像素不变。单进程工具一个进程只能打开一个文件。
- [check-overlaps 按画板范围](issues/44-check-overlaps-board-scope.md)：新增 `--boards`、`--changed`，按顶层画板汇总并保留逐条删除线判定；三页全量报告与旧版一致，按页临时构建验证通过，day-versions 的此项阻塞已解除。
- [day-versions 设计](issues/32-day-versions-design.md)：版本历史为日计划页的 Popover/Panel 覆盖层（宽 440，不另建更宽覆盖层），打开时右栏详情让位；每个版本与上一版本比较、可展开完整内容，第 1 版只显示「由草稿发布」摘要；含过去业务日、滚动、加载中、服务不可用等 6 张变体，day-versions 达到页面确认标准；新增术语「计划版本」。
- [task-detail 设计](issues/33-task-detail-design.md)：页头横跨两栏，下方为 goal-detail 的 912/440 两栏（左栏主栏，两栏顶端对齐），左栏完成标准与执行详情、子任务与依赖（只读）、执行历史，右栏投入、目标归属与可排程、复习序列、属性与变更历史；日计划等详情中的任务名称可点击整页进入，面包屑显示来源日期、返回恢复选中项；含 16 张状态变体与弹窗（完成确认、撤销完成、永久删除与快照残留、更正历史归属），task-detail 达到页面确认标准。
- [过高画板分段导出](issues/45-tall-board-export.md)：Components 高于 headless 导出上限后，`exportPng` 对高于 12000 的画板改用整张 2 倍表面按条缩小，与 CLI 整张导出逐字节相同（平移分段渲染因 float32 舍入最多相差 42/255，不采用），面积上限 3424×26000；`compare-boards` 新增 `--base-area`；task-list 临时构建上 `check-text` 与基线范围比对通过。
- [task-list 设计](issues/34-task-list-design.md)：单栏，横向筛选栏（`Filter/Button`、`Menu/Option`）+ 轻量表格式平铺列表，整行进入 task-detail；默认「状态：待办、已暂停」以可移除标签显示，`/tasks?status=all` 为已清除；期限按业务日期、优先级只用文字、本身累计只计已结束时段；不可排程徽标只标后端判定的待办任务；新建独立任务弹窗与 `Toast/Action`；另定 [状态徽标规范](../../docs/design/frontend/status-badge.md)；16 张变体，task-list 达到页面确认标准。
- [设计审查优化](issues/46-design-review-optimization.md)：2026-11-17 全文件审查后用户确认三批顺序执行。批次 1：导航待确认数量徽标统一 Warning Solid（待处理语义），Solid Info/Success 底色加深至同族 foreground（复议 ticket 17 检查点 1，消 4 个对比度错误），删 `count` 令牌，Badge 说明补 Soft/Solid 分工；批次 2：task-list 名称搜索入口（与筛选叠加、清除筛选连搜索词一起清）与列头「状态 / 开始」，2 张新变体；批次 3：goal-detail 进度内盒改灰底无边框，时间轴固定占用/计划外悬停说明变体（构建新增活动悬停实测类别），控制层间距令牌 control-gap/control-x/control-pad/micro（派生 9/58 与光学 7/18 保留并记录）。审查结论：不需要布局重构。14 张默认导出图与 4 张新变体经用户重新确认（2026-11-17），三批定稿。
- [goal-list 设计](issues/35-goal-list-design.md)：单栏复用 task-list 的筛选栏与表格式列表，整行进入 goal-detail、无新建按钮；进度用里程碑分段加计数、不显示整体百分比（本 ticket 决定）；默认「进行中、已暂停」、筛选排序写入 URL；有待确认提议的目标加 Warning Soft 标记、与导航徽标对应；18 张画板定稿，既有画板像素与 JSX 零变化。
- [schedule 设计](issues/36-schedule-design.md)：两栏 912/440；周模板七日标签 + 有效作息带 + 时段表（跨日按 04:00 切分、前一日承接）、作息例外（列表/编辑/删除、复制有效作息）、活动标签（十类 + 自定义、纳入计划、停用引用检查、`activity_tag.color_key` 持久化十色）、可分配预算（按日期与任务标签）、专注 50/休息 10、复习默认间隔 1/3/7/14/30、研究建议开关；显式保存 + 生效预览（版本自下一业务日、星期一首效日、预算变化）；15 张状态变体与局部状态汇总板；schema 增加 `color_key`（ticket 14 说明补充）。
- [rules 设计](issues/37-rules-design.md)：单栏规则卡片 + 只读决策区；规则正文、适用范围、停用恢复走弹窗，变更历史用右侧 440 浮层；已过期由日期区间派生，目标清空后自动停用且恢复须先选目标；待确认的适用范围提议就地审核；加载、断连、同字段冲突与空状态覆盖；主导航规则数量徽标的隐藏变体留待跨页一致性收口。
- [stats 设计](issues/38-stats-design.md)：单栏分析页（筛选条 + 四项口径 KPI + 实际/预计柱线图 + 分类环形 + 跨周期趋势）；日/周/月与按目标或活动类别；浅色图表只用 Components 已有令牌并以 55–75% 不透明度呈现；时间选择为胶囊 + 日期选择浮层；9 张状态变体；四项口径、不完整周期与未结束计时提示落地。
- [settings 设计](issues/39-settings-design.md)：两栏 912/440（主栏业务日界与时区、运行配置、HTML 只读快照；右栏规划空间、AI 集成）；业务日界/时区在 Dialog 640 预览后确认，无法衔接则阻止；启动方式与运行状态分开，覆盖启动配置无法识别、非受管进程与切换失败；快照路径、最近成功/失败、手动生成、备注开关、云同步与残留警告；AI 集成显示 Codex/Claude Code 的 MCP 与 Skill 状态，安装冲突不覆盖，Claude Code 未验证；12 张状态变体，settings 达页面确认标准。
- [setup 设计](issues/40-setup-design.md)：全屏无主导航，单栏 720（内容列居中，1440/1366 首屏不滚动）；名称、可编辑位置（默认 `~/Planloom`）、业务时区与日界可改，作息显示「未配置」；空/已有空间/非空非规划空间三种目录状态与中断接续；确认创建后整页四步初始化进度，失败显示步骤与原因并可重试；7 张状态变体，setup 达页面确认标准。
- [snapshot 设计](issues/41-snapshot-design.md)：离线 HTML 只读快照定稿为 960 宽居中纸张文档，无主导航、连接状态与操作入口；页头含生成时间/业务日期/过期与隐私提示、8 个等宽日期锚点、日期分区含计划项与计划外记录及发布/复盘状态；只用系统 PingFang SC、自包含；含 1 张关闭备注与反馈的 1440×900 变体，snapshot 达页面确认标准。
- [跨页一致性收口](issues/19-full-replica.md)：2026-11-18 用户确认，「全部页面设计已确认」达成。page-day 令牌保持共存；执行时段冲突以规范规则覆盖；TopBar 加 rules 页 6 个 RulesCount 隐藏变体与 rules「无待确认提议」画板；goal-detail 补「永久删除结果 快照残留」画板；Chart/Legend 对齐 stats 并改实例化（stats 像素不变）；Switch/Tooltip 说明补全；settings「需处理」改 Soft；page-layout.md 表补全。全量回查：247/247 文字缺失 0、243/245 基线画板逐像素一致、14 页 check-overlaps 无新类别、theme.css 与 28 张默认导出图逐字节不变。
- [API 草案与 MCP 工具映射](issues/15-api-draft.md)：成功响应统一 `Result<T>`、错误 `Problem`、DTO/VO 命名（ADR 0012，不可降级）；`/api/` 无版本段、PATCH 三态、`x-mcp-tool` 即 MCP 权限、`200`/`201`/`202` 区分生效与待确认；页面聚合读取、状态转换用动作 operation、Web 专属预览、后端计算 `allowedActions`、差异来源按字段；MCP 工具清单定稿（MCP 进程生成幂等键、`RESULT_UNVERIFIED`）；两渠道可写字段不同时按渠道拆分 operation；契约骨架与初步设计覆盖对照已产出，其余 operation 由契约生成探针之后的五个模块契约 ticket 写入。
- [契约生成探针](issues/47-contract-codegen-probe.md)：锁定版本实测 10 项均无技术阻塞——`Result<T>` 用原生 `schemaMappings` 全限定泛型映射（无定制模板、不生成 `*Result` 类）；2xx `data` 不同时用 `WriteOutcomeVO`；`Problem`、PATCH 三态与未知字段拒绝靠 Jackson 全局配置并经 validator 校验；Orval `forceSuccessResponse` + mutator `ErrorType` 使类型与运行时一致；MCP 三类转换经真实 Codex 验证（需 `default_tools_approval_mode="approve"`）；必须出现且可为 null 的对象改用 `anyOf` 可空引用（用户决定，修订 ADR 0006 子集）；Redocly 三条自定义规则有最小实现。

## Not yet specified

- MCP 评估（`mcp-builder` Phase 4）需要的稳定种子数据：数据库结构已定稿（[schema.md](../../docs/design/database/schema.md)），形状还要等 API 草案完成后才能确定。

## Out of scope

- 平板与手机布局、国际化、云同步、Web 调用 AI：已在澄清开始前排除。
- 暗色模式：需求未提及，只做浅色主题，避免页面画板与状态变体加倍（[前端组件库与 UI 相关选型确认](issues/24-ui-stack-selection.md) 第一轮）。
- 原文缺号的需求（F34、F39、F40、F47、F52、F63、F70–F76、F82）：原文声明只含最终有效功能。
- 各切片的 spec 与实现 tickets：map 完成后由 `/to-spec`、`/to-tickets` 产出。
