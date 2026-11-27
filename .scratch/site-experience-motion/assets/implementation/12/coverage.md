# 12 跨页状态、焦点、文案与动效

以前态集成 `814dc748` 对照工单实现 `c7b9127a`。最新隔离 JAR SHA-256 为 `6069cde2e968edbddcd8840a91d47813267e2da5250637bcae1f7d33a26ce4a3`。用仓库锁定 Chromium、JDK 25、同机隔离的打包 JAR、环回端口和真实 SQLite 验证。Web 动作使用实际键盘或指针，触点证据使用 Chromium 模拟。等待中的 HTTP 请求由夹具暂扣，写入和结果读取都走真实服务。此记录区分直接复测与依赖工单已经验证的行为。各依赖的规格、验收、环境和限制见 [覆盖索引](../../../delivery.md#逐行验收索引)。

## 本票修改与可见结果

- 「包含已归档」与「标记为复习」的自有 thumb 在默认偏好保留 `0.12s`、`0.15s`，reduce 下变为 `0s`。两种偏好实际按 Space 选中，指针复原，AX 树记录 `switch [checked]`、可见键盘焦点和零根溢出。关联任务之前「标记为复习」禁用，复习轮次仅在开关打开时显示。修改后 Escape 显示原放弃提示，确认放弃后可立即打开空表单。`cross-site-consistency.spec.ts`。
- 作息窗口暂扣实际模板 PUT 的 201 回执。按钮区域保留「正在保存」及显式保存区域名称，标题旁的同一个礼貌 `status` 依次呈现「保存中」「已保存」。默认 spinner 保留 `spin`，reduce 没有旋转，仍有静态图标。回执挂起时可打开其他「时长与偏好」入口。回执到达后下一次编辑显示确实保存的「固定占用」。`cross-site-consistency.spec.ts`。
- 启动方式保存时真实键盘位置保持，状态文字保留。相同的启动方式写入暂扣回执后，切换偏好测得 `spin → none`，最终只有一次请求，实际临时配置为登录后启动，焦点留在已选按钮。`runtime-settings.spec.ts`。业务日期、AI 安装、服务重启和错误确认复用相同的自有 `motion-reduce:animate-none` 写法。保持已装 `Switch`、`Dialog` 和 `Skeleton` 源文件原样。
- 确认复盘暂扣实际请求时，Enter 不能重复发起，Escape 仍保持弹层，焦点保持提交处。确认后只找到一个带首次确认时间的 `status`，原运行中时段依然待核对。`day-review.spec.ts`。旧按钮在 Chromium 原生禁用期间移出焦点，`review-focus-before-fix.json` 记录 `keepsPendingFocus: false`。更新沿用原请求互斥守卫，忙态按钮用 `aria-disabled` 保留焦点。
- Chromium 模拟系统深色后「包含已归档」轨道、thumb 和文字沿用同一套浅色令牌。两种减动态偏好下继续打开计划外活动表单、作息、运行方式，可读的忙态、图标与键盘焦点均保留。实际系统色彩、辅助技术与系统窗口交互见 13。

## 六类动作

| 类别 | 代表性结果与证据 |
| --- | --- |
| 进入与离开 | B10 `interaction` 的版本历史两种偏好下挂起读取、Escape、Enter 立即重开。第一次晚到数据没有复开浮层，用户移到设置后的焦点保持。计划外活动的放弃及重开、复盘与任务删除的安全焦点与回退分别由 `cross-site-consistency`、`day-review`、`permanent-goal-task` 复测。 |
| 悬停、按下与焦点 | 两个自有开关由 Space 和指针切换，键盘焦点环显示。`shell-narrow-layout` 验证品牌、导航 Tab 及窄屏模拟触点进入。`settings-sections` 测四区键盘选中、真实手势接管与数据区焦点。Shadcn/ReUI 既有按钮及弹层保持原样。 |
| 图标、勾选、数值 | B08 两个 thumb 与作息 spinner，启动方式真实写入及 reduce 静态图标复测。`day-command-recovery` 保持计时操作和服务事实一致，浏览器推进 3.1 秒前后，运行态固定显示「计时中 · 12:00 开始」，两次均不在实时播报区域。`day-review` 验证确认后唯一状态，`stats-analysis` 验证既有图表无过渡及可读数据。 |
| 移动、尺寸、内容替换 | `goal-archive-browser` 的键盘和指针在 1440、1366、390 下恢复原筛选滚动和相邻行。`settings-sections` 的 735→390 保留数据标题相对位置并允许滚轮、键盘和指针接管，`stats-core` 两段统计读回时保留旧图和焦点，`stats-analysis` 的 1440→360 旧尺寸仍约束在图表内。 |
| 跟手与中断 | `schedule-direct-edit` 在两偏好分别实测丢指针捕获、键盘和滚轮接管、过时 pointer-up、取消原格，记录选区与最后应用值。物理触点、离窗口和系统返回见 13。 |
| 异步恢复 | `day-command-recovery` 验证发布与计时真实回执丢失、读回失败/恢复、成功后只写一次。`goal-pending-review` 同时检查提交中 Escape/Enter 和后台结果不抢焦点。`goal-archive-browser` 核对真实撤销及较新版本阻断。`permanent-goal-task` 确认旧回执只给当前页面一次提示，提示到期前后键盘仍可操作。`workspace-recovery` 复验保留旧输入且不跨库写。 |

## 逐行证据

表中测试名均指 `web/tests/<name>.spec.ts`。标记「本票」的行含本次新观察或专项复跑，「依赖」的行直接引用 01～11 及集成包普通回归的相同入口。实际触点及 VoiceOver 不计为已通过。

| 行 | 覆盖 | 隔离验证证据 |
| --- | --- | --- |
| SH01 | 依赖 | `packaged-smoke`、`welcome` 和 `shell-narrow-layout` 的直达、历史、入场与降级。 |
| SH02 | 本票 | `shell-narrow-layout` 的八宽无根溢出、Tab 顺序、模拟触点连接提示和多位计数。 |
| SH03 | 本票 | `shell-narrow-layout` 区分真实 HTTP Problem 和前端可返程错误，未来日期回到原路。 |
| SH04 | 依赖 | `workspace-recovery` 在原 DOM 暂候新 PID，并核对选区及新库拒绝旧写入。 |
| SH05 | 本票 | `cross-site-consistency`、`day-review`、B10 `interaction`、`goal-pending-review` 与 `permanent-goal-task` 涵盖进入退出、迟到回复、礼貌状态、反馈时序和键盘落点。 |
| WE01 | 依赖 | `welcome`、`integrations` 验证同一客户端双项、局部载入及待信任。 |
| WE02 | 依赖 | `welcome` 经作息设置、返回引导和进入主页面。 |
| DY01 | 依赖 | `day-view-return`、`dayplan-visual`、`shell-narrow-layout` 的日期和返程位置。 |
| DY02 | 依赖 | `day-plan-slot-conflict` 空时段增改移除、另端提交、原请求核实与相邻位置。 |
| DY03 | 依赖 | `dayplan-schedule`、`schedule-dst` 保存和继承、断线与重复时刻。 |
| DY04 | 依赖 | `draft-history`、`day-view-return`、`draft-versions-visual` 的草稿理由、旧版本和重新审核。 |
| DY05 | 本票 | `day-command-recovery` 的发布/拒绝、丢回执、读回、版本和目标焦点。 |
| DY06 | 本票 | B10 `interaction` 的版本历史读取中断、Enter 立即再打开与原触发器。 |
| DY07 | 本票 | `day-review` 与 `day-view-return` 的多日期、仅计划外长内容、窄屏轴与两侧详情。 |
| DY08 | 本票 | `day-review` 和 `day-command-recovery` 的真实确认只写一次、计时继续、可读状态与后续补录。 |
| EX01 | 本票 | `day-command-recovery` 的开始/停止回执、切换、跨业务日和唯一时段，`task-execution` 的重锁。 |
| EX02 | 依赖 | `task-execution`、`execution-in-progress` 的多状态、快捷反馈和任务完成界限。 |
| EX03 | 依赖 | `execution-in-progress`、`disposition` 及 `day-review` 的备注草稿、冲突、重叠与修正。 |
| EX04 | 本票 | `cross-site-consistency` 的 390 开关和取消重开，`unplanned-review-link`、`execution-in-progress` 的关联与读回。 |
| EX05 | 依赖 | `unplanned-deletion`、`permanent-execution-deletion`、`stats-analysis` 验证删除影响和统计数值。 |
| EX06 | 依赖 | `review-sequence`、`due-review-rounds`、`day-review` 的达标、终态与原轮次往返。 |
| GO01 | 依赖 | `goals-empty`、`goal-list-browser`、`goals-visual` 的空态、外端更新和相邻焦点。 |
| GO02 | 依赖 | `goal-edit-browser`、`goal-detail-browser` 的同字段取舍、404、离线续作和原位置。 |
| GO03 | 依赖 | `outcome-evidence-browser`、`goal-redesign-evidence`、`workspace-recovery` 的成果、冲突及阶段输入保留。 |
| GO04 | 依赖 | `goal-tasks-browser`、`goal-dependency-lock` 的分组、依赖与重新锁定。 |
| GO05 | 依赖 | `goal-lifecycle-browser`、`goal-completion` 的确认、重核及影响范围。 |
| GO06 | 本票 | `goal-archive-browser` 的撤销、丢回执、较新状态和同行或相邻恢复。 |
| GO07 | 本票 | `goal-pending-review`、`pending-change-browser` 的真实单项/多项写入、过期及离开焦点。 |
| GO08 | 依赖 | `goal-deletion-browser`、`goal-soft-deletion-history` 的删除、阻断和只读历史。 |
| TA01 | 本票 | `cross-site-consistency` 的键盘/指针归档开关，`tasks-browser` 和 `task-execution` 的查找、空态、筛选及后台更新。 |
| TA02 | 依赖 | `tasks-browser` 的表单保留和成功后的适用「查看」。 |
| TA03 | 依赖 | `tasks-browser`、`day-view-return` 的编辑、同字段、草稿放弃和跨日位置。 |
| TA04 | 依赖 | `task-dependency-lock-browser`、`task-completion` 的锁、归档、完成和撤销。 |
| TA05 | 依赖 | `task-execution`、`stats-analysis` 的历史归属提议、只读边界、实际统计。 |
| TA06 | 本票 | `permanent-goal-task` 的预览范围、取消后立即重开、退场和通知到期。双视口严格像素证据见 07 和最终集成。 |
| TA07 | 依赖 | `task-execution-history`、`day-review` 的历史分页、原条目/日期和轮次回跳。 |
| HI01 | 依赖 | `entity-history`、`history-business-sources` 的分页焦点和旧引用只读。 |
| SC01 | 本票 | `cross-site-consistency` 的保存忙态及其持久化，`settings-schedule` 和 `schedule-public-states` 的模板与覆盖。 |
| SC02 | 本票 | `schedule-direct-edit` 的点拖、Shift、格内输入、定位与取消。 |
| SC03 | 本票 | `schedule-direct-edit` 的两偏好混输、滚轮吸附、丢捕获和 Escape。 |
| SC04 | 本票 | `schedule-direct-edit` 的真实重启、两层草稿、待核实和原空间隔离。 |
| SC05 | 依赖 | `schedule-visual` 的标签、引用定位、连续编辑和并发焦点，`workspace-recovery` 的隔离。 |
| SC06 | 本票 | `cross-site-consistency` 验证保存期间其他控制仍可操作，`schedule-preferences` 区分已提交组及恢复路径。 |
| RU01 | 依赖 | `rules-browser`、`shell-narrow-layout` 的缺对象回退、筛选保持和窄屏。 |
| RU02 | 依赖 | `rules-browser` 的同字段、启停、作用范围变化和真实权限。 |
| RU03 | 依赖 | `rules-browser` 的拒绝/确认实际影响、焦点和徽标。 |
| RU04 | 依赖 | `decisions` 的关联、独立错误重读和回到原结论。 |
| ST01 | 依赖 | `stats-core` 的日周月、连续操作、为空/为零和两段读取。 |
| ST02 | 依赖 | `stats-analysis` 的归属、进行中不计入、临时旧尺寸与无图表动效。 |
| SE01 | 本票 | `settings-sections` 的滚动、窄屏锚点、重试和主动接管。 |
| SE02 | 依赖 | `business-day-settings` 按原请求核实，日期冲突保留草稿。 |
| SE03 | 依赖 | `integrations` 的目录过期响应、不同原因和详情。 |
| SE04 | 依赖 | `integrations`、`integration-claude` 的实际安装器、部分失败、待信任及只重试必要项。 |
| SE05 | 本票 | `runtime-settings` 的普通和 reduce 忙态、原焦点、实际配置、失败与未知。 |
| SE06 | 依赖 | `settings-visual`、`workspace-availability` 的规划空间路径、确认、重启与服务状态。 |
| SE07 | 依赖 | `workspace-recovery`、`workspace-availability` 的原输入、服务 PID 和跨库保护。 |
| LO01–LO06 | 依赖 | 11 的真实 MCP Inspector、临时 launchd 和 Web 交接。正式客户端与 Finder 安装见 13。 |

## 复跑与文件

- `final.log` 记录最新 JAR 专项 32 项通过，包含作息双偏好、复盘、计时恢复和运行方式。之后增加计时可访问观测，`proof.log` 用同一个 JAR 复跑该场景及复盘，2 项通过。现有测试期望维持原值，新增的观测以 Expect Test 表达。
- `history.log` 记录 B10 原入口复跑 1 项通过，涵盖默认与 reduce 的切换和异步晚到。初版候选在更宽专项范围内另有 70 项通过及 1 项按默认跳过严格删除图像，两个新 B08 场景当时取焦点过早，改为等待弹层退场后的两个浏览器帧并在最新 JAR 通过。最终全包和严格删除由集成运行记录。
- `schedule-after-save-no-preference.png` 与 `schedule-after-save-reduce.png` 是 390 像素的再次编辑画面，均显示持久化的「固定占用」。旧前态两种偏好的 thumb 及 role 实测记录于 `cross-site-motion-no-preference.json` 和 `cross-site-motion-reduce.json`，此目录下两个文件是前态，代码仓的同名 Expect Test 是验收值。
- `npm run build -w web`、JDK 25 Maven 打包、`npm test -w web`、`git diff --check` 均通过。

## 集成证据

最终实现分支为 `coco8talk/site-experience-motion`，提交 `f6508b530b9533d9f6e0dc58e29272dbd88bf6e5`。按交付索引与本表逐 ID 对账，56 个 Web 行和 6 个本地行均有对应证据。最终构建的 JAR SHA-256 为 `6069cde2e968edbddcd8840a91d47813267e2da5250637bcae1f7d33a26ce4a3`，与 12 的隔离包一致。

07 双视口强制像素复跑为 1/1，1440×900 和 1366×768 各为 0 / 139,360 像素差异。原 B10 版本历史退出重开 1/1；真实 Inspector 2.16.0 的最终 JAR 投影与 11 的集成记录逐字节一致。OpenAPI 可选一致性检查覆盖 185 个 operations，八个反向用例与既有期望一致。[删除像素与图像](../07/final-integration/) · [B10](planloom-final-b10.log) · [Inspector 业务投影](final-inspector-projection.json) · [契约检查](planloom-step3-final-contract.log)。

最终 `npm run verify` 退出码 0。后端 JUnit 73/73，Spotless 和 p3c 通过。Web 单测 1/1，本地常规 32/32 和隔离 launchd 2/2。打包页面直达 3/3，Chromium 回归 304 项通过；默认跳过的 07 严格用例已单独通过。正式 profile 业务时钟和临时 launchd 的启动、失败恢复、迁移均按既有快照通过。首轮全量遇到一条仍期待空播报的作息快照，确认现在只播一次「已保存」，且原键、请求体和计划版本保持后更新期望，再跑完整命令。[最终日志](planloom-step3-final-rerun.log) · [首轮日志](planloom-step3-final-verify.log) · [可访问状态复跑](planloom-final-schedule-announcement.log)。

## 边界

桌面键盘和指针事件经 Chromium 执行，触点样本只证明浏览器模拟。AX 快照及活动区的实际 DOM 证明可访问语义与焦点。真实 VoiceOver 播报、物理触点、系统窗口及正式 after 性能待 13。浏览器已用系统深色偏好验证固定浅色令牌，系统颜色显示待实机。正式安装、PR 和发布属于后续阶段。
