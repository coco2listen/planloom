# 补充审查 · CSS、SQL 迁移、Mapper XML 与 CI

基线为 `8d20551b4b24218daf7bae4792417a66bb13d29b`。本附录合计 **8 项问题**，其中 CSS 5 项、数据库迁移 1 项、Mapper 1 项、CI 1 项。另记录 1 项历史迁移行为和其适用范围。CSS 规则重复按共同原因计为 1 项，列出全部 15 处同上下文重复选择器。专项检查采用解析、运行小型隔离夹具和 AI 源码审查，结果未计入 Desloppify 原生分数。

| 范围 | 自动检查 | 结果与边界 |
| --- | --- | --- |
| 49 个应用 CSS 文件和 1 个共享主题文件 | PostCSS 解析，查找未定义自定义属性与同上下文重复选择器 | 解析通过。对 3 项渲染问题，在 Chromium 移动设备模式加载真实 CSS 与最小 DOM 验证计算样式。完整页面视觉和所有目标浏览器的级联仍待验证 |
| 11 个 SQL 迁移 | SQLite 3.54.0 内存库按数字版本依次运行，开启外键，每版执行 `PRAGMA foreign_key_check`，末尾执行 `PRAGMA integrity_check` | 11 版空库迁移通过，外键检查均为空，完整性结果为 `ok`。另外用隔离数据验证 V1 到 V2 的历史行为及 V11 的作息例外约束。应用使用的 Flyway 启动入口和实际旧数据库样本未运行 |
| 15 个 Mapper XML | `xmllint --nonet --noout`，另核对 209 个 statement ID 的 Java 同名接口方法及 XML 本地片段引用 | XML 语法和静态 ID 核对通过。针对任务图额外采样递归中间结果。动态分支与参数组合未逐一经 MyBatis 执行 |
| 1 个 GitHub Actions 工作流 | 使用仓库已安装的 YAML 解析器，运行 `bash scripts/verify.sh --preflight` | YAML 解析及本机工具链、三种 PingFang SC 字重预检通过。工作流在线运行器与 GitHub 分支保护设置未查询 |

Desloppify 1.0 的 SCSS 插件仅支持 `.scss`、`.sass`。SQL/SQLite、MyBatis XML 和 Actions YAML 没有独立原生评分插件。

## CSS

### CSS-01 决策加载骨架没有可见背景

`.decision-loading span` 使用无定义的 `--muted` 且无回退值。CSS 计算后的背景是 `rgba(0, 0, 0, 0)`。组件的待加载视图只含三个空 `span`，视觉上留下空白。主题提供 `--color-muted`。建议使用现有主题令牌或项目通用骨架，并在加载中观察可见形态。 [decisions.css](/Users/silas/workspace/planloom/web/src/features/decision/components/decisions.css:13) · [DecisionSection.tsx](/Users/silas/workspace/planloom/web/src/features/decision/components/DecisionSection.tsx:93) · [theme.css](/Users/silas/workspace/planloom/docs/design/frontend/tokens/theme.css:8)

### CSS-02 草稿的到期复习说明未应用次要文字色

`.draft-due-rounds small` 引用无定义的 `--muted-foreground` 且无回退值。隔离夹具中 `small` 的计算颜色为父级的 `rgb(50, 53, 57)`，次要文字层级因此丢失。建议改用 `--color-muted-foreground`，并核对到期日期与不可排程说明。 [day-draft.css](/Users/silas/workspace/planloom/web/src/features/dayplan/pages/day-draft.css:168) · [DayDraftPage.tsx](/Users/silas/workspace/planloom/web/src/features/dayplan/pages/DayDraftPage.tsx:324) · [theme.css](/Users/silas/workspace/planloom/docs/design/frontend/tokens/theme.css:6)

### CSS-03 触屏上的备注操作入口初始全透明

`.day-note-actions:not([open]):not(:focus-within)` 在所有设备上设 `opacity: 0`，鼠标悬停恢复可见的规则只适用于细指针设备。可触摸的菜单由仅含省略号的 `summary` 提供。Chromium 移动设备模式中的实际计算值为 `hoverFine=false`、`notesOpacity="0"`，用户只能通过键盘聚焦或碰到透明热区发现入口。建议默认可见，只在支持悬停的设备降低可见性，并保留键盘聚焦及展开状态的显示。 [day.css](/Users/silas/workspace/planloom/web/src/features/dayplan/components/day.css:362) · [ExecutionDetails.tsx](/Users/silas/workspace/planloom/web/src/features/execution/components/ExecutionDetails.tsx:935)

### CSS-04 同一上下文重复声明选择器，部分属性只剩后置规则生效

PostCSS AST 检出 15 处。覆盖项让开发者在第一段修改时容易得到无效结果，分散项需要跨区段拼出最终样式。建议按组件合并同上下文规则，仅保留实际生效的属性。移动规则前核对此间其他选择器的级联；变更后对照现有视觉快照。

| 涉及文件和行号 | 选择器及证据 |
| --- | --- |
| [day.css](/Users/silas/workspace/planloom/web/src/features/dayplan/components/day.css:24) | `.day-track-free:disabled` 位于第 24、25 行，边框、背景和光标分开写 |
| [plan-versions.css](/Users/silas/workspace/planloom/web/src/features/dayplan/components/plan-versions.css:23) | `.plan-versions-date` 第 23、62 行拆开文字、边距和颜色 |
| [plan-versions.css](/Users/silas/workspace/planloom/web/src/features/dayplan/components/plan-versions.css:28) | `.plan-versions-entry summary` 第 28、54 行拆开弹性布局、交互光标和排版 |
| [goal-list-controls.css](/Users/silas/workspace/planloom/web/src/features/goal/components/goal-list-controls.css:88) | `.goal-sort-menu` 第 88、97 行相邻分块，菜单位置、尺寸和视觉属性分开 |
| [goal-list-controls.css](/Users/silas/workspace/planloom/web/src/features/goal/components/goal-list-controls.css:149) | `.goal-filter-footer` 第 149、231 行，`justify-content: space-between` 被 `flex-end` 覆盖 |
| [goal.css](/Users/silas/workspace/planloom/web/src/features/goal/pages/goal.css:55) | `.goal-milestone-actions` 第 55、170 行，`gap: .5rem` 和 `margin-block: .5rem` 被后置值覆盖 |
| [task-review.css](/Users/silas/workspace/planloom/web/src/features/repetition/components/task-review.css:12) | `.task-review-explanation p` 第 12、13 行相邻分块，文字颜色和字号分开 |
| [rules.css](/Users/silas/workspace/planloom/web/src/features/rule/pages/rules.css:29) | `.rule-scope-cleared` 第 29、58 行拆开颜色和尺寸，且第 44 行组合规则将第 29 行的警告文字色覆盖为次要文字色 |
| [SettingsPage.css](/Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.css:38) | `.settings-sections > section` 第 38、62 行拆开对齐、间距与滚动定位 |
| [SettingsPage.css](/Users/silas/workspace/planloom/web/src/features/settings/pages/SettingsPage.css:55) | `.settings-frame` 第 55、64 行拆开范围、间距和定位 |
| [stats.css](/Users/silas/workspace/planloom/web/src/features/stats/pages/stats.css:1) | `.stats-page` 第 1、92 行拆开页面布局和配色 |
| [stats.css](/Users/silas/workspace/planloom/web/src/features/stats/pages/stats.css:3) | `.stats-page .stats-filters` 第 3、106 行，`padding-block: 0` 被 `8px` 覆盖 |
| [stats.css](/Users/silas/workspace/planloom/web/src/features/stats/pages/stats.css:6) | `.stats-segmented button[aria-pressed=true]` 第 6、107 行，背景、文字颜色和阴影均被覆盖 |
| [stats.css](/Users/silas/workspace/planloom/web/src/features/stats/pages/stats.css:65) | `max-width: 480px` 内的 `.stats-date-controls` 第 65、154 行拆开边框、内边距与间距 |
| [detail-layout.css](/Users/silas/workspace/planloom/web/src/features/task/pages/detail-layout.css:101) | `.task-relation-group li a:focus-visible` 第 101、105 行，原焦点轮廓宽度和偏移被重新声明，后置规则也负责悬停重叠时的优先级 |

### CSS-05 正式计划和草稿各自用 `!important` 覆盖时间轴内边距

基础 `.day-timeline` 设 `padding: 8px 4px 16px !important`，日计划页和作息未配置草稿都以 `!important` 设置 `7px 3px 17px`。维护或复用时间轴时，基础值和两个相同变体需要同时检查。建议把内边距置于同一条组件规则，通过上下文设置对应自定义属性，并核对各响应式状态。 [day.css 基础规则](/Users/silas/workspace/planloom/web/src/features/dayplan/components/day.css:12) · [day.css 日计划覆盖](/Users/silas/workspace/planloom/web/src/features/dayplan/components/day.css:166) · [day-draft.css 草稿覆盖](/Users/silas/workspace/planloom/web/src/features/dayplan/pages/day-draft.css:92)

## SQL 迁移

### DB-01 作息例外时段可指向不存在的例外修订

`schedule_exception_slot` 只对 `schedule_exception_id` 引用主表，`exception_version` 并无对应修订的外键。当前读取按例外 ID 和修订版本一起过滤。在开启外键的隔离 V11 数据库中，只有修订 `0` 时，写入版本为 `99` 的时段成功，查询返回该孤立时段，同时 `foreign_key_check` 为空。应用正常写入路径先写修订再写时段，已观察的是数据库约束缺口。建议新增迁移，迁移前核对既有时段，增加 `(schedule_exception_id, exception_version)` 到修订表既有唯一键的复合外键，再以有效和无效修订样本验证升级后行为。 [V2 修订表](/Users/silas/workspace/planloom/server/src/main/resources/db/migration/V2__schedule_base_template.sql:46) · [V2 时段表](/Users/silas/workspace/planloom/server/src/main/resources/db/migration/V2__schedule_base_template.sql:55) · [ScheduleServiceImpl 写入](/Users/silas/workspace/planloom/server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java:1193) · [ScheduleServiceImpl 读取](/Users/silas/workspace/planloom/server/src/main/java/com/planloom/schedule/service/impl/ScheduleServiceImpl.java:1323)

V2 的第 1、2 行会清除 V1 周模板。含 1 个旧模板、1 个时段的内存库升到 V2 后，新表计数为 `0, 0`。ADR 0015 明确安排当时的发布前一次性建库，未取得仍需支持这些 V1 旧库的规格，因此该历史行为未计入问题数。若未来承诺接回跨该版本的旧库，需要单独定义旧时段的转换和保留策略。 [V2 迁移](/Users/silas/workspace/planloom/server/src/main/resources/db/migration/V2__schedule_base_template.sql:1) · [ADR 0015](/Users/silas/workspace/planloom/docs/adr/0015-planning-space-auto-provisioning.md:14)

## Mapper XML

### MAPPER-01 修改单个任务依赖也需要扫描整库父子路径

`TaskGraphService.apply` 在写事务内调用 `findViolation`。XML 的 `parent_paths` 从所有任务的父子边出发递归，合法变更的判断还用这些结果检查祖先和后代限制。以一个不相关的依赖变更为参数，隔离 SQLite 中分别对 10、50、100、500 节点的任务链计数，中间结果分别为 45、1,225、4,950、124,750 行。深层任务越多，其他任务的依赖编辑也会受到该全局计算开销影响。建议以候选修改涉及的任务、受影响的后代和相连依赖为起点，按索引查所需祖先。在保持当前非法关系判定和路径诊断的前提下，用较大型合法层级基准确认开销。 [TaskGraphMapper 父子遍历](/Users/silas/workspace/planloom/server/src/main/resources/mapper/task/TaskGraphMapper.xml:10) · [TaskGraphMapper 违规查询](/Users/silas/workspace/planloom/server/src/main/resources/mapper/task/TaskGraphMapper.xml:49) · [TaskGraphService](/Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/service/TaskGraphService.java:42)

## CI

### CI-01 缺少自动执行的基础检查，未加标签或来自 fork 的 PR 跳过唯一验证作业

`verify.yml` 只定义一个 job，要求同仓 PR 且存在 `verify-macos` 标签。八个现有验证阶段，包括构建、单测、浏览器回归和打包运行检查，都经这个 job 触发。macOS 视觉任务的人工触发约定已记录，基础 CI 也共用该触发条件。建议保留 macOS 人工触发门槛，同时把可移植、有稳定运行条件的验证放在一个默认 PR job 中。实际分支保护配置有待核实。 [verify.yml](/Users/silas/workspace/planloom/.github/workflows/verify.yml:11) · [verify.sh](/Users/silas/workspace/planloom/scripts/verify.sh:29) · [verification.md](/Users/silas/workspace/planloom/docs/engineering/verification.md:3)
