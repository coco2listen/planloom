# 工单 13 逐行证据候选映射

状态为候选映射。核对范围包括 [delivery 逐行索引](../../../delivery.md#逐行验收索引)、[原覆盖表](../../../coverage.md)、[工单 12 逐行证据](../../implementation/12/coverage.md#逐行证据)及下列专项证据。62 个唯一 ID，按索引顺序排列，其中 56 个 Web 行、6 个本地发行和 AI 交接行。

表内常规用例是集成 worktree 的 `web/tests/<名称>.spec.ts`。可用 [工单 12 最终集成日志](../../implementation/12/planloom-step3-final-rerun.log)的用例标题对账。该记录对应 `f6508b530b9533d9f6e0dc58e29272dbd88bf6e5`，3 项打包冒烟、304 项 Chromium 常规回归，另有默认跳过的 TA06 严格门禁。每行工单 13 结果待登记。单项测试通过只覆盖该快照实际执行的输入、状态与视口。真实 Chrome、VoiceOver、实体触点、系统窗口和性能轨迹按实际场景登记。

| ID | 常规 Playwright 候选 | 专项证据、适用边界与待查缺口 |
| --- | --- | --- |
| SH01 | `packaged-smoke`、`welcome`、`shell-narrow-layout` | 04 路由、品牌、旧 `/setup`、浏览器前进后退和数据库降级返程。 |
| SH02 | `shell-narrow-layout` | 04/09 五页 × 八宽根溢出、真键盘 Tab、360 下 12 条待确认和连接状态。触点为 Chromium 仿真。真实触点目标大小与导航进入待实机。 |
| SH03 | `shell-narrow-layout`、`goal-detail-browser`、`stats-core` | 04 记录 HTTP Problem、SPA 键盘返程、无效业务日期、未来复盘跳转、缺失目标。原表的过长搜索组合没有直接样本。 |
| SH04 | `workspace-recovery`、`workspace-availability`、`shell-narrow-layout`、`schedule-direct-edit`、`execution-in-progress` | 10 覆盖有/无已加载上下文、原 DOM 同/新 PID、数据库降级及旧草稿不能写入新 SQLite。03/05 补矩阵、局部格与执行备注。 |
| SH05 | `cross-site-consistency`、`day-review`、`goal-pending-review`、`permanent-goal-task`、`goal-archive-browser` | 12 与独立 B10 `interaction.spec.ts` 涵盖迟到/退出重开、礼貌状态及不抢焦点。07 核对四秒提示到期前后按键。真实 VoiceOver 与系统窗口待分场景取证。 |
| WE01 | `welcome`、`integrations` | 04 两客户端拆装、同客户端 MCP/Skill 配对、待信任、轮询焦点和旧引导保留。原 B07 尝试旧 `aiSkipped` 是历史观察；04 用现行规则验证。真实客户端和读屏待实机。 |
| WE02 | `welcome`、`core-loop` | 04/03 验未配置、503 重试、作息保存后返欢迎、背景读回和继续焦点。375/reduce 已验证在欢迎页等待读回后焦点进入「开始规划」，实际从作息面包屑返程样本使用 375 默认偏好。 |
| DY01 | `day-view-return`、`dayplan-visual`、`shell-narrow-layout`、`day-review` | 06 桌面面包屑和窄屏浏览器历史恢复选中项、非零滚动与原任务链接。04 补日期错误和触点仿真。 |
| DY02 | `day-plan-slot-conflict`、`draft-task`、`dayplan-visual` | 06 四个具体用例覆盖双窗口、空时段加减、同值误认、较新移除和附近焦点。原表所列筛选叠加移动的组合尚未定位直接样本。 |
| DY03 | `dayplan-schedule`、`schedule-dst` | 06/03 对应 `DayPlanContractTest`。当日例外加入、移除/恢复继承、断线保稿、原请求及 DST 重复时刻。 |
| DY04 | `draft-history`、`day-view-return`、`draft-versions-visual`、`draft-task` | 06 草稿长名称/理由、差异及修订同时呈现，390 根溢出 2964→0。另端新修订造成 409 后重新审核。 |
| DY05 | `day-command-recovery`、`draft-versions-visual`、`core-loop` | 01/06 真实发布、拒绝、三种回执分叉、旧请求验证及目标日期焦点。整页硬刷新后的待核实接续仍有原会话内存边界。 |
| DY06 | `draft-versions-visual`、`core-loop` | 06 双宽历史、完整版本、503 恢复。B10 `interaction.spec.ts` 另测两个动态偏好、退出重开、请求取消和迟到 GET。12 最终集成独立 B10 有 1 项记录。 |
| DY07 | `day-review`、`day-view-return` | 06 狭窄长名称根溢出 755→0，仅计划外、未来回跳、待核对、轴与详情和读回。复盘物理触点操作两栏待实机。 |
| DY08 | `day-review`、`day-command-recovery` | 01/12 计时继续、只确认一次、补录、重复请求 409。12 在实际 DOM 观察唯一礼貌状态并保忙态焦点，实际读屏播报待实机。 |
| EX01 | `day-command-recovery`、`task-execution`、`core-loop` | 01 各类回执、唯一时段、切换快速重复 Enter、重锁和跨日 600 秒。12 补 3.1 秒显示稳定且不进实时区。计时路径全刷新后的待核实仍有会话边界。 |
| EX02 | `task-execution`、`execution-in-progress`、`task-completion` | 05 重锁、快速重复提交、任务完成与执行反馈边界、撤销、零值及并发读回。原表的反馈减动态焦点组合未定位直接样本。 |
| EX03 | `execution-in-progress`、`disposition`、`day-review` | 05 两入口同字段保稿、选区、正文冲突、空值、重叠及首尾衔接。审计来源和时间只在真实写入 409 详情内验证。 |
| EX04 | `unplanned-activity`、`unplanned-review-link`、`execution-in-progress`、`cross-site-consistency` | 05 真停服新 PID 复原名称、任务、时间、选区和跨库隔离。12 在 390 两种动态偏好覆盖开关、取消与空白重开，实体触点待实机。 |
| EX05 | `unplanned-deletion`、`permanent-execution-deletion`、`stats-analysis`、`day-review` | 07/09 核对作废、恢复与删除对应 0／1200／0 秒，危险操作、引用变动与删除所选项后回区域标题。 |
| EX06 | `review-sequence`、`due-review-rounds`、`day-review`、`draft-task` | 06 以 390/reduce 测到期卡、日计划和复盘到原轮次并返原日期、焦点与滚动，终态和无资格由实际服务读回。 |
| GO01 | `goals-empty`、`goal-list-browser`、`goals-visual`、`goal-archive-browser` | 08 附补验修复外端改名导致筛选退出时的相邻聚焦。02 覆盖 390、1366、1440 的归档返回与原筛选位置。快速实体触点待实机。 |
| GO02 | `goal-edit-browser`、`goal-detail-browser`、`goal-edit-http`、`goal-edit-route-http` | 08 404、同字段比较、阶段定位及同库换 PID；10 补共享布局保护。真实标签页整页刷新及未决 PATCH 正在提交时换 PID 的完整组合未定位。 |
| GO03 | `goal-detail-browser`、`goal-redesign-evidence`、`outcome-evidence-browser`、`workspace-recovery` | 08 成果证明增改撤、达成及独立依赖。10 已补实际新 PID、降级、保留阶段成果证明的说明、链接和选区。长路线实体触屏横滚待实机。 |
| GO04 | `goal-tasks-browser`、`goal-dependency-lock`、`task-dependency-lock-browser` | 08 真实分组、另一端更新名称与重新锁定。目标编辑时锁重算的具体叠加仍需直接证据。 |
| GO05 | `goal-lifecycle-browser`、`goal-completion`、`goal-lifecycle-http` | 08 真实暂停/取消、完成/撤销、差异影响和过时重新核对。原表的对话中断点换位与提示关联未定位直接样本。 |
| GO06 | `goal-archive-browser` | 02 三宽键盘/鼠标、撤销、较新版本和两类丢回执；实际提示到期与真实空间更换／整页刷新时续接撤销未定位。SH05/07 有通用提示到期证据。 |
| GO07 | `goal-pending-review`、`pending-change-browser`、`pending-change-http` | 08 的 B10 单项和多项、两种动态偏好、暂扣真实回执及用户移到设置后焦点保持。09 补规则共享审核与徽标。 |
| GO08 | `goal-deletion-browser`、`goal-soft-deletion-history`、`permanent-goal-task`、`history-business-sources` | 07 真 Chromium 双窗口更改引用并重新核对，原筛选/120 px 回落、阶段里程碑历史。真实 macOS 窗口交接待实机。 |
| TA01 | `tasks-browser`、`tasks-http`、`task-execution`、`cross-site-consistency`、`tasks-visual` | 07/08 测条件、相邻焦点、原锚点和自动更新，12 补归档开关。任务列表历史严格画板见下。 |
| TA02 | `tasks-browser` | 08 窄屏浏览器键盘实际新建、表单校验、筛选排除后显示并使用「查看」。实体触屏无 hover 及新建提示的自身到期边界待证。 |
| TA03 | `tasks-browser`、`day-view-return`、`task-execution-history` | 08 子任务同/新 PID、放弃、原日期链接返程。任意来源的活动级返焦未纳入已测几个入口。 |
| TA04 | `task-dependency-lock-browser`、`task-completion`、`task-execution` | 08 实时重锁与任务完成、撤销、归档边界。原表的撤销期间另端完成组合未定位直接样本。 |
| TA05 | `task-execution`、`stats-analysis` | 08 历史归属、冻结事实、真实待确认和关闭结果焦点。更正草稿在真实换 PID 时续作尚无该入口自身样本。 |
| TA06 | `permanent-goal-task` | 07 真回执、预览范围、390 长文零溢出、取消重开、跨空间及提示到期。520×268 删除弹窗专用严格门禁须独立启用，有最终集成双宽证据。服务无法造出应用管理 HTML 快照残留的成功响应，人工处理分支待验证；会话硬刷新与真输入单列。 |
| TA07 | `task-execution-history`、`day-review`、`day-view-return`、`review-sequence`、`due-review-rounds` | 08 独立测试加载失败／重试、往返原条目；06 三个复习往返入口。任意跨页入口的轮次返焦没有直接样本。执行历史加载更多的历史严格画板见下。 |
| HI01 | `entity-history`、`history-business-sources`、`rule-history` | 08 对象历史游标、来源、长正文、末页焦点、已删除引用。原表的重复读回、空来源和窄屏焦点未全部定位到独立专项。两个历史严格画板见下。 |
| SC01 | `settings-schedule`、`schedule-public-states`、`cross-site-consistency`、`welcome`、`dayplan-schedule` | 03 提供 `ScheduleContractTest`；12 B08 作息保存忙态、一次「已保存」及次次编辑读回。矩阵窄屏实体触点横滚/取消待实机。 |
| SC02 | `schedule-direct-edit`、`settings-schedule` | 03 多格选区、断点 1200/1201、Shift、拆合、CDP 触点实际 HTTP 保存。模拟 blur/触点与实际跨窗口、真实触点分别取证。 |
| SC03 | `schedule-direct-edit`、`schedule-visual`、`settings-schedule` | 03 与 B08 `motion.spec.ts` 记录两动态偏好、旧指针释放、原生失捕获、轮滚/键盘接管、取消返焦及快速再按。实体触点与系统窗口待实机。 |
| SC04 | `schedule-direct-edit`、`schedule-public-states`、`workspace-recovery` | 03 同 PID、实际新 PID、重载、双层草稿、另一端并发及新空间隔离。单独覆盖保存回执成功后读回失败，原表的保存挂起再整段断线组合未定位。 |
| SC05 | `schedule-visual`、`workspace-recovery` | 10 颜色、保留另端更名、按 ID 回焦、定位引用星期格及业务日期。减动态定位、色名/色标的实际 VoiceOver 读法待证。 |
| SC06 | `schedule-preferences`、`cross-site-consistency`、`repetition-settings` | 10 各组独立提交、冲突和原键读回；12 的两种偏好直接观察为归档/复盘自有 thumb 及作息忙态。此行的深度研究建议开关减动态及自身关闭时序需对应证据。 |
| RU01 | `rules-browser`、`shell-narrow-layout` | 09 核对业务日及后台审核保持选项；04 长规则、多位徽标和窄屏。 |
| RU02 | `rules-browser`、`rules-http`、`rule-history` | 09 390/reduce 两次 409 以及实际 v3、键盘焦点和根溢出 0。规则变更历史的跨入口严格画板归 HI01，关联本行。 |
| RU03 | `rules-browser`、`pending-change-browser`、`pending-change-http` | 09 390/reduce 按键拒绝/确认、徽标 2→1→0、焦点和实际适用范围；真实播报待 VoiceOver。 |
| RU04 | `decisions` | 09 决策独立读失败、关联对象删除、浏览器回原分组与双宽严格画板。实际辅助技术阅读顺序待实机。 |
| ST01 | `stats-core`、`shell-narrow-layout` | 09/B09 双阶段读回保旧图和焦点、快速切换及长目标范围根溢出 756→0。另有 09 双宽主图严格证据。 |
| ST02 | `stats-analysis`、`stats-core`、`day-review` | 09 键盘和模拟触点读取不同桶、未计入进行中/较旧尺寸留在绘图区，另有 09 双宽分析区严格证据。实体触点、VoiceOver 及减动态读回组合待证。 |
| SE01 | `settings-sections`、`welcome`、`shell-narrow-layout` | 10 B09 与 12 涵盖四区、读取/重试、735→390、相对标题位移 0 和键盘/滚轮/指针接管。原 B09 整页高度和滚动读数相差 2 px，记录保留。实体触点锚点待实机。 |
| SE02 | `business-day-settings`、`settings-visual` | 10 原键核对、分时区/日界立即和待生效、受影响日期及保稿；系统原生窄屏选择器和读回滚动需对应环境。 |
| SE03 | `integrations`、`settings-sections` | 10/11 用隔离项目与真实安装器核对过期目录响应、不同原因和详情。原表的窄屏连续失焦后收起错误详情的键盘落点未定位直接样本。 |
| SE04 | `integrations`、`integration-claude` | 10/11 真安装器、项目受管配置和待信任 UI 已留样；实际 Codex/Claude 新会话加载、信任与授权需正式发行链。 |
| SE05 | `runtime-settings` | 10/12 键盘、实际配置与日志复制，权限/超时夹具及两动态偏好；11 临时 launchd 独立取证。剪贴板拒绝、断线时保留本地操作的叠加未定位直接样本。 |
| SE06 | `settings-visual`、`workspace-availability` | 10 路径、空/非空、取消、完整旧路径及失败重启；迁移／清理失败另见 `PlanningSpaceStartupTest`、`workspace_startup.py`。窄屏这些取消/失败分支的焦点待直接证据。 |
| SE07 | `workspace-recovery`、`workspace-availability`、`settings-visual`、`welcome` | 10 真实新 PID、同库保稿及跨空间保护。原编辑复位仅按已验入口计，其他入口可关联 03/05/08。 |
| LO01 | `runtime-settings`（Web 状态关联） | 11 `installed-cli-chain.log`、CLI 与临时 launchd 回归、`workspace_startup.py` 涵盖启停、身份、退出码、超时和日志。正式安装包/原生 Finder 组合待记录。 |
| LO02 | — | 11 的 `installed-cli-chain.log`、`java-precondition.log`、`install-planloom.test.mjs` 覆盖终端运行原安装脚本、配置保留、JDK/Node 和端口检查。Finder 双击、继承 PATH 和候选正式发行升级仍需真实样本。 |
| LO03 | `integrations`、`integration-claude`（隔离 Web 关联） | 11 原 `安装 AI 集成.command`、实际项目配置、真实 Inspector 及 `planloom-integrations.test.mjs`；Finder 和原生客户端发现/信任各自登记。 |
| LO04 | — | 11 `inspector-journey-9Vk3Ky/projection.json` 记录已安装进度脚本、续接、原阶段 ID、单独写入授权状态、说明写入、重大操作提议及 Web 读回；由夹具选择工具。实际客户端 Goal Planning 对话与审批待正式会话证据。 |
| LO05 | `core-loop`、`draft-versions-visual`、`day-review`（Web 和 HTTP 环节） | 11 Inspector 投影涵盖同一草稿修订和轮次，拒绝 MCP 发布、390 Chromium 实际 Web 发布；`plan-arbitration.ts` 为评估。原生会话的草稿差异裁决、回执/失败话术及用户授权需直接证据。 |
| LO06 | `request-protection`、`core-loop`、`day-command-recovery`（HTTP 环节） | 11 `mcp-original-space-red.json`、`inspector-final.log`、12 最终 Inspector 投影覆盖真实 stdio、原键读回与跨库不写。原生客户端加载、工具批准及 Web 交接须对应正式组合。 |

## 历史严格画板

| 工单 13 行 | 强制视觉用例 / 快照 | 冻结基线结果 |
| --- | --- | --- |
| `HI01`，关联 `RU02` | `entity-history.spec.ts:143` / `entity-history-formal.json`，`rules_变体_变更历史` | 1440×900、1366×768 均超容差。[冻结报告](../../implementation/07/history-formal-frozen.json) |
| `HI01`，关联 `TA06` | `history-business-sources.spec.ts:80` / `history-deletion-formal.json`，`task-detail_变体_变更历史_子任务已永久删除` | 1440×900、1366×768 均超容差。用例的业务夹具实际验证已删除阶段／里程碑历史与阶段占位，参考图名为已永久删除子任务。[冻结报告](../../implementation/07/history-formal-frozen.json) |
| `TA07` | `task-execution-history.spec.ts:11` / `s3-task-execution-history-formal.json`，执行历史加载更多 | 1440×900、1366×768 均超容差。08 前后各为 44,623／35,953 像素，截图哈希一致。[冻结报告](../../implementation/07/execution-history-formal-frozen.json) · [08 像素结果](../../implementation/08/strict-pixels.json) |
| `TA01` | `tasks-visual.spec.ts:11` / `tasks-list-formal.json`，任务列表 | 1440×900 超容差，1366×768 在阈值内。08 前后各为 7,824／6,730 像素，截图哈希一致。[冻结实际](../../implementation/08/main-task-list-formal/tasks-list-formal-actual.json) · [08 像素结果](../../implementation/08/strict-pixels.json) |

TA06 的 `permanent-goal-task.spec.ts` 「任务删除弹窗对照双视口正式画板」另有锁定记录。原 B11 的两个视口均为实际 520×268 对原参考 520×284；07 审阅业务内容并按各视口实际弹窗裁剪后，12 集成的独立强制门禁两宽均为 520×268、像素差异 0/139,360、根溢出 0。[原 B11](../../spec-chromium/formal-visual/result.json) · [07 审阅](../../implementation/07/review.md) · [最终集成](../../implementation/07/final-integration/)

## 证据索引与对账边界

- 主责专项记录包括 [01 发布与计时](../../implementation/01/ticket01-report.md)、[02 归档与撤销](../../../issues/02-goal-archive-undo.md)、[03 作息](../../implementation/03/coverage.md)、[04 壳层与引导](../../implementation/04/planloom-04-acceptance.md)、[05 执行](../../implementation/05/planloom-ticket05-acceptance.md)、[06 日工作区](../../implementation/06/planloom06-acceptance.md)、[07 删除](../../implementation/07/review.md)、[08 目标任务历史](../../implementation/08/coverage.md)、[09 规则与统计](../../implementation/09/acceptance.md)、[10 设置恢复](../../implementation/10/coverage.md)、[11 本地与 AI](../../implementation/11/coverage.md)、[12 跨页一致性](../../implementation/12/coverage.md)。较早的 B01–B03 及 B04–B11 分见 [基线 Chromium 目录](../../chromium/README.md)及[专项入口](../../spec-chromium/README.md)。
- 12 将 LO01–LO06 合写一行，本表用 11 的条件证据拆回六行。56 个 Web 行各有常规候选。DY06 的 12 表只给 B10，按 06 补上 `draft-versions-visual` 与 `core-loop`。LO02、LO04 的直接入口为安装脚本/CLI/Inspector；其余四个 LO 行所列 Chromium 只验证相关 Web/HTTP 面。未发现没有任何候选证据的 ID。
- 常规集成 `verify`、专项隔离脚本、严格视觉、真实客户端和发行链是不同命令或环境。历史失败只证明冻结基线和记录中的候选，工单 13 需引用自身的候选运行结果。真实输入、正式安装与中断证据按实际设备、视口、步骤、结果和复测条件登记。
