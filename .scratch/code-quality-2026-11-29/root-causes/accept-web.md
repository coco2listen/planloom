# Web 与明日计划评估验收

| 编号 | 结论 | 改动位置 | 验收证据 |
| --- | --- | --- | --- |
| F-002 | <a id="f-002"></a>修复 | `web/src/features/goal/pages/goal-list-state.ts`、`web/src/features/task/pages/task-list-state.ts` | 两个读取器验证必填、可选字段和各自的筛选项。Chromium 带缺字段和类型错误的快照直接打开目标和任务路由，两页均发出合法筛选请求。现有返回列表恢复用例通过。 |
| F-003 | <a id="f-003"></a>修复 | `web/src/lib/http.ts`、`web/src/features/execution/api/execution.ts` 及任务、目标、规则、作息、复习、设置等纯读 POST 调用点 | 请求方法继续决定进程、健康与 CSRF 检查，调用点单独声明纯读语义。Vitest 从执行读回、删除预览、任务完成和撤销完成预览的实际请求函数检查断连，均发送 PID 和 CSRF 并返回连接错误。真实写入同样发送保护头并返回待核实。作息回执与原键重试的浏览器用例通过。 |
| F-005 | <a id="f-005"></a>修复 | `web/src/features/dayplan/components/day.css` | Chromium 触屏上下文观测备注操作初始 `opacity=1`，轻触后能看到「作废备注」。鼠标隐藏规则只匹配支持悬停的细指针，悬停、聚焦和展开都可见。 |
| F-006 | <a id="f-006"></a>修复 | `web/src/app/workspace-admission.ts`、`web/src/app/service-health.ts`、`web/src/layouts/MainLayout.tsx`、`web/src/lib/http.ts`、作息页及连接 hook | 作息查询和浏览器业务请求使用同一个已核实的工作区状态，草稿保留策略由各查询声明。首次失败和核对期间的业务请求列表为空，核实后读作息附当前 PID。已有同空间重连、换进程、切换空间及设置恢复的浏览器用例通过。 |
| F-011 | <a id="f-011"></a>修复 | `web/src/lib/business-time-validation.ts`、目标和任务列表 API 的 URL 校验 | Chromium 记录两个列表的真实查询参数。两者均移除 2026-02-30 的范围，均保留 2028-02-29 闰日范围。 |
| F-012 | <a id="f-012"></a>修复 | `web/src/lib/http.ts` | Vitest 快照验证合法 JSON `{}` 成功信封、`null` Problem 正文及缺少契约必填字段的 Problem 均归为响应错误并保留实际状态，写操作保留待核实。完整成功信封的 `data: null` 正常返回。 |
| F-046 | <a id="f-046"></a>修复 | `web/src/features/decision/components/decisions.css` | Chromium 延迟真实决策查询，观测三个骨架的计算背景均为 `rgb(239, 241, 244)`，查询完成后骨架隐藏。 |
| F-047 | <a id="f-047"></a>修复 | `web/src/features/dayplan/pages/day-draft.css` | 真实草稿入口中，到期说明与上级任务已暂停后的不可排程说明均计算为 `rgb(99, 102, 108)`。草稿保存、冲突和两种视口的溢出快照通过。 |
| F-048 | <a id="f-048"></a>修复 | `day.css`、`goal-list-controls.css`、`goal.css`、`task-review.css`、`rules.css`、`stats.css`、`detail-layout.css` | 移除目标筛选页脚、里程碑按钮、规则提示、统计控件和任务关系焦点中后置规则已覆盖的值，合并相邻分块。跨区段的非覆盖声明保留原顺序。目标列表、任务关系历史、设置和统计的现有 Chromium 布局和交互快照通过。 |
| F-049 | <a id="f-049"></a>修复 | 删除 `web/src/components/common/DetailList.tsx`，清理 `design.css` 与 `motion.css` 中独占选择器 | Web 源码及测试无组件引用，其他表单和开关规则保留原选择器权重。Web 构建、类型检查及所跑浏览器回归通过。 |
| F-050 | <a id="f-050"></a>修复 | 删除 `web/src/components/common/Segmented.tsx` 和 `Segmented.css` | Web 源码及测试无组件引用。Web 构建、类型检查及统计、设置入口的浏览器回归通过。 |
| F-051 | <a id="f-051"></a>修复 | `web/src/routes/settings.tsx`、`web/src/features/settings/pages/SettingsPage.tsx` | 分类和导航回调由路由注入，页面只有类型导入。设置四分类的键盘导航、URL、滚动定位及断线与换进程回归通过。 |
| F-052 | <a id="f-052"></a>修复 | 删除 `web/src/components/common/StatusBadge.tsx` 和 `status-badge.css`，清理任务详情的旧选择器 | 无其他生产和测试调用。Web 构建和类型检查通过，任务详情相关浏览器回归通过。 |
| F-053 | <a id="f-053"></a>修复 | `web/src/features/task/pages/TaskDetailPage.tsx` | 浏览器历史位置以实际工作区数据库路径和条目键限定。同工作区返回继续恢复滚动和焦点。让包含相同任务数据的数据库搬到新路径，服务重启后向后导航，旧任务 ID 仍可打开，执行历史保持折叠。 |
| F-054 | <a id="f-054"></a>修复 | `web/src/hooks/useRemovedListFocus.ts`、`GoalListPage.tsx`、`TaskListPage.tsx` | 两页统一处理指针和焦点移出、DOM 移除后的恢复条件，各自计算恢复目标。既有目标列表和任务列表的键盘焦点与筛选恢复用例通过。 |
| F-055 | <a id="f-055"></a>修复 | `web/src/features/stats/types/stats.ts`、`web/src/features/stats/api/stats.ts` | 周期和维度从同一只读值列表导出联合类型与路由枚举。统计五个浏览器用例通过，覆盖非法筛选和通过正常页面调整周期、维度、日期。 |
| F-056 | <a id="f-056"></a>修复 | `web/src/lib/http.ts` | Vitest 调用实际任务完成预览，分别延迟响应头与正文，两次取消均传回相同的原始取消原因。已经发出的真实写入仍可进入待核实流程。 |
| F-057 | <a id="f-057"></a>修复 | `web/src/lib/http.ts` | Vitest 验证非 Problem HTML 503 保留状态码和已收到响应标记。只读错误显示服务返回无法处理的响应，写入保留待核实。 |
| F-058 | <a id="f-058"></a>修复 | `web/src/lib/business-time.ts`、`DayFrame.tsx` 及共用时间格式器调用处 | 日计划、执行、复盘、复习、统计、删除确认和任务详情从无 React/CSS 依赖的模块导入相同实现。紧凑详情菜单样式用组合选择器固定专属层级，避免静态 CSS 加载顺序变化后被详情抽屉盖住。ExecutionDetails 显式先载入共用菜单和日计划基础样式，再载入紧凑详情样式。最终构建在四个视口与 Git 基线直接对照，21 张业务截图逐像素一致，短屏备注抽屉可滚动。[复验明细](web-regression-followup.md#正式日视图整页对照)。 |
| F-089 | <a id="f-089"></a>修复 | `local/evals/plan-tomorrow.ts` | 每个场景显式保留提示词 ID、名称、世界、备选快照及场景专属输入和判据。评估 TypeScript 检查通过。对旧版和新版逐项比较 16 组登记、32 个单轮及双轮合成投影和 4 次存档轨迹投影，结果等价。存档中 2 次与当前版本化快照一致，另 2 次在旧版和新版均为既有差异。实时 Codex 评估未重跑。 |
| F-099 | <a id="f-099"></a>修复 | `visual-evidence.ts`、`DesignPills.tsx`、`EntityHistory.tsx`、`schedulePresentation.ts`、`ListFilters.tsx` | 按底账逐个移除 `pixelCalibration`、`EntryPill`、`HistoryCard`、`duration`、`MultiFilter`、`DeadlineFilter`，保留同模块其他导出。构建、类型检查、测试发现和已执行浏览器快照通过。 |
| F-100 | <a id="f-100"></a>既有修复通过 Web 验收 | 已有 `web/tests/task-completion.spec.ts` 和 `task-completion-preview-version.txt` | 打包服务的正式完成预览端点快照通过。合法整数仍可处理，负数和非整数触发原有校验响应。 |
| F-102 | <a id="f-102"></a>修复 | `web/src/lib/useWriteReadBack.ts` | 作息偏好的浏览器快照在同一轮同步派发两次读回事件，仅发送一条请求。请求挂起时读回、取消和重试均不可用，收到结果后可重试。 |

Web 验收通过 `npm run build -w @planloom/web` 和 `npm test -w @planloom/web`，Vitest 共 8 例。Playwright 链接当前 Web 编译产物和工作区打包服务 JAR 的临时副本，使用 JDK 25、Chromium 和各自的隔离 SQLite 实例。第一批覆盖决策、目标任务、统计、设置、作息、执行历史和任务完成的 48 例全部通过。第二批覆盖 10 个新增边界和直接相关回归。首次健康失败用例在初版夹具下偶发受到上一页面健康请求的干扰，改为在进入作息页前设置并保持断连，随后连续执行 5 次通过。收紧 Problem 契约并补全故障夹具后，用定版前端重新执行 20 个受影响的 Chromium 用例，全部通过。

F-089 的离线验收读取现有 `local/evals/.runs` 下的 `turn-*.jsonl` 和 `web.json`，对位置及键顺序稳定化后的新版投影与 Git 基线的结果做同输入比较。未调用网络模型或修改版本化评估快照。静态校验命令为 `./node_modules/.bin/tsc -p local/tsconfig.evals.json`。
