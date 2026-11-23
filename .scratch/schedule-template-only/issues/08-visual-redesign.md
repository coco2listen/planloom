# 08: 作息页视觉重构

**What to build:** 重构 `schedule.figcraft` 的全部页面：重建布局、排版、配色和组件体系，提炼可供全站复用的公共组件与公共状态。票 02 之后的代码实现以本票的定稿设计为准。

**Blocked by:** 07

**Status:** 阶段 4 完成，等待用户确认定稿与新增的行为推断；确认后用 `v2/schedule.figcraft` 覆盖 `features/schedule.figcraft` 并删除 `v2/`

## 定稿调整（2026-11-23）

- 周网格外壳由深色改为浅青 `#EAF2F1`（welcome 卡片色），列头文字改为深色；当前列「基础」的白色胶囊加了细阴影。
- `Shell / 主导航` 只改底色，从 `#F8F7F6` 改为页面底色 `#FAF7F2`，其余不动；`· 服务不可用` 变体同样处理。其他页面的导航在代码实现前仍是旧底色。
- 「活动标签」「时长与偏好」改为两个独立胶囊，各用一种与主题青色不同的浅色：活动标签浅紫（底 `#EEE8F6`、字 `#57468C`），时长与偏好浅蓝（底 `#E3ECF6`、字 `#2F5683`）。
- 网格不再压缩到一屏：每小时 48px、每小时一个刻度，页面纵向滚动；画板按 1440×900 视口绘制，超出部分被裁切，右侧细滚动条示意可滚动。返回引导胶囊移到标题行（状态胶囊右侧），避免悬浮在网格上遮挡刻度。
- 格子浮层底色改为页面底色 `#FAF7F2`；标签胶囊改为各标签的浅色底（tone 100）、浅色描边（tone 200）、深色字（tone 700），去掉色点。
- 时段块去掉左侧色条，只用浅色底区分标签；只显示标签，标签在块内水平、垂直居中；固定占用的锁图标紧跟在标签右侧。不显示具体名称。具体名称仍是存储字段，在格子浮层里编辑。相邻的同标签格子，如果固定占用标记不同，仍分成两块显示；固定占用的锁图标保留。

## 阶段 3：设计系统（`docs/design/frontend/components.figcraft`）

- 页面：设计令牌、基础组件、反馈与浮层、导航、全站公共状态。已发布为库（当前版本 3，新增 StatusPill「未配置」）。
- 令牌：变量集「颜色」76 个（背景、文字、描边、强调、警示、危险、入口胶囊、10 个标签各 5 级）、「尺寸」17 个（圆角、间距、控件高度、导航高度、每小时行高）；文字样式 7 个（page-title 26、dialog-title 18、title 15、body 14、body-strong 14、label 13、caption 12）；阴影样式 3 个。组件填充、描边与圆角均绑定变量。
- 基础组件（组件集与变体）：Button（主要/次要/浅色/文字/危险/停用 × 默认/小）、StatusPill（已保存/未保存/保存中/待核实/有冲突/只读）、EntryPill（紫/蓝）、TagChip（默认/选中/停用，颜色按标签覆盖）、Input（默认/聚焦/错误/停用）、InputGroup（分钟后缀，默认/错误）、Checkbox、Switch、IconButton / 关闭、Breadcrumb / 胶囊、Tooltip。
- 反馈与浮层：Popover（底色同页面，内容为插槽）、Dialog（内容为插槽）、AlertDialog（确认/危险/加载失败）、Overlay / 遮罩、Toast（成功/失败/信息）、Banner（断连/已恢复）、Empty、Skeleton（文本行/区块）、TopProgress。
- 导航：`Shell / 主导航` 组件集（已连接/服务不可用），原样迁入，只把底色绑定为 `bg/canvas`。
- 全站公共状态 S1–S5（全部由实例组成）：加载中、首次读取失败、服务断连只读、空状态加轻提示、离开或危险操作确认，另附使用规则。预览：`v2/previews/lib-S1.png`–`lib-S5.png`。
- 已知限制：切换变体时，文字属性会沿用组件集默认值，使用实例时须显式填写文字；动效与时长只写在规则里，未实测。

## 阶段 4：作息页全部画板（`docs/design/frontend/v2/schedule.figcraft`）

- 页面：01 作息页（P1 已配置与多选、P2 未配置与首次引导、P3 空模板、K1 引导返回保存后、P1 @1366 密度检查）、02 网格交互（G1–G7）、03 星期单独设置（W1–W3）、04 活动标签（T1–T6）、05 时长与偏好（F1–F5）、06 保存与冲突（X1–X5）、07 行为说明（规则与旧画板对照）、90 本地组件 · 库副本、91 本地组件 · 作息。
- 复用：画板全部由实例组成。90 页是 `components.figcraft` 组件的本地副本（来源同名），91 页是作息专属组件：`Schedule / Block`（标签 × 默认/固定/建议/继承/高亮，加未安排）、`Schedule / WeekHeader`（当前/沿用/单独设置/待移除）、`Schedule / ActionBar`（未保存/保存中/待核实/读回后重试/有冲突）、`Schedule / TagChip`（标签 × 默认/选中）。
- 交互状态用局部裁切画板表达（G、W2、X2–X5、T6、K1），只有需要上下文的状态画整页。全站公共状态（加载、读取失败、断连、离开确认）不在本文件重画。
- 覆盖映射：旧画板 A1–A5、B1–B9、C1–C4、D1–D9、E1–E9 逐一对应到新画板或公共状态，见文件内「07 行为说明 / 旧画板对照」。B9 时长校验移入 F2；E8 两组部分成功移入 F4（页面保存只剩模板一组）；D6 引用跳转改为滚动定位（周矩阵不再有页签）。新增 X2 保存中、X5 模板冲突。
- 设计调整：恢复整点网格改为标题行右侧的文字按钮（原在卡片顶部）；单独设置的星期通过列头菜单移除，列头出现「撤销」；活动标签行不再重复显示类别。
- 预览：`v2/previews/v2-*.png`（33 张）。
- 已知限制：
  - 本地副本的颜色变量是库变量的只读副本，文件仍保留对 `components.figcraft` 的库链接记录；在库文件不可用时能否单独打开渲染，未验证。文字与阴影样式已在本文件重建为本地样式。90 页每个组件都标注了来源与同步方式。
  - 91 页作息专属组件、网格线与画板外框使用写死的色值，未绑定令牌。
  - 文件里还有 16 个未使用、不在任何页面上的库组件副本（`Button`、`IconButton / 关闭` 及其变体），是复制粘贴时带入的只读库副本，本文件内无法删除；不影响画板。
  - 短于约 20 分钟的块只显示颜色（G5 的 12:45–13:00 休息），已写入行为说明。
  - `Shell / 主导航` 固定 1440 宽，1366 下右侧「设置」被裁切；网格本身在 1366 下正常。导航响应式不在本次范围，需代码实现时处理。
  - 很短的时段（如 15 分钟）块内文字会被裁切。
  - 拖选、悬停、滚动吸顶、动效只做静态表达，未实测。

## 阶段 3 进展记录

- `components.figcraft` 直接建在最终位置 `docs/design/frontend/components.figcraft`（偏离原计划的 `v2/`）。这是新文件，不覆盖任何东西，也避免最后搬移时断开库链接。
- 已决定（用户采纳建议）：公共组件统一在 `components.figcraft` 维护；作息文件放一份同步过来的本地副本并标注来源，保证文件能单独打开。「时长与偏好」弹窗自己保存，只提交改过的那一组；「保存作息」只提交模板，两组部分失败的情形移到弹窗内。
- 库链接实测：发布、链接、放置实例、保存、关闭后重开，实例仍链接到库组件（`library` id 不变）。链接以**绝对路径**存储（`/Users/silas/...`）；用相对路径添加库会报错「a library is opened only from this computer」。影响：作息文件的库链接只在本机这个路径下有效。

## 方向与组件选择（2026-11-23）

- 方向：B 周矩阵。
- 用户选定的组件（只借鉴视觉，配色和尺寸按 welcome 调整）：
  - 周网格：Schedule Calendar（https://21st.dev/@abushaidislam7/components/schedule-calendar）的深色外壳和列头，加上 Timeline（https://21st.dev/@abui/components/timeline）带色条的时段块
  - 格子浮层：shadcn Popover
  - 标签选择：Chip Filter（https://21st.dev/@amankaushik481/components/chip-filter）
  - 按钮：shadcn Button 和 Button Group
  - 未保存与冲突栏：Dynamic Action（https://21st.dev/@ln-dev7/components/dynamic-action）
  - 返回引导：Pill Breadcrumb（https://21st.dev/@shadcnspace/components/breadcrumb-01）
  - 保存状态：Status Indicator（https://21st.dev/@zanwei/components/status-indicator）
  - 加载：Skeleton Loader（https://21st.dev/@vijayksingh/components/skeleton）
- 由设计方选定：
  - 已单独设置的图标：shadcn Tooltip 加铅笔图标
  - 弹窗：shadcn Dialog
  - 标签行：shadcn Item
  - 时长输入：shadcn Input Group，带「分钟」后缀
  - 轻提示：shadcn Sonner
  - 确认弹窗和加载失败：shadcn Alert Dialog
  - 断连横幅：Project Banner（https://21st.dev/@shugar/components/project-banner）
  - 空状态：shadcn Empty
- 时间列保留，格子里不写时间；去掉「同基础」小字，继承的星期只显示很淡的基础模板预览，单独设置过的星期在列头用铅笔图标标记。
- 改版画板：`directions.figcraft` 中「B · 周矩阵（组件改版）」一行；预览图为 `previews/B1-v2.png` 和 `previews/B2-v2.png`。

## 已确认的决策（2026-11-22 评审）

- 范围：只重构 `schedule.figcraft` 内的全部页面；公共组件和全站公共状态放进新建的 `docs/design/frontend/components.figcraft`（发布为库，作息文件链接引用）。`welcome.figcraft`、`planloom.fig`、`exports/` 不动。
- 基线：`a73d91cb`（`schedule-template-only` 分支）；重构在 `ui-redesign` 分支进行，每个阶段提交一次，不推送。
- 过程文件放在 `docs/design/frontend/v2/`。用户确认最终设计后：用 v2 定稿覆盖 `features/schedule.figcraft`，`components.figcraft` 放到 `docs/design/frontend/`，删除 `v2/`（含 `directions.figcraft` 和预览图）。
- 视觉：主色与背景沿用 `welcome`（暖白 `#FAF7F2`、深青 `#467F7C`），其余可全部推翻；三套方向在色彩的使用方式上要拉开差别。
- 主导航 `Shell / 主导航` 不重画，原样迁入库，只加一个「引导胶囊」插槽。
- 「返回引导」条要重画：A 放进主导航胶囊，B 用左下角悬浮胶囊，C 用标题上方的面包屑。
- 设置入口：「活动标签」和「时长与偏好」是两个入口，各自打开弹窗；页面上不再放时长行和右栏，删掉说明文字与「怎么编辑」。
- 公共状态全站共用、只画一次：加载失败用弹窗加重试；服务断连或异常用导航状态加顶部横幅；成功和保存失败用轻提示；离开和危险操作用确认弹窗；加载中用顶部进度条加骨架屏；无数据用共享空状态；不做无权限。作息页只保留业务专属状态：冲突、部分失败、未保存栏、建议虚影。
- spec 中的行为规则全部保留；票 07 的两项推断继续标为待确认。

## 阶段 2：方向探索

文件：`docs/design/frontend/v2/directions.figcraft`，页面「方向探索」；预览图在 `docs/design/frontend/v2/previews/`。

| 方向 | 结构 | 色彩使用 | 编辑方式 | 返回引导 |
| --- | --- | --- | --- | --- |
| A 单日纵向 | 整宽单日网格，每格一行，一屏放下 | 极浅底色，标签色只落在标签字上 | 浮层 | 主导航胶囊 |
| B 周矩阵 | 基础加周一到周日共 8 列，按时间比例绘制 | 浅色块，基础列用浅青底带强调，深色悬浮保存栏 | 浮层 | 左下角悬浮胶囊 |
| C 横向时间轴 | 24 小时横排，基础和单独设置的星期是高行，继承的星期是细条 | 白色面板上放中等明度的色块 | 底部固定编辑区 | 面包屑 |

参考来源：
- Structured：https://apps.apple.com/app/structured-daily-planner/id1499198946
- Notion Calendar：https://www.notion.com/blog/introducing-notion-calendar ，第三方设计分析 https://blakecrosley.com/guides/design/notion-calendar
- SAP Fiori 日历组件：https://www.sap.com/design-system/fiori-design-ios/v25-11/components/calendar/usage

## 待确认

- 「时长与偏好」弹窗的保存方式待用户决定。契约中专注时长、休息时长和深度研究建议属于 `UpdateScheduleSettingsDTO`，复习默认间隔是另一个资源（`UpdateReviewIntervalsDTO`）。推荐弹窗自己保存，只提交改过的那一组（spec 用户故事 12、13 的原意），「保存作息」只提交模板；这样页面保存只有一组，两组部分失败的情形移到弹窗里处理。
- B 和 C 按时间比例绘制，半小时格只显示颜色，名称在悬停或选中时显示。
- 三套方向都去掉了 24 小时总览条（网格已能在一屏内看完），也去掉了标题旁的业务日胶囊（改由刻度轴表达日界点）。

## 工具说明

- 大批量绘制通过 `figcraft-cli mcp --attach 7979 --timeout 600` 脚本发起，与项目 MCP 同一个控制端口、同一个 app 实例，不存在第二条写入路径。生成脚本只放在会话临时目录，不入库。

## 待用户确认的行为推断（阶段 4 新增）

- 「恢复整点网格」移到标题行右侧，只在存在不对齐整点的格子时显示。
- 页面滚动时星期列头固定在顶部。
- 移除某个星期的单独设置：点列头打开菜单移除，列头出现「撤销」。
- 引用定位（原 D6）改为滚动到对应格子并高亮，不再切换页签。

## 定稿后的执行步骤

1. 关闭 app 中打开的 `features/schedule.figcraft`（未修改）。
2. 把 `v2/schedule.figcraft` 另存为 `features/schedule.figcraft`，重新打开抽查。
3. 关闭 `directions.figcraft`，删除 `v2/`（含方向稿、预览图和 v2 副本）。
4. 更新 `docs/design/frontend/README.md` 中作息页条目：路由与对 `components.figcraft` 的依赖。
5. 把本票中指向 `v2/previews/*` 的引用改为指向文件内画板。
6. 提交。AGENTS.md 现有「shared instances or local copies」的写法已覆盖本地副本方案，不需要修改。
