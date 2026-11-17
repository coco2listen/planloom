# 17: OpenPencil 复现核心页面并提取设计规范

Type: task
Status: resolved
Blocked by: 16

## Question

AFK 复现：用 openpencil CLI 在 docs/design/frontend/planloom.fig 中复现已确认的先行页面 `goal-detail`（1440×900 与 1366×768），提取 Components 页与第一版设计变量（openpencil tokens 导出到 docs/design/frontend/tokens/），用 lint/analyze 检查一致性；用组件搭建 [goal-detail 提示词](../../../docs/design/frontend/prompts/goal-detail.md) 状态覆盖清单中的补充 A、B 与变体（补充说明里的左侧导航按已确认的顶部导航改画）；导出图存为 `docs/design/frontend/exports/goal-detail-<宽度>.png`，与效果图并排交用户确认（HITL）。`day-plan`、`day-draft` 不在本 ticket 范围，见 [day-plan 设计](26-day-plan-design.md)、[day-draft 设计](27-day-draft-design.md)。

## 验收条件：依据与优先级

复现依据为 [goal-detail-v1.png](../../../docs/design/frontend/reference/goal-detail-v1.png)（[核心页面效果图](16-core-page-visuals.md) Answer）与 [goal-detail 复现提示词](../../../docs/design/frontend/prompts/goal-detail-replica.md)。冲突时按以下顺序取舍：

1. 已确认的业务规则与状态：以 [goal-detail 提示词](../../../docs/design/frontend/prompts/goal-detail.md) 的状态覆盖清单为准。复现提示词中待确认变更的「Conflict」改为「已失效」与「提议可能已失效」提示（[用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q12）；覆盖清单中复现提示词未列的状态（连接状态三态、「结果待核实」、已暂停目标的恢复、目标完成确认、已取消只读、删除预览、成果证明记录表单、证明已失效等）照样补齐。
2. 本 ticket 的字体、画板（含 1366×768）、文件路径与导出命名要求：复现提示词中的「无法使用 PingFang SC 时采用最接近字体」、`Planloom_Goal_Detail.fig` 等文件名不适用。
3. 效果图图片：布局与视觉以图片为准。复现提示词第 1 节「待确认变更跨两栏」作废，待确认变更只占左栏。
4. 复现提示词中的色值、尺寸、组件与变体清单：先对照图片采样核对再固化为令牌；与图片不一致时以图片为准。
5. Behaviours 与 Preview：本机 headless CLI 未验证（Unverified），只作可选项，不作验收条件。

## 验收条件：字体

来自 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md) Q12 与 [ADR 0003](../../../docs/adr/0003-ui-component-layer-and-token-chain.md)，探针记录见 [font-probe](../assets/font-probe/README.md)。

1. 界面唯一字体族为 PingFang SC；OpenPencil CLI 锁定 `0.16.0`，用预加载脚本经内部 API `fontManager.markLoaded` 注册本机 PingFang SC，并在脚本或文档中写明该兼容性风险。
2. 预加载脚本可以入库，但不提交 PingFang 字体文件，不写死个人电脑绝对路径（`@open-pencil/core` 位置与系统字体位置在运行时解析）。
3. Components 页用到的每个字重（至少 Regular 400、Medium 500、Semibold 600）都要实际导出 PNG，逐项确认中文、英文和数字渲染完整。目前只有 Regular 已验证，其余为 **Unverified**，未渲染核对的字重不得记为已验证。
4. HTML 导入前正确解析字体族名：剥离错误保留在字体名数据中的外围引号（OpenPencil 0.16.0 只去掉双引号，`'Inter'` 会把单引号留在名字里），合法 CSS 中 `font-family: "PingFang SC"` 的引号不得误删。
5. 每次导出后检查文字完整性（缺字体时整行不画且可能无警告，CLI 成功退出不等于文字已渲染）；`openpencil fonts` 的报告不代表导出结果，不能单独作为依据。
6. Components 页统一规定字号、字重、行高与间距。
7. 不使用在线下载 `Noto Sans SC` 作为正式导出链路；OpenPencil 升级导致内部 API 失效时先重新验证字体加载，不自动升级，不静默替换字体。

## Comments

- 2026-11-15 检查点 1（默认页面与 Components 页）：
  - 产物：`docs/design/frontend/planloom.fig`（Components 页 17 个分区：颜色、字号、圆角与间距令牌说明，Button、IconButton、Badge、Nav/Item、Status/Connection、Shell/TopBar、Phase/Node、Progress/Segment、Milestone/Condition、Change/Value、Field/Row、History/Item、Disclosure、Stat；goal-detail 页 `1440×900`、`1366×768` 视口画板与 `1366 / 全高` 画板）、`docs/design/frontend/exports/goal-detail-1440.png`、`goal-detail-1366.png`、`docs/design/frontend/tokens/theme.css`。
  - 工具（入库，供后续页面复用）：`docs/design/frontend/tools/openpencil.sh` + `font-preload.mjs`（运行时解析 `@open-pencil/core` 与系统 `PingFang.ttc`，在内存中按 name 表拆出 Regular / Medium / Semibold，不落盘、不入库，版本不是 0.16.0 时拒绝运行）；`check-text.mjs` + `check-text.py`（每次导出后核对全部 TEXT 节点字体族为 PingFang SC，并按字数估算检查每个文字区域的笔画像素）。
  - 构建方式：`.fig` 由 [goal-detail-build](../assets/goal-detail-build/) 中的脚本从零重建（DTCG 令牌 → Components → 画板 → 绑定硬编码颜色 → 导航居中实测），脚本只是本 ticket 的构建资产，`.fig` 是唯一来源。Lucide 图标缓存在 `icons.lucide.json`，构建不联网（Iconify 在线获取实测超时）。
  - 字重：Regular、Medium、Semibold 在 8 级字号下实际导出，中文、英文、数字完整（[weights-400-500-600.png](../assets/font-probe/weights-400-500-600.png)），Medium 与 Semibold 由 Unverified 改为已验证。
  - 文字完整性：最终文件 844 个文字节点字体全部合规；Components 页 556 处、各画板 95 处文字均有笔画（1366×768 视口另有 15 处在视口外）。构建过程中实测抓到一次静默缺行：`⇄` 不在 PingFang SC 字形中，整行未画、CLI 无警告，已改文案。
  - 字体验收条件 4（HTML 导入去引号）：本次构建不经 HTML 导入（种子文档的 HTML 不含字体），该缺陷未被触发，规则保留在本 ticket 供今后使用 `openpencil import` 时遵守，**未实现、未验证**。
  - 尺寸按图片采样而非复现提示词：页面 `32 + 912 + 24 + 440 + 32 = 1440`（提示词为 976/20/380），依据本 ticket 验收优先级第 4 条；卡片间距统一 16，卡片内边距 16；页面标题按图片取 24px（提示词为 22px）。导航中心实测：1440 画板 720、1366 画板 683。
  - 色值按图片采样后固化为令牌；`muted-foreground`、`warning`、`info-foreground`、`success-foreground`、`accent-foreground`、`count` 略加深以满足 WCAG AA。`success` 与 `phase-green`、`card` 与 `primary-foreground` 同值，属于不同语义的令牌，保留。
  - 令牌命名：OpenPencil 导出时会把变量名中的 `--` 压成 `-`，`text/sm--line-height` 无法导出为 Tailwind 的 `--text-sm--line-height`，行高改用 `leading/*` 命名空间（`--leading-sm`，前端写 `text-sm leading-sm`）。字体族令牌 `font/sans` 导出为 `--font-sans: "PingFang SC", -apple-system, sans-serif;`。
  - OpenPencil 0.16.0 限制：`fontFeatures` 不支持，设计稿中数字为 PingFang 默认比例数字，等宽数字由前端 `tabular-nums` 实现；`Vector d` 不支持，品牌标志与阶段连接线用内联 SVG；`<svg>` 只认数值 `w`/`h`，字符串 `width` 会被忽略并回落为 24×24，且非方形 SVG 的路径会按较长边拉伸，连接线改用方形 SVG 放进裁剪框；`render` 不支持语句式 `defineVars` 与 `property()`，变量经 `import_design_tokens` 导入、组件属性用 `properties` + `propertyRefs`；创建组件集会把其祖先节点挪到父级最前，构建末尾用 `eval` 重排；实例缩放时内部自动布局不会重排，顶栏导航改为绝对定位 + 水平居中约束。
  - `lint`（最终文件）：13 个对比度错误、0 个警告、1093 个提示。错误中禁用态 6 个（WCAG 豁免）、面包屑分隔符 `/` 3 个（装饰），白字实心徽标 4 个（Info `#6D9ED7` 2.79:1、Success `#74AD7C` 2.62:1）沿用效果图配色，待用户决定。提示级：间距不在 4 的倍数 382、嵌套超过 6 层 477、圆角不在默认刻度 118、亚像素 63、未用自动布局 51（多为图标内部路径）、空框 2。
  - `analyze`：49 种颜色全部来自变量；24 种文字样式全部落在字号表上（只出现 1 次的是 Components 页字号样例）。
  - 卡片、里程碑行、页头是由组件实例拼成的布局框，不是 Components 页组件。
  - 待用户确认默认页面视觉方向后，再搭建补充 A、B 与状态覆盖清单中的变体。对照图：[goal-detail-compare.png](../assets/goal-detail-compare.png)（左为效果图缩放到 1440×900，右为导出图），1366 全高：[goal-detail-1366-full.png](../assets/goal-detail-1366-full.png)。
- 2026-11-15 用户确认检查点 1：默认页面视觉方向确认；白字实心徽标（Info 2.79:1、Success 2.62:1）保留效果图配色，接受这 4 个 `lint` 对比度错误；卡片、里程碑行、页头等保持为由组件实例拼成的布局框，不提成 Components 页组件（页面中使用的组件均出自 Components 页，布局框只用令牌，不另起样式）。下一步搭建补充 A、B 与变体。
- 2026-11-15 检查点 2（补充 A、B 与变体）：
  - Components 页新增 Field/Input（文本框、多行文本、下拉选择、日期 × Default/Focus/Error/Disabled）、Choice、Menu/Item、Alert（Info/Success/Warning/Danger/Neutral）、Toast、Skeleton；Milestone/Condition 增加 MissingReadOnly。共 23 个分区。
  - goal-detail 页新增 13 张 1440×900 整页变体：补充A 目标完成确认、补充B 已取消只读、已暂停、已完成与撤销入口、取消目标确认（预览影响 → 确认）、永久删除被拒绝、空目标、空目标 永久删除预览、变更历史抽屉（440 宽，四条记录）、目标属性展开与影响提示（七项，截止日期修改后的受影响对象提示，字段悬停）、加载中、服务不可用（断连禁用提交并注明可能已过期）、确认执行成功（Toast，里程碑日期更新为 12月15日）；以及「局部状态」汇总板：待确认变更的重新校验中、执行中、提议可能已失效、已失效、拒绝理由选填、保存失败与结果待核实，取消阶段并展示对后继阶段的影响，里程碑与目标的更多菜单，已达成里程碑的证明已失效与纠正达成，成果证明记录表单，编辑里程碑（只可改名称与说明），同字段冲突二选一，字段保存失败与结果待核实，Toast。变体只做 1440 宽。
  - 状态覆盖清单逐项对应：主图项见默认页面；变体项见上列；「操作前预览影响 → 确认」用取消目标确认；「加载状态」用加载中。
  - 文案依据 02 Q3/Q10–Q16、05 Q4/Q5/Q12/Q13/Q17/Q19/Q20、07 Q8 与 GLOSSARY；示例对象沿用「Java 后端」与 05 Q14/Q20 的空目标「测试」。以下为本 ticket 补写的示例数据，不是需求事实：已暂停、已完成、已取消的时间 11月20日；截止日期改为 2027-04-30 及受影响对象「里程碑 2 个、待办任务 7 个」；冲突值 2027-04-15；取消「面试准备」的提议与 AI 说明；JVM 里程碑的两条成果条件与失效引用任务；成果证明表单与拒绝理由的示例输入。
  - 菜单项只列已定稿操作：里程碑「编辑名称与说明」「暂停里程碑」/「恢复里程碑」「取消里程碑」「纠正达成」；目标「永久删除」，已完成或已取消时加「归档」。
  - 检查：18 张画板（含 Components 页）共 2162 个文字节点字体合规，文字完整性 0 缺失（`check-text.mjs` 增加约定：名为 `Dialog/*`、`Drawer/*` 的图层视为遮挡层，被盖住的页面文字不检查）；默认两张导出图与检查点 1 逐像素一致；全部画板导航中心实测居中。
  - `lint`：31 个对比度错误（禁用态 12，WCAG 豁免；白字实心徽标 4，已按用户决定保留；面包屑分隔符 15，装饰）、2 个警告（Choice 单选圆点 16px，点击区域为整行）、2676 个提示。`analyze`：49 种颜色全部来自变量，24 种文字样式全部在字号表内。
  - 构建中新发现的 0.16.0 行为：实例的布尔属性默认值要写成字符串 `'true'`；`w` 为 `undefined` 的布局框会失去填充宽度，首次布局按 0 宽折行导致高度失真（已修正）。
  - 评审图：[goal-detail-review](../assets/goal-detail-review/)（13 张变体、局部状态汇总板、Components 页）。待用户确认后写入 Answer 并关闭。
- 2026-11-15 检查点 2 补充（复核后修正）：
  - 新增「阶段详情抽屉」变体：点击阶段节点打开，逐条显示退出条件并提供「记录成果证明」，可「编辑名称与说明」，缺少证明时提示阶段切换不能确认（05 Q5、Q5.9、Q12、Q4.5）；Phase/Node 增加 `Interaction=Default|Hover`。这偏离复现提示词 10.6「节点无点击交互」，依据本 ticket 验收优先级第 1 条（已确认业务规则优先）。阶段详情中的说明文字与两条退出条件「接口实现」「验证」为示例数据（后者取自 05 Q5.9 的示例）。
  - Shell/TopBar 增加 `GoalCount=Shown|Hidden`：嵌套实例的属性覆盖在 OpenPencil 0.16.0 中不保存（`setProperties` 写入后重新打开即恢复），只能做成变体；「确认执行成功」与「补充B 已取消只读」中「目标」待确认数量隐藏（前者已执行，后者按 05 Q19.5 转为已失效），导航宽 670、中心实测 720。
  - 空目标「测试」的优先级改为「中」：`goal.priority` 非空、默认 `MEDIUM`（数据库设计）；截止日期与各属性可空，「未设置」「未填写」成立。
  - 术语：GLOSSARY 规定「待确认变更」不称「提议」，变体文案改为「这条待确认变更可能已失效」「待确认变更已失效」；动词用法「AI 经 MCP 提议」沿用效果图。「候选值」改为「拟变更值」。
  - `build.mjs` 改为必须显式 `--out`：从零重建会覆盖 `.fig` 中构建脚本之外的内容。
  - 最终数据：19 张画板（Components 页、默认 3 张、整页变体 14 张、局部状态 1 张），2520 个文字节点字体合规、文字完整性 0 缺失；默认两张导出图与检查点 1 逐像素一致。`lint` 32 个对比度错误（禁用态 12、实心徽标 4、面包屑分隔符 16）、3 个警告（Choice 单选圆点 16px 与阶段抽屉里程碑行 22px，均非独立点击目标）、3093 个提示；`analyze` 49 种颜色全部来自变量，24 种文字样式全部在字号表内。
- 2026-11-15 用户决定：数值与日期在设计稿和前端都用 PingFang SC 默认比例数字，前端不加 `tabular-nums`，需要对齐的数字列用固定列宽右对齐；取代检查点 1 记录中「等宽数字由前端 `tabular-nums` 实现」。实测 14px 下「1111111111」宽 57px、「0000000000」宽 84px，等宽数字会让 pixelmatch 比对错位。已在 ADR 0003 Consequences 补充，Components 页字号表说明同步修改。
- 2026-11-16 用户批准的两项设计变更（已在 `planloom.fig` 中实施）：
  - 变更历史：全高抽屉改为右侧浮层。新增组件 Popover/Panel（宽 420、radius/lg、1px 边框、内边距 20、无遮罩与阴影、高度随内容，标题 16 Semibold，Body 为插槽）；History/Item 增加 `Size=Compact`（时间与来源 12px、内容 13px，条目间距 16）。变体「变更历史抽屉」改为「变更历史浮层」：四条记录完整，浮层右缘与信息栏对齐，底边停在「查看全部」上方（y 812），高 312；默认卡片仍只显示两条。打开与关闭动效、关闭方式、焦点恢复、不锁定滚动写在组件说明中。
  - 确认目标完成：改为紧凑分组式。新增组件 Dialog/Confirm（`Size=Default` 520 / `Compact` 440；标题、说明、页脚说明为组件属性；Body 与 Actions 为插槽）、Dialog/Fact（首要事实，标签可隐藏）、Dialog/Group（分组清单行：组名、数量、对象逐行，`Toggle=None|Collapsed|Expanded`，数量可隐藏）。补充 A 改为：标题「确认完成「Java 后端」？」、说明「请确认已满足目标完成标准」、完成标准事实框、「仍有以下关联事项未结束」与数量标签（未达成里程碑 2、进行中阶段 2、待办任务 7）、三组清单（待办任务默认显示 3 项与「查看另外 4 个任务」）、页脚「确认后可以撤销」（05 Q4.2 支持撤销）、取消（初始焦点）与确认完成。弹窗高 456（规范建议约 390–440，按完整内容自然增长）。局部状态板新增「确认中」（取消禁用、主按钮 Loading「确认中…」）与「确认失败」（保留内容并在 Body 内显示错误）。
  - 同类居中确认弹窗统一为 Dialog/Confirm：取消目标确认（危险：返回 + 确认取消，事实框「取消后」，关联影响分组，页脚「取消后不可恢复」）、永久删除被拒绝（仅告知，Compact，业务历史分组不显示数量，页脚给出取消后归档的建议，按钮「知道了」）、空目标永久删除预览（危险：取消 + 永久删除，页脚「永久删除不能撤销」）。各弹窗原有标题、说明、按钮、危险等级与业务内容保留。成果证明记录表单、编辑里程碑属于表单弹窗，不套用确认弹窗结构；阶段详情抽屉属于信息查看面板，本次未改。
  - **未完成**：「查看另外 4 个任务」展开后的 `Toggle=Expanded` 状态已有组件变体，但页面中的展开态没有搭建——剩余 4 个待办任务的名称在仓库任何资料中都不存在（只有 goal-detail 提示词的 3 个任务与「另外 4 个」），按要求不虚构，需用户提供。
  - OpenPencil 0.16.0 行为（构建脚本已处理）：JSX 实例的子节点不会进入插槽，需用 `eval` 把内容移入插槽，插槽节点类型为 `SLOT`；含插槽内容的实例在重新打开文件时，父级自动布局按填入前的高度计算，所以挂载框、Components 根框与局部状态板都固定为实测尺寸；被插槽内容引用的组件集会在加载时被挪到父级最前，所以 Components 根框改为不用自动布局、按坐标排列分区。Behaviours/Preview 未验证，交互以组件说明为准。
  - 检查：19 张画板 2640 个文字节点字体合规、文字完整性 0 缺失；与修改前逐像素对比，只有四个确认弹窗所在区域变化，两张默认导出图与其余 11 张变体不变。`lint` 37 个对比度错误（新增 5 个来自 Dialog/Confirm、Popover/Panel 主组件里的插槽占位文字，实例中已隐藏）、5 个警告（新增 2 个为插槽占位尺寸）；`analyze` 49 种颜色全部来自变量，24 种文字样式全部在字号表内。
- 2026-11-16 用户提供剩余 4 个待办任务名称：「补充订单服务异常场景测试」「梳理 Spring 事务传播与回滚机制」「复习 MySQL MVCC 底层原理」「完成一次 Java 后端模拟面试」。新增整页变体「补充A 待办任务展开」（Dialog/Group `Toggle=Expanded`，7 项与「收起」，弹窗仍在视口内居中）。
- 2026-11-16 用户批准的全局侧边浮层规范（已在 `planloom.fig` 中实施）：
  - 扫描：设计文件 2 个页面（Components、goal-detail；另有 OpenPencil 内部页 Internal Only Canvas 为空），goal-detail 共 20 张画板。从侧边弹出的面板 2 个：变更历史（已是浮层）与阶段详情（全高抽屉 + 全屏遮罩）。居中弹窗（确认类与表单类）、下拉菜单、页面右侧信息栏不属于侧边浮层，未改。
  - Popover/Panel 重构为侧边浮层基础组件：`Kind=View|Detail|Edit` × `State=Default|Loading`；Slot/Meta（标题旁状态）、Slot/Body、Slot/Actions 为插槽，Edit 有页脚说明；关闭按钮点击区域 36×36；宽 420（内容多时实例可放宽到 440），高度随内容，无遮罩与阴影。组件说明写明定位、最大高度与滚动、动效、Hover/Pressed/Focus、Esc 与点击外部关闭、焦点恢复；编辑型有未保存修改时点击外部不关闭——项目资料中没有既有的未保存内容保护规则，这是本 ticket 的设计约定。
  - 变更历史浮层改用 `Kind=View`，四条记录、默认卡片两条、「查看全部」入口不变；因关闭按钮点击区域变为 36，标题行高 +8，浮层高 320，底边仍在「查看全部」上方。
  - 阶段详情：「阶段详情抽屉」改为「阶段详情浮层」（`Kind=Detail`，无遮罩，高 507，按触发节点上缘定位并夹在视口内，最终 y 377），按说明、前驱与后继、退出条件（证明计数、逐条证明与记录入口、阶段切换不能确认的提示）、归入本阶段的里程碑分组，底部「编辑名称与说明」；里程碑行改为整行可点击、高 36（修复 `Milestone link` 400×22 触控警告）。新增「阶段详情浮层 编辑名称与说明」（`Kind=Edit`，名称、说明两个字段，页脚「退出条件、先后关系与状态不在这里修改」，取消/保存）。局部状态板新增「侧边浮层 · 加载中」。
  - 同步修复其余触控警告：Choice 单选点击区域 24×24，Dialog/Confirm 的 Actions 插槽高 32。
  - 检查：21 张画板（Components 页 + goal-detail 20 张）2894 个文字节点字体合规、文字完整性 0 缺失（`check-text` 改为按字号估算单行高度，修正多行与软换行文字的误报）；与上一轮逐像素对比，只有变更历史浮层标题行变化，两张默认导出图与其余变体不变。`lint` 0 个警告；47 个对比度错误：禁用态 12、实心徽标 4（已按用户决定保留）、面包屑分隔符 18、主组件插槽占位文字 13（实例中隐藏）。`analyze` 49 种颜色全部来自变量，24 种文字样式全部在字号表内。前后对照：[阶段详情](../assets/goal-detail-review/对比_阶段详情_修改前后.png)、[变更历史浮层](../assets/goal-detail-review/对比_变更历史浮层_修改前后.png)。
- 2026-11-16 用户确认：编辑型浮层与表单弹窗的未保存内容保护采用「拦截误操作、主动关闭直接放弃」（新增变体「阶段详情浮层 编辑 有未保存修改」）；浮层与弹窗的交互行为以组件说明为规格，到实现阶段用 Playwright 验收（已记入 [自主实现规则与交付切片](22-afk-rules-and-slices.md) Comments）。用户确认本版设计并同意关闭。
- 2026-11-16 来自 [day-draft 状态变体](29-day-draft-state-variants.md) 的用户决定：「组件边界」中「表单弹窗不套用 Dialog/Confirm」有一个有限例外。弹窗的主要目的是确认一项业务操作、且只需要一个简单的选填字段时，可以在 Dialog/Confirm 中直接收集该字段，例如「拒绝这份草稿？」中选填的拒绝理由。复杂表单仍须使用独立的表单弹窗，规则不因此放宽。
- 2026-11-17 定稿后用户要求修改版面（与 [task-detail 设计](33-task-detail-design.md) 一致）：页头（面包屑、名称与状态、管理操作、元信息行）横跨主栏与右栏，去掉右内边距 14，管理操作右缘对齐右栏右缘（x 1408）；页头下方两栏顶端对齐（y 176），主栏内容位置不变，右栏下移 108。加载中、空目标变体的页头同样横跨两栏。变更历史浮层仍按「底边停在『查看全部』上方」定位（锚点 920），「查看全部」已在 1440×900 视口外，浮层按侧边浮层规则夹在视口内（底边 884）。`build.mjs` 的两栏实测加入 goal-detail（页头 x 32、宽为画板宽 − 64、在两栏之上）。评审图 [goal-detail-review](../assets/goal-detail-review/) 中的 17 张变体、`goal-detail-1366-full.png` 与 `exports/goal-detail-1440.png`、`goal-detail-1366.png` 已重新导出。定稿检查（完整重建，与提交 `2d11208` 比较）：129 张画板中 109 张逐像素一致，不一致的 20 张都是 goal-detail 页画板（局部状态汇总板不变）；其他页面的导出图逐字节不变；全量 `check-text` 文字缺失 0、字体合规；`lint-diff` 差异全部在 goal-detail 页，错误仍为 76 条；`analyze` 不变；`check-overlaps` 中没有覆盖层的画板报告数与改动前相同。
- 2026-11-17 用户确认上述 goal-detail 版面修改，定稿。

## Answer

用户于 2026-11-16 确认 `goal-detail` 复现与设计规范。产物：

1. **设计文件** `docs/design/frontend/planloom.fig`：
   - Components 页 26 个分区：颜色、字号、圆角与间距令牌说明，以及 Button、IconButton、Badge、Nav/Item、Status/Connection、Shell/TopBar、Phase/Node、Progress/Segment、Milestone/Condition、Change/Value、Field/Row、History/Item、Disclosure、Stat、Field/Input、Choice、Menu/Item、Alert、Toast、Skeleton、Dialog/Fact、Dialog/Group、Dialog/Confirm、Popover/Panel。
   - goal-detail 页：`1440×900`、`1366×768` 视口画板与 `1366 / 全高`；1440 宽整页变体 18 张（补充 A 及其待办任务展开、补充 B、已暂停、已完成与撤销入口、取消目标确认、永久删除被拒绝、空目标及其永久删除预览、变更历史浮层、阶段详情浮层及其编辑态与未保存态、目标属性展开与影响提示、加载中、服务不可用、确认执行成功）；局部状态汇总板 1 张。
2. **导出图** `docs/design/frontend/exports/goal-detail-1440.png`、`goal-detail-1366.png`；评审图在 [goal-detail-review](../assets/goal-detail-review/)。
3. **令牌** `docs/design/frontend/tokens/theme.css`（`--color-*`、`--text-*`、`--leading-*`、`--font-sans`、`--font-weight-*`、`--radius-*`、`--spacing-*`）。
4. **工具** `docs/design/frontend/tools/`：`openpencil.sh` + `font-preload.mjs`（锁定 OpenPencil 0.16.0，运行时注册 PingFang SC Regular / Medium / Semibold，三个字重均已实际导出验证）；`check-text.mjs` + `check-text.py`（每次导出后检查字体族与文字完整性）。`.fig` 当前由 [goal-detail-build](../assets/goal-detail-build/) 从零重建。

关键决定（细节见 Comments）：

- **版面尺寸**：按图片采样定为 `32 + 912 + 24 + 440 + 32`，页面标题 24px；页头横跨两栏、两栏在页头下方顶端对齐（2026-11-17 定稿后修改，见 Comments）；导航以页面中心为中心（1440 为 720，1366 为 683）。
- **颜色**：按图片采样，几种小字色略加深以满足 WCAG AA；白字实心徽标（进行中、已完成）保留效果图配色。
- **数字**：数值与日期用 PingFang SC 默认比例数字，前端不加 `tabular-nums`（ADR 0003 已补充）。
- **组件边界**：卡片、里程碑行、页头是由组件实例拼成的布局框；居中确认弹窗统一用 Dialog/Confirm，表单弹窗不套用；侧边面板统一用 Popover/Panel（无遮罩、宽 420、高度随内容），不用全高抽屉。
- **阶段节点可点击**：打开阶段详情浮层（05 Q5、Q12），偏离复现提示词 10.6 的「节点无交互」。
- **未保存内容保护**：编辑型浮层与表单弹窗有未保存修改时，点击外部与 Esc 不关闭，页脚提示「有未保存的修改」；点「取消」或关闭直接放弃，不二次确认。
- **交互验收**：动效、Esc、点击外部、焦点恢复、提交防重以组件说明为规格，在实现阶段由 Playwright 验收；OpenPencil Behaviours/Preview 未验证。
- **未实现**：HTML 导入时的字体名去引号规则未实现、未验证（本次未用 HTML 导入）。
- 2026-11-17 [设计审查优化](46-design-review-optimization.md) 批次 1 经用户复议推翻检查点 1 的白字实心徽标决定：Solid Info/Success 底色改用 `info-foreground`/`success-foreground`（白字 ≈6.0/6.2:1），4 个对比度错误消除；Soft、状态点与进度分段配色不变。导航待确认数量徽标同批统一 Warning Solid，`count` 令牌删除。
