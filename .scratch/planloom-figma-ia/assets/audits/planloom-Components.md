# 正式设计 · Components 独立审查

文件 `/Users/silas/workspace/planloom/docs/design/frontend/planloom.fig`，Page `Components 0:3`，整板 `Components 0:19`。此页服务于设计与开发。首要任务是按业务状态找到可复用的控件，知道标题、对象、可执行动作、结果和恢复入口分别放在哪里。页面中的变体并排供查阅，没有面向业务用户的首次进入或编辑流程。

OpenPencil 0.16.0 读取全部 41 个分区及实例的主组件，按画板纵坐标浏览整板，并在原像素裁看按钮、徽标、导航、连接、折叠、表单、弹窗和保存状态。整板 3424 × 17253；下表坐标以原图左上为原点。仓库内原图与指定的 `/tmp/planloom-refine.QuZsrV/before/Components.png` 的 SHA-256 相同。41 个分区包含三个令牌区；TopBar 占 3694 px 高，属于导航变体。 [整板原图](../review/formal/Components.png) · [正式基线](../baseline/formal.fig)

## 本轮决定建议

| 顺序 | 实际区域与图层 | 观察与处理 | 使用入口、结果与步数 |
|---|---|---|---|
| 1 | `Field/Input 0:140`，y=10770；说明 `0:200` | 组件说明写「占位文字用 subtle-foreground」，令牌表将该色定义为禁用文字。第 46 票已确认搜索占位用 `muted-foreground`。改说明，区分可操作控件的提示、已输入的数值及禁用文字。示例目前显示「值」，Default、Focus、Error、Disabled 已有四态。表单错误应由字段关联文字说明原因。 | 直接进入字段 → 键入或修正 → 读取验证结果；步骤不变。搜索框与组件示例分属两种实现，应分别核对。 |
| 1 | `IconButton 0:201`，y=3568；说明 `0:445`；`Disclosure 0:2159`，y=10362；说明 `0:2171` | 图标按钮已有 Focus 图例；当前文档只解释尺寸、图形与部分用途。补可访问名称为「动作＋具体对象」，例如「关闭版本历史」、列表多行的「编辑〈任务名〉」。折叠控件当前展示「查看全部属性／收起」：让兄弟项使用对象名区分，设置页同屏两个「查看详情」要能辨别 Codex 或 Claude Code，状态用 `aria-expanded` 表示。保留短可见文案和现有 Label 属性。 | 直接激活目标控件 → 同处展示详情／关闭层返回触发控件。确认前的影响与禁用原因保留在动作旁，用户查低频详情增加一次展开，正常流转不增加步骤。 |
| 1 | `Nav/Item 0:656`、`Status/Connection 0:766`、`Shell/TopBar 0:780`，y=4132–8298 | 保留居中主导航、当前项、右侧连接三态与设置。把顶栏说明的首句概括成「目标／任务／规则各显示自己的待确认数，0 隐藏」；从句区分任务历史归属更正、尚无规则时的新规则提议，以及 settings 的当前项。完整的变体条件仍可在同一组件中查阅。连接三态用文字＋点表达；状态本身是只读信息。 | 点击目标／任务／规则 → 对象或提议分区 → 就地审核后徽标更新。连接异常 → 相关内容区显示可用读取与恢复动作。导航不新增中转。设置从右侧进入；初始化和离线快照无此导航。 |
| 1 | `Dialog/Parts 0:498`、`Dialog/Confirm 0:1675`、`Popover/Panel 0:1702`，y=12234–13492；`Alert 0:464`、`Status/Save 0:1761`、`Alert/Inline 0:1891` | 确认框保留核心事实、影响与安全返回，长关联对象可在组内展开。主次或危险按钮靠右，隐藏页脚说明时也靠右。需处理的错误和待核实的结果就地持续显示，成功可用 Toast；区分「其他修改已保存」及「字段待解决」。不能把返回 200 就当作已执行：按 `PendingChangeVO.status` 显示确认后失效及恢复说明。 | 打开确认 → 核对对象与后果 → 提交中 → 成功或留在操作处处理失败，维持既有次数。时段冲突出现在输入处，列对象与时间，运行中的计时另有「修正结束时刻」；取消或处理完返回保留输入的原表单，用户再次提交。 |
| 2 | `Badge 0:20`，y=3882；`Switch 0:1478`、`Tooltip 0:1793`、`Chart/Legend 0:1605` | 保留列表 Soft Sm、详情页页头 Solid Md 的层级。Badge 说明当前略去已取消页头 Neutral Soft 的例外，Warning 描述漏掉「暂停」，可补齐。Tooltip 只解释短说明，行动、风险与恢复入口保持可见。Switch 保留每个布尔选项自身含义。统计图例沿用独立主组件和形状。 | 查看列表 → 详情状态与列表意义一致；警告标记旁可获取原因。查看统计 → 图例直接分辨指标。无新增步骤。 |
| 2 | 全板分区标题、说明及 Slots | 分区名已有稳定含义；若第 03 票修改共享构建函数，可将自动取长文前缀的说明层（如 `0:445`）命名为 `IconButton / 使用说明` 等稳定名称，父级仍保留组件标识。优先整理这类说明，保留已有 `Label`、`Value`、`Body`、`Actions` 插槽及组件/实例关系。保留三个令牌分区和两组已确认共存的背景与边框。 | 用组件名和作用搜索即可定位；没有业务步骤变化。 |

## 引用与复验范围

基于正式文件各 Page 的 `INSTANCE.mainComponent`，包含嵌套实例。顶栏组涉及十二个 Page：`goal-detail`、`day-plan`、`day-draft`、`day-review`、`day-versions`、`task-detail`、`task-list`、`goal-list`、`schedule`、`rules`、`stats`、`settings`。下表用于第 03 票按实际改动复验。

| 组件 | 正式文件中有实际引用的 Page |
|---|---|
| IconButton | 上述十二页中除 `goal-list` 外的十一页。该页的搜索清空等自绘入口需按语义检查。 |
| Disclosure | `goal-detail`。第 57 票候选源在 `settings` 新增配置历史、服务详情、本地路径、生成记录和两个客户端详情，复验时将候选也纳入。 |
| Field/Input | `goal-detail`、`day-plan`、`day-draft`、`day-review`、`task-detail`、`task-list`、`goal-list`、`schedule`、`rules`、`settings`、`setup`。 |
| Dialog/Confirm | `goal-detail`、`day-plan`、`day-draft`、`day-review`、`task-detail`、`schedule`、`rules`。 |
| Alert / Status/Save | Alert 涉及十二个顶栏 Page。Status/Save 为 `day-plan`、`day-draft`、`day-review`、`schedule`。 |
| Badge / Chart/Legend | Badge 出现在十二个顶栏 Page 中除 `stats` 外的十一页，也用于 `setup` 和 `snapshot`。Chart/Legend 用于 `stats`。 |

## 依据、差异与验证边界

- 第 19、30、46 票已确认导航、徽标、Tooltip、实例复用、组件集换行边界和弹窗页脚靠右。修整说明或调整分区次序后，检查每个组件集子项及后续分区边界，按分区平移后比较像素，并复验全部受影响引用页。 [19](../../../planloom-clarify/issues/19-full-replica.md#answer) · [30](../../../planloom-clarify/issues/30-components-layout-overflow.md#answer) · [46](../../../planloom-clarify/issues/46-design-review-optimization.md) · [徽标规范](../../../../docs/design/frontend/status-badge.md)
- 旧 sitemap 的「主导航与默认入口」只提目标、规则徽标。第 54 票 G11/G36 和契约的 `AppShellVO.pendingTaskChangeCount`、`pendingRuleChangeCount` 明确任务徽标和新规则提议计数。原设计已经有这两种变体，沿用后决议；最终同步 sitemap 时补任务徽标。独立审查未发现需要新增权限或改动冻结契约的冲突。 [sitemap](../../../planloom-clarify/assets/sitemap.md#主导航与默认入口) · [54](../../../planloom-clarify/issues/54-design-gap-fill.md) · [契约](../../../../docs/contracts/openapi.yaml)
- 初始焦点、安全返回、焦点锁定及归还、方向键与 Tab 导航、展开状态朗读、浮层 Body 内滚动、页面自然滚动与侧栏吸附、冲突后保留输入、重新提交和提交去重，均需由相应实现用键盘、辅助技术或 Playwright 验证。本次静态核验仅覆盖画面、变体、文案、图层和引用关系。 [57](../../../planloom-clarify/issues/57-frontend-copy-and-layout-refinement.md) · [页面布局与滚动](../../../../docs/design/frontend/page-layout.md) · [执行时段冲突反馈](../../../../docs/design/frontend/execution-segment-conflict.md)

## 默认视图逐区取舍（补审）

本页是单张组件目录，不存在 1440 与 1366 的两种默认视图。以第 57 票的 3424 × 17253 整板查检索顺序和说明占用，以实际引用页的两个视口查组件放进页面后的效果。[第 57 票组件整板](../review/ticket57/Components.png)

### 冗余内容清理

| 画板与元素 | 删除或保留的具体理由 |
|---|---|
| `0:19 / Section/Field/Input 0:140` 说明末句「占位文字用 subtle-foreground」 | 删除这句错误规则。在同一位置只写启用提示用 muted、禁用文字用 subtle。Default/Focus/Error/Disabled 四格有独立选型价值，保留。 |
| `0:19 / Section/Shell/TopBar 0:780` 长说明中的「嵌套实例的属性覆盖在 0.16.0 中不保存，只能做成变体」 | 从主组件说明删工具历史，当前渲染源码已有实现方式。保留三种待确认计数、隐藏条件、无规则时仍可能有提议、设置的当前项，这些会改变引用页行为。 |
| `0:19 / Section/Tooltip 0:1793` 与 `Section/Dialog/Confirm 0:1675` 各自写「OpenPencil 0.16.0 的 Behaviours/Preview 未验证」 | 删除逐组件重复的工具版本说明，全页审查已标明静态验证边界。各自的触发、按键、位置、防重和退出行为仍留在各组件规范；这些决定真实实现。 |
| `0:19 / Section/Switch 0:1478` 的用法清单和颜色对比数字 | 保留「显示差异」实际只改呈现及「未关联任务」禁用等可选择错变体的条件。删去各用例反复写页面词和交互色说明里重复出现的轨道尺寸；保留唯一的颜色/对比依据和 8 类已确认用途，使后来者能查引用。 |

### 默认信息密度优化

| 分区（按用途，合计 41） | 查看时要做的决定、呈现方式及复用收益 |
|---|---|
| 高频控件（9）：Button、IconButton、Field/Input、Choice、Switch、Disclosure、Menu/Item、Menu/Option、Filter/Button | 将 Button、IconButton、Disclosure 与 Field/Input 放在目录最前，直接找到执行、展开、编辑的主入口；Choice 与两种菜单分清单选、命令、筛选。说明优先写可操作对象、焦点与结果。页内空间给 Focus/Disabled/Error 差异；保留同名组件、变体和值覆盖。 |
| 导航（4）：Nav/Item、Shell/TopBar、Status/Connection、Pill/Today | 先呈现单个 Nav/Item、三态连接与日期入口，再查 3694 px 高的整组顶栏。保留全部变体与顶部导航居中基准；使用图层树内的稳定分区名定位，避免查一项状态先滚过所有顶栏。三个待确认数分别识别待处理对象。 |
| 身份与反馈（8）：Badge、Alert、Alert/Inline、Toast、Toast/Action、Status/Save、Skeleton、Tooltip | 将需处理的持久反馈、可短时消失的结果及只读说明相邻排列。设计者能先按「还能做什么」找对组件；错误恢复、待核实和禁用依据在业务控件旁可读。徽标保留五种色义、Soft/Solid 和取消状态例外。 |
| 确认与浮层（3）：Dialog/Confirm、Dialog/Parts、Popover/Panel | 共同排布事实、影响清单、确认按钮和可返回的编辑入口，确认前可核对具体对象。把冗长段落分为触发、内容、提交结果三项；右侧按钮、取消和失效分支继续可查。 |
| 业务对象（7）：Phase/Node、Progress/Segment、Milestone/Condition、Change/Value、Field/Row、History/Item、Stat | 连续展示路线、证明、差异、属性、历史和投入。逐项保留，因为每项绑定不同业务口径；查「条件尚缺证明」可直接定位到 Milestone/Condition。 |
| 执行与草稿（5）：Exec/Status、Timer/Button、Chip/Toggle、Tag/Category、Diff/Marker | 并列任务执行、计时动作、布尔反馈、活动归类及修订来源，保留各状态样例；类别色不能区分草稿差异，行内警示可回查 Alert/Inline。 |
| 分析（2）：Chart/Legend、Chart/Tooltip | 相邻保留。前者辨认线型、色块，后者核对同一时间点的多项数值。折线与实际投入的两个口径继续直接可查。 |
| 设计令牌（3）：Tokens/Color、Tokens/Typography、Tokens/Radius & Spacing | 三组由当前头部 3238 px 改排在可复用控件之后。它们用于查具体值，不必阻挡查找日常组件。仍可从稳定图层名直达；保留整板单一入口、三个分区的原始顺序和色板值。重新排序须按分区原点对齐后比像素。 |
