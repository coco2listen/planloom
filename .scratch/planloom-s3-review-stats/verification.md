# S3 验收对账

S3 的交付与联验使用 JDK 25.0.4.1、Playwright Chromium、DPR 1 和真实 Flyway SQLite。按依赖完成 01–19 后，以 20 的打包主链与跨片证据收口。详见 [S3 spec](spec.md)、[验收清单](../planloom-clarify/assets/implementation-acceptance.md) 和 [20 工单](issues/20-verify-s3-and-reconcile.md)。

## 统计页定稿接入（2026-11-29）

原项目 `dev` 在 `299194d2` 上接入 `stats-bcce6fd7c90c`。本节记录新定稿的验收，后文的 15、16 号画板记录对应 S3 历史版本。[原项目入口](http://127.0.0.1:5173/stats) · [同一原项目的隔离样例入口](http://127.0.0.1:43210/stats) · [定稿及 S01–S05](../../../frontend-lab/previews/planloom-stats-selection/SPEC.md)

| 原项目验收项 | 结果 | 实测证据 |
| --- | --- | --- |
| P01 · 设计 | 通过。1280、961、960、390、320 px 下与运行中的工作台使用同一份样例，整页像素差和横向溢出均为 0。宽屏分类栏宽 440 px、栏距 24 px，960 px 起单列。透明边框、字号、柱线、图例、提示和三个浮层均已比对。运行中计时仅出现在统计口径。 | [五档布局和分类边界](evidence/stats-bcce6fd7c90c/design/design.json) · [定稿存档及悬停色标](evidence/stats-bcce6fd7c90c/design/supplement.json) |
| P02 · 业务与交互 | 通过。日周月、按目标和活动类别、单项范围、未归属和空周期均与原统计服务一致。共享投入 1 小时的样例显示分类合计 104.7%。覆盖业务日界与历史时区、计时两态、快速切换、保留旧读数、两阶段读取和失败重试。主图与趋势支持方向键及触点查值，日期、范围和口径浮层关闭后回焦。 | [业务快照](../../web/tests/expected/stats-analysis-browser.json) · [跨日计时](../../web/tests/expected/stats-overnight-timer.json) · [等待、重试、触点与导航](evidence/stats-bcce6fd7c90c/interactions/readouts.json) |
| P03 · 工程回归 | 通过。Web 生产构建、TypeScript 检查及 5 项 Vitest 通过。JAR 内的入口 HTML、JS、CSS 与 Web 构建产物逐字节一致。隔离 JAR 上 12 项统计 Playwright、2 项跨页用例均通过。严格像素回归与定稿存档在 1280、320 px 内容区分别相差 60、88 px，阈值均为 1000 px。后端统计契约用例用 9 条 SQL 读取 4800 条有效时段，通过。Vite 保留现有的单包超过 500 kB 提示。 | [打包日志](evidence/stats-bcce6fd7c90c/business/package.log) · [统计回归](evidence/stats-bcce6fd7c90c/business/playwright.log) · [像素读数](evidence/stats-bcce6fd7c90c/business/visual-pixels.json) |

接入时修复了凌晨计时开始日期。上海时区 11 月 17 日 02:15 开始、日界为 04:00 的计时，归属 11 月 16 日业务日。修复前口径错误显示「11月16日 02:15」，修复后按当地自然日显示「11月17日 02:15」，运行期间实际投入仍为零。分类组件替换后清除了旧环形图样式。跨页用例也已按当前任务详情的「更多任务信息 → 变更历史」入口复验，原业务期望通过。

主预览使用原项目数据。状态变更测试使用独立 SQLite 和测试时钟，32 项、长名、零值与缺失占比等分类边界通过隔离浏览器响应验证。慢响应和故障由浏览器注入，成功读取由真实后端提供。触点实测使用 Chromium 移动视口模拟。

## 打包主链与渠道

- **Verified** · 独立 `PLANLOOM_HOME` 的打包 JAR。健康检查核对 PID，初始化后核对应用与数据库路径。完成需复习的任务，写入次日草稿并在 Chromium 发布 `REVIEW` 计划项。推进业务时钟，计时 10 分钟并确认首轮达标。进入复盘补录 5 分钟、保存「继续」并首次确认。统计读回计划预计 30 分钟、计划内实际 900 秒。任务变更历史读回首轮达标的业务日期、承载类型和 Web 来源。复盘专用查询与持久化操作读回首次确认，同步验证合法 MCP 只读投影。见 [主链快照](../../web/tests/expected/s3-packaged-journey.json)。
- **Verified** · 51 个新增与扩展 operation，38 个 Web 专属、10 个双渠道、3 个 MCP 专属。真实 HTTP 对照无效 Bearer、错误 Host、错误 Origin、跨站 Fetch Metadata 各 51 组，合法 Web/MCP 渠道 102 组。未初始化探针检查过滤顺序，真实业务场景检查字段、执行动作和读写。已初始化时缺 CSRF 的复盘确认也返回 403。清单与冻结契约逐条对照，运行时及测试独立于 YAML。见 [渠道快照](../../web/tests/expected/operation-channel-matrix.json)。
- **Verified** · 逐票的 Web 构建、JAR 打包、SQLite 事务及浏览器证据均已归档。最终合并门禁在同一提交上依次执行 Web `npm run build`、后端 `./mvnw package`、`./mvnw clean verify spotless:check pmd:check`，并用验证后同一 JAR 跑全部普通和严格 Playwright。契约的 Redocly、结构检查和反向夹具通过。合并 PR 记录最终提交、门禁计数及最终严格视觉残余。
- **Verified** · 审阅 S3 累计 diff 和期望快照。普通预检发现初始化截图在两个视口捕获不同迁移进度，先等待界面显示断点实际暂停的迁移步骤，重跑 3/3。任务详情已有快照改为记录是否可翻页，以及按加入历史后的实际侧栏高度核对吸附。定向重跑 2/2，保持滚动约束和横向溢出检查。

## 验收清单对账

结果只覆盖各行的 S3 部分。各工单的 Comments 保留前置、真实入口、决定、原始快照名和剩余差异。

| 清单 | 结果及主入口 | 证据 |
|---|---|---|
| A2 | Verified · 隔离 JAR，Web 专属的复盘确认、达标及撤销、序列修改、执行历史和执行编辑拒绝合法 MCP 凭据。 | 渠道矩阵及 01、08–10、12–14 |
| A3 | Verified · 隔离 JAR，Web 调用两条 MCP 处置意愿写入和整份草稿替换被拒绝。 | 渠道矩阵及 03、08 |
| A5 | Verified · 隔离 JAR，双渠道读取事实一致，发回按渠道过滤的可用操作。处置意愿经各自入口共享承载版本和冲突来源。 | 01、02、07、08、11、13、15、17 及主链 |
| E1 | Verified · 真实 HTTP，已发生执行的归属按物化事实读取，之后改当前归属不改历史统计，历史归属更正可按生效范围更新统计。 | 16、19 |
| E3 | Verified · 真实 JAR，撤销任务完成后的复习序列作废读回，任务完成和撤销的变更通过公开历史入口。 | 01、17、19；S2 保留里程碑及成果证明写入证据 |
| E4 | Verified · JDK 25 正式装配，复习达标保护经独立读取服务，Spring Bean 启动和 SQLite 事务均通过。 | 09、10 及主链 |
| E5 | Verified · MockMvc + SQLite 及真实分页。4,800 条时段，详情初测 33 条查询、合入完整审计后 35 条，分页稳定 9 条，各 1 连接。样本扩增时增加 0 条查询。体积 431,615 / 857,323 字节，初测 20 / 25 毫秒。JAR 复核计划内外达标、撤销后读回、浏览器轮次和确认时刻。 | 14；MCP 实际上下文交 S4 |
| F3 | Verified · JAR，第三轮不满足到期或轮次先后分别拒绝，同键仍读回原 201。 | 09 |
| F4 | Verified · JAR，结束撤销第五轮回到进行中，暂停仍暂停，作废拒绝；有效达标阻断作废或删除。 | 10 |
| F7 | Verified · MockMvc + SQLite，真实写锁下两请求只提交一次，幂等重放、唯一索引违例无半写。 | 09 |
| G1.1–4 | Verified · JAR，当前月截至 16 日并纳入该日全天计划，包含当前差值且排除出完整周期均值，覆盖空完整周期与参数。 | 15、16 |
| G1.5 | Verified · JAR，按已清空范围的规则状态验证恢复后的真实历史和 `CURRENT`。触发该状态的目标永久删除留待 S5。 | 18 |
| G2 | Verified · JAR，同耗时独立时段各计入，三目标共享按时段去重；保留计划缺失与筛选为零的差别；规则、复习、例外重建、非快照删除的可读数据逐项核验。同 operation 一条。 | 15、17–19 |
| G4 | Verified · MockMvc + SQLite，统计 4,800 条有效事实 9 条查询，历史 1,001 项 / 15,000 已执行提议下每页 15 条查询、1 个只读连接。V1 实际确认来源查询为 `SCAN p`，独立 500 次批查平均约 0.94 毫秒。候选部分索引留待 S5 升级流程可用后复测。 | 15、17 |
| G5 | Verified · 真实业务 HTTP 读回全部 49 个历史字段、14 种值块，非空新旧字段的类型及序列化块不一致为 0。 | 17、19 |
| G6 | Verified · JAR，周模板、业务日界、同版本接入无新增历史，专用执行历史与通用历史按契约各读相应事实。先前打包 JAR 创建的 V1 空间可原配置重启、新目录接入及继续写入，接入后仅有原 V1 迁移记录。 | 17 |
| H3 | Verified · JAR，`REVIEW` 发布及计划层新增、移动、删除可追溯，复盘确认写入来源与日期。窗口与发布文件由 S5 联验。 | 04、13 和主链 |
| I1 | Verified · JDK 25、正式 Flyway、MockMvc 和 JAR，达标唯一性、执行承载防护、复盘与按日计划层、统计和历史跨片读取。 | 01–19；约束并发主证据 09、10 |
| J1 | Verified · MockMvc + SQLite 及 JAR，复盘和统计按时段开始归属，覆盖日界变更、DST 及当天区间，读取按同一快照。 | 11、16 |
| J2 | Verified · JAR，`REVIEW` 发布重查，新增移动删除推进版本，读回版本内原任务与轮次。 | 04 |
| J3 | Verified · JAR，复盘补录、冲突修正、作废恢复和计划统计随有效事实。 | 12、15 |
| J5 | Verified · MockMvc + SQLite，确认复习达标的唯一约束映射成契约错误且写入整体回滚。 | 09 |
| J7、J8 | Verified · MockMvc + SQLite 与 JAR，复习序列作废、暂停等非法状态写入被阻断。有效达标、撤销只能走专用受约束操作。 | 01、09、10 |
| J9 | Verified · JAR，历史归属更正使指定任务和目标统计按生效范围更新，理由及来源可追溯。 | 16、19 |
| J10 | Verified · JAR，非快照删除按契约返回 410 或受限条目，旧字段内容已清除并给出占位引用。 | 19 |
| J11 | Verified · MockMvc + SQLite，复盘和统计分别验证单时刻、单快照与零写入，复习到期和历史验证固定批量查询。 | 02、11、15、17 |
| J13 | Verified · 真实 HTTP，复习序列和处置意愿按同字段冲突及实际来源呈现，历史按 operation 去重，多来源合并读回。 | 01、08、09、17 |
| J14 | Verified · 真实 HTTP / Chromium，复盘禁止计划层写入及新开计时，合法写入复核并刷新，冲突后可保留输入并重试，确认和撤销回写共享读模型。 | 09、12、13 及主链 |
| J17 | Failed · 全量严格视觉，实测超标逐项放行。双视口横向溢出为 0，严视觉期望保留原阈值。见下方记录。 | 02–06、09–14、16–19、20 |
| J18 | Verified · Chromium，双视口复盘长短栏滚动及跨页刷新，确认弹窗 Esc 回焦及提交防重。 | 11–13 |
| J20 | Verified · Chromium，筛选后分类保持全量，占比舍入 0.1%，环形分类按实际时段、中心按去重总量，显示共享投入和记录桶。 | 16 |
| J29 | Verified · 真实 JAR，复盘首次确认的日期、时间和操作原子写入；快照窗口和实际 HTML 输出由 S5 联验。 | 13 和主链 |
| S3 补充 · 处置意愿 | Verified · 真实 HTTP + JAR，两种承载、Web 与 MCP 写入、冲突及版本复读，任务和执行状态保持原义；浏览器共用详情双视口严格通过。 | 08、12 及主链 |

## 严格视觉放行

口径为 Chromium、DPR 1，按 S1 固定字体和 `pixelmatch` 阈值。下表的像素顺序为 1440×900 / 1366×768，各样本阈值均为 7,000 像素。每条差异仍按 Failed 登记，相关工单的严格视觉方框未勾选。最终全量门禁的用例计数和复测实测值记录在本次合并 PR 描述。

| 工单和状态 | 实施时严格像素差 | 放行依据及后续 |
|---|---:|---|
| 02 · 到期资格和草稿 | 48,079 / 46,018 | 主页面正式示例的数据与资格夹具不同。资格、原因及两个视口布局已取证。见[后续票](visual-follow-ups/02-due-reviews.md)。 |
| 03 · 草稿同轮拆块及冲突 | 45,157 / 44,630 | 正式板含更多任务、作息与 AI 理由。真实两渠道、同日拆块和资格失效均已验证。见[后续票](follow-ups/04-mixed-review-formal-visual.md)。 |
| 04 · 正式计划、草稿混合 `REVIEW` | 正式 34,573 / 32,291；草稿 46,127 / 45,603 | 对应草稿和正式页的时间轴、行及默认夹具仍有差异，保留发布和执行的真实证据。见[后续票](follow-ups/04-mixed-review-formal-visual.md)。 |
| 06 · 目标详情 | 见工单逐场景表，默认 49,001 / 44,871 | 保留已定的里程碑与阶段顺序、真实投入和排程计数。变体底页、弹层及复核样本依工单追踪。见[后续票](follow-ups/06-goal-detail-formal-visual.md)。 |
| 09 · 达标及拒绝 | 达标 57,729 / 50,762；顺序 63,685 / 57,242；到期 61,676 / 55,246；重复 59,398 / 53,061 | 09 的拒绝入口为日计划，复盘画板夹具和页面状态不同。业务结果及共享右栏状态已读回。见[后续票](visual-follow-ups/09-review-pass.md)。 |
| 10 · 承载有效达标与撤销 | 9,200 / 9,200 | 范围卡、轮次、时段及达标行位置差异。保留承载阻断与撤销交互证据。见[后续票](visual-follow-ups/10-review-undo.md)。 |
| 11 · 复盘整页 | 当天 50,248 / 50,965；过去 60,575 / 51,278；无计划 16,717 / 16,651 | 阅读口径和侧栏滚动已验证。继续对齐日期工具栏、时间轴以及计划内外列表。见[后续票](visual-follow-ups/11-day-review.md)。 |
| 14 · 执行历史加载更多 | 44,623 / 35,953 | 画板四个近期日期与接口七日约定不同，关系区及执行行仍有差异。真实加载、失败和重试已通过。见[后续票](visual-follow-ups/14-task-execution-history.md)。 |
| 17 · 对象历史浮层 | 目标 50,430 / 38,083；规则 77,808 / 72,957 | 目标和规则底页、记录夹具、浮层密度仍有差异。任务浮层独立正式画板 Unverified，浏览器读回、续页和零横向溢出已验证。见[后续票](visual-follow-ups/17-entity-history.md)。 |
| 18 · 规则当前内容和提议 | 44,879 / 45,078 | 设计的提议字段块与客户端名称有部分缺少契约来源，底页和浮层留白也有差异。真实生效版本由完整历史读取。见[后续票](visual-follow-ups/18-rule-history.md)。 |
| 19 · 达标与删除引用 | 43,471 / 39,906 | 用户路径与 410、删除占位已验。参考包含 S5 子任务删除和四条历史卡，S3 以既定非快照删除及两条近期记录为准。见[后续票](visual-follow-ups/19-history-business-sources.md)。 |

01 复习卡、05 共享日计划右栏、07 计划外复习右栏、08 处置冲突、12 复盘编辑及冲突弹窗、13 复盘确认各状态与达标右栏、15 KPI 与主图、16 分类和趋势各自在两个标准视口达标。16 也比对 1366×1070 同一画板全高。

固定 `main` 基线 `6ff39a68` 复跑了 12 个相关严格用例，5 个通过、7 个失败。失败一一对应 S2 残余，分别为未来正式日计划 63,787 / 60,245、任务详情默认 20,579 / 13,653、任务归属更正弹窗 55,545 / 45,146（宽屏提议 49,436、失效 48,937）、任务列表 7,824 / 6,730、规则默认 9,092 / 8,224、作息默认 18,305 / 18,124、作息部分保存页面 15,381 / 13,089（结果区 3,404 / 3,404 通过）。S3 的追加区域按上表和各工单跟踪。见 [S2 验收对账](../planloom-s2-goals-tasks-rules/verification.md#画板和视觉残余)。

## 后续切片

- S4。真实 MCP 工具发现与 Codex/Skill 流程，`get_task_detail` 上下文消耗，Plan Tomorrow 的处置意愿流程。
- S5。七类快照相关永久删除的统计和历史，目标删除导致规则范围清空的端到端，复盘确认和 `REVIEW` 计划层的快照刷新，`updateSnapshotSettings` 及升级接入不产生变更历史。确认升级流程可用后复测 `pending_change.resolved_operation_id` 部分索引候选，实测及 S3 取舍见 17。

## 工单证据

- [01: 在任务详情查看并维护复习序列](issues/01-view-and-maintain-review-sequence.md#comments)
- [02: 列出到期复习轮次与可排程状态](issues/02-due-review-rounds-and-schedulability.md#comments)
- [03: 在草稿中排入 `REVIEW` 计划项](issues/03-review-plan-items-in-drafts.md#comments)
- [04: 发布时重新校验 `REVIEW`，正式日计划呈现并调整](issues/04-publish-and-formal-review-plan-items.md#comments)
- [05: 按画板重建日计划详情右栏并抽成共用挂载](issues/05-rebuild-day-plan-detail-panel.md#comments)
- [06: 按画板修复目标详情页](issues/06-align-goal-detail-with-boards.md#comments)
- [07: 计划外活动关联原任务、序列和轮次](issues/07-link-unplanned-activity-to-review-round.md#comments)
- [08: 记录与修改处置意愿](issues/08-record-and-update-disposition.md#comments)
- [09: 从复习计划项或计划外活动确认达标](issues/09-confirm-review-pass.md#comments)
- [10: 撤销达标，并在有效达标存在时阻断作废和删除](issues/10-undo-review-pass-and-blocking.md#comments)
- [11: 复盘读取与复盘页](issues/11-day-review-read-and-page.md#comments)
- [12: 在复盘中补录与修正执行](issues/12-backfill-and-correct-in-day-review.md#comments)
- [13: 确认复盘、确认后更新提示，以及在复盘中确认和撤销达标](issues/13-confirm-day-review-and-review-pass-in-review.md#comments)
- [14: 任务执行历史分页](issues/14-task-execution-history-paging.md#comments)
- [15: 统计核心口径与 KPI、主图](issues/15-stats-core-and-kpis.md#comments)
- [16: 统计周期完整性、趋势、分桶与分类构成](issues/16-stats-periods-trends-and-composition.md#comments)
- [17: 变更历史核心与入口](issues/17-entity-history-core-and-entry.md#comments)
- [18: 变更历史中的规则生效版本与待确认来源](issues/18-history-rule-current-and-pending-sources.md#comments)
- [19: 变更历史中的达标、归属更正、作息例外与删除元数据](issues/19-history-pass-correction-exception-deletion.md#comments)
- [20: 联验 S3 并对账验收清单](issues/20-verify-s3-and-reconcile.md#comments)
