# 正式视觉全量门禁

基线是 S4 拆票前的远端 `main` 合并提交 `db43edbd`。基线 111 项通过、21 项失败，集成分支 115 项通过、21 项失败。集成新增的 4 个 AI 集成浏览器和 HTTP 用例均通过。

两次完整运行使用 Java 25 打包 JAR、Playwright Chromium 和 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1`。两次失败集合一致，日志与图像保存在本机。

- 基线日志 `/private/tmp/planloom-s4-baseline-playwright.log`。截图、像素计数与 trace 位于基线工作区的 `web/test-results/`。
- 集成日志 `/private/tmp/planloom-s4-playwright-integrated.log`。集成截图、像素计数与 trace 位于 `/private/tmp/planloom-s4-playwright-integrated/`。
- 核对了规定状态与正式画板。任务列表及规则列表的文字绘制差异尝试了取消页面字体平滑，1440 视口的差异分别增加到 13,560 和 15,860 像素，复原该试验。各门槛和预期保持原值。评估两宽度截图见 `/private/tmp/planloom-s4-visual-smoothing/`。
- [S3 视觉对账](../../planloom-s3-review-stats/verification.md#严格视觉放行) 给出了相同的部分状态差异与当时的放行。S4 以当前全量严格实测结果记录门禁。

| 定位 | 浏览器用例 | 失败快照 | 基线 | 集成 |
| --- | --- | --- | --- | --- |
| `tests/day-review.spec.ts:69:1` | 复盘正式画板：当日待核对、过去版本、未来回跳与双侧栏滚动 | `day-review-plan-formal.json` | Failed | Failed |
| `tests/day-review.spec.ts:127:1` | 没有正式计划时只显示真实的计划外投入 | `day-review-unplanned-formal.json` | Failed | Failed |
| `tests/draft-task.spec.ts:290:1` | 从正式日计划打开任务详情，再恢复日期、选中行和整页滚动 | `formal-task-visual.json` | Failed | Failed |
| `tests/draft-task.spec.ts:491:1` | Web 与 MCP 在草稿保存同轮复习时段，失效后显示排程冲突 | `s3-review-draft-formal.json` | Failed | Failed |
| `tests/draft-task.spec.ts:643:1` | 混合任务和复习的正式计划及草稿在两个视口完成画板比对 | `s3-mixed-review-formal.json` | Failed | Failed |
| `tests/draft-task.spec.ts:678:1` | 复习达标以承载业务日逐轮推进，重放和拒绝保持事实 | `s3-review-pass-formal.json` | Failed | Failed |
| `tests/draft-task.spec.ts:817:1` | 撤销有效复习达标才释放承载记录，合法撤销只影响序列 | `s3-undo-review-pass-formal.json` | Failed | Failed |
| `tests/due-review-rounds.spec.ts:10:1` | 到期复习轮次按原任务与完整归属路径判定，Web 和 MCP 读取同一事实 | `s3-due-review-draft-formal.json` | Failed | Failed |
| `tests/entity-history.spec.ts:144:1` | 任务、目标和规则用真实历史浮层读来源并继续加载 | `entity-history-formal.json` | Failed | Failed |
| `tests/goal-completion.spec.ts:128:1` | 目标详情展开完成预览、提示过期、重新确认并撤销 | `goal-completion-formal.json` | Failed | Failed |
| `tests/goal-lifecycle-browser.spec.ts:10:1` | 目标详情预览暂停和取消，过期后重新核对，归档列表和导航读回 | `goal-lifecycle-formal.json` | Failed | Failed |
| `tests/history-business-sources.spec.ts:79:1` | 作息例外重建后可查各自历史，永久删除的阶段和里程碑只保留允许的元数据 | `history-deletion-formal.json` | Failed | Failed |
| `tests/pending-change-browser.spec.ts:8:1` | 目标详情就地审核并显示实际结果，导航在待确认清空后隐藏徽标 | `pending-change-formal.json` | Failed | Failed |
| `tests/rule-history.spec.ts:111:1` | 规则历史浮层标记当前范围并保留较新的已拒绝提议 | `rule-history-formal.json` | Failed | Failed |
| `tests/rules-visual.spec.ts:10:1` | 规则区使用正式画板数据比较两个视口 | `rules-formal.json` | Failed | Failed |
| `tests/schedule-visual.spec.ts:136:1` | 作息正式双视口使用同一天、有效模板、预算和例外 | `schedule-default-formal.json` | Failed | Failed |
| `tests/schedule-visual.spec.ts:389:1` | 三项作息设置部分保存后，只重试失败的复习默认间隔 | `schedule-partial-repetition-visual.json` | Failed | Failed |
| `tests/task-detail-visual.spec.ts:8:1` | 任务详情用正式画板的任务、执行与投入记录两个视口的差异 | `task-detail-formal.json` | Failed | Failed |
| `tests/task-execution-history.spec.ts:11:1` | 任务执行历史按完整业务日期分页，补录与浏览器加载保持顺序 | `s3-task-execution-history-formal.json` | Failed | Failed |
| `tests/task-execution.spec.ts:603:1` | 任务详情选择新旧目标并先展示实际投入影响，过期提议保留原审核范围 | `task-attribution-correction-formal.json` | Failed | Failed |
| `tests/tasks-visual.spec.ts:11:1` | 任务列表按正式画板的数据与状态比较双视口布局 | `tasks-list-formal.json` | Failed | Failed |

## 已核实的阻塞条件

- 完成与生命周期的部分旧画板先展示阶段路线。S3 的用户定稿规定所有状态均把里程碑放在阶段路线之前。见 [S3 目标详情票 06](../../planloom-s3-review-stats/issues/06-align-goal-detail-with-boards.md#正式画板冲突)。
- `s3-task-execution-history-formal.json` 的画板只有四个近期日期，页面按已定行为显示七个。现行页面的七日和完整日分页已由同一浏览器用例的业务快照验证。见 [S3 后续票 14](../../planloom-s3-review-stats/visual-follow-ups/14-task-execution-history.md)。
- `history-deletion-formal.json` 比较的是正式画板「变更历史 · 子任务已永久删除」。实际浏览器用例使用 S3 可达的阶段和里程碑删除，页面仅展示两条近期记录。按正式画板重建状态需要 S5 的子任务永久删除。见 [严格用例](../../../web/tests/history-business-sources.spec.ts) 与 [S3 后续票 19](../../planloom-s3-review-stats/visual-follow-ups/19-history-business-sources.md)。
- `rule-history-formal.json` 的画板显示已拒绝提议的字段块和具体客户端名。相关正式读取未提供这些字段。缺口和两个视口的历史差异见 [S3 后续票 18](../../planloom-s3-review-stats/visual-follow-ups/18-rule-history.md)。
- 独立复查使用 Chromium CDP 确认任务和规则列表实际使用 `PingFangSC-Regular`、`PingFangSC-Medium` 和 `PingFangSC-Semibold`。全量 DPR 2 诊断仅使任务列表和规则列表通过，另外 19 项仍失败。该诊断改变了已定 DPR 1 拍摄方式。逐图检查确认至少八个失败存在超出 7,000 像素的长段差异，涉及页面区域、历史条数和内容。现有正式拍摄方式、参考和阈值均保持。证据 `/private/tmp/planloom-s4-visual-fonts/`、`/private/tmp/planloom-s4-visual-dpr2/`、`/private/tmp/planloom-s4-vision-check/`、`/private/tmp/planloom-s4-dpr2-audit.log`。
