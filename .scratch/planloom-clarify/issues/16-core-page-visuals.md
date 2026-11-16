# 16: 核心页面效果图

Type: task
Status: resolved
Blocked by: 01, 02, 03, 04, 05, 06, 24

## Question

HITL：为先行页面 `goal-detail` 写 ChatGPT 提示词（docs/design/frontend/prompts/goal-detail.md），由用户出图并存为 docs/design/frontend/reference/goal-detail-vN.png，反复调整至用户确认视觉方向。`day-plan`、`day-draft` 不再经 ChatGPT 出图，改由 [day-plan 设计](26-day-plan-design.md) 与 [day-draft 设计](27-day-draft-design.md) 在 OpenPencil 中直接设计；本 ticket Comments 中与它们相关的设计输入由这两个 ticket 引用。页面结构、路由、职责与主导航已由 [页面清单与页面关系](01-page-inventory.md) 确定（见 [sitemap.md](../assets/sitemap.md)），本 ticket 不重新讨论。

设计输入（来源为页面清单 ticket）：视觉方向浅色、低饱和、紧凑，优先保证信息层级、对齐和日常操作效率；`day-plan` 在 1440×900 下首屏尽量完整展示 5 个计划项，属优化目标，不得以字号过小、严重压缩内容或损害可读性为代价。仓库当前没有可复用的 FIG 文件或设计规范。

阻塞范围：各阻塞 ticket 只需先解决直接影响三个核心页面布局、内容、操作入口、状态显示及反馈的事项；底层机制可并行。「作息、规则与复习」只需先明确复习内容在日计划中的表现方式、作息时段是否显示及相关交互；组件库与 UI 相关选型由 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md) 决定，本 ticket 不等待其余技术选型。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md)：已定的页面状态包括字段旁同字段冲突二选一（Q3，`day-plan`、`day-draft`）、复习计划项的达标确认控件（Q4，`day-plan`）、AI 取舍理由只读展示（Q5，`day-draft`）、目标与里程碑的暂停/恢复/取消入口及待确认变更审核区（Q11、Q12、Q14，`goal-detail`）。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q4、Q6、Q8、Q10、Q12、Q13、Q15：`day-plan` 的无正式计划空状态、草稿入口、排程冲突提示、过去业务日计划层只读、时间轴按实际日界展示；`day-draft` 的与上一修订差异切换（与排程冲突报告区分）、有排程冲突时禁止发布、拒绝（理由选填）与过期草稿只读状态。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q1、Q2、Q4、Q5、Q9、Q14、Q21–Q23：`day-plan` 的四态执行状态、「已到计划时间」提示（不自动改状态）、计时器与「停止并开始」、人工补录时段、「未记录耗时」、「有未结束的计时」提醒、计划项完成时的任务完成确认提示、快捷反馈（「时间不够」与「时间太长」互斥）与估计进度、执行位置、问题、处置意愿、计划外活动分区（无正式计划时也显示）、未来日期只允许备注。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q1、Q4–Q6、Q10–Q14：`goal-detail` 显示阶段路线（可多个进行中、并行分支）、里程碑（可不归入阶段）、逐条成果条件与成果证明（「n/m 条已有证明」、证明已失效、证明在达成后有修改）、目标与里程碑的状态操作及完成/达成确认与撤销、可直接编辑的目标属性（修改截止日期、优先级、完成标准后提示受影响对象）、阶段与里程碑只可改名称与说明；`day-plan` 正式计划可改时段、新增单个计划项、删除无执行事实的计划项，备注为执行层；`day-draft` 可增删计划项并修改时段、关联任务或活动标签。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q17、Q19、Q20：`goal-detail` 的目标完成确认列出未达成里程碑、进行中阶段与待办任务；已暂停目标仍可记录证明、确认里程碑达成，但阶段切换不可确认；已取消目标下级只读；取消阶段的确认展示对后继阶段的影响；目标删除预览列出删除范围与转为独立任务的任务。
- 来自 [作息、规则与复习](06-schedule-rules-review.md) Q12、Q16、Q23、Q31：`day-plan` 时间轴底层显示只读作息标签色带与固定占用标识（低饱和，不干扰计划项），提供「编辑当日作息例外」跳转 `/schedule?date=<date>`；复习计划项显示「复习·第 N 轮」与原任务名、可展开锁定范围与完成标准，执行状态与「确认复习达标」并列独立，同轮多个计划项只需确认一次；生活计划项可选记录、未开始不显示为未完成；作息未配置时不显示色带，显示提示与配置入口。Q22：`day-draft` 的冲突报告含「不可排程」，未解决禁止发布；`day-plan` 对不可排程计划项只显示警告。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md) Q8：全局连接状态分「已连接」「服务不可用」「服务异常」三态；断连后禁用提交、保留已加载数据并注明可能已过期；保存结果分「保存失败」与「结果待核实」，均由用户手动重试，恢复连接后重新读取数据。三个核心页面都需要这些状态变体。
- 来自 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md) Q3–Q5、Q9–Q12：只做浅色主题；图标为 Lucide 风格线性图标；字体为 macOS PingFang SC 风格；`day-plan` 主体为按开始时刻排序的计划项列表，旁边为只读比例缩略时间轴（作息色带、固定占用、计划项分布、当前时刻，点击定位列表条目，跨午夜计划项为一个完整条目），不做拖拽或拉伸，时段在计划项编辑表单中修改；日期选择为中文、周一开始的日历弹层，支持单日与日期区间。组件按 shadcn/ui（Radix）可实现的形态设计。
- 2026-11-15 提示词 v1 已写入 `day-plan`、`day-draft`（已删除，见下条）、[goal-detail](../../../docs/design/frontend/prompts/goal-detail.md)：三份共用逐字相同的外壳与视觉规范；每份含主图提示词、主图确认后使用的补充提示词（命名待定）与状态覆盖清单，未进主图的状态交由 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) 作为变体补齐。待用户出图并确认。
- 2026-11-15 按用户决定，设计产物根目录由 `design/` 改为 `docs/design/frontend/`（`prompts/`、`reference/`、`planloom.fig`、`tokens/`）；map Notes、sitemap、相关 ticket、ADR 0003 与 `code-structure.md` 中的路径已同步。
- 2026-11-15 按用户同意的拆分调整：本 ticket 收窄为先行页面 `goal-detail` 的 ChatGPT 效果图，只需主图；其补充提示词 A、B 改为仅在退回 ChatGPT 时使用，对应状态由 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) 用组件搭建。`day-plan`、`day-draft` 改为在 OpenPencil 中直接设计（[day-plan 设计](26-day-plan-design.md)、[day-draft 设计](27-day-draft-design.md)），理由：Components 页已是视觉验收标准（ADR 0003），令牌建立后 ChatGPT 图只是要再复现一次的有损中间稿，且两页的布局与内容已在提示词文件中写定。
- 2026-11-15 按用户要求删除 `day-plan`、`day-draft` 的提示词文件（两页改在 OpenPencil 中直接设计）；原文保留在提交 `be43f6d`，[day-plan 设计](26-day-plan-design.md)、[day-draft 设计](27-day-draft-design.md) 以 `git show` 引用作参考。

## Answer

用户确认 [goal-detail-v1.png](../../../docs/design/frontend/reference/goal-detail-v1.png)（1586×992，16:10）为 `goal-detail` 的视觉方向，裁定「一切按图片为基准」：图片与提示词不一致处一律以图片为准。由此确定：

1. **主导航改为顶部居中胶囊导航**，取代 [页面清单与页面关系](01-page-inventory.md) 的「固定左侧主导航」，适用全部 Web 页面（`/setup` 仍不显示主导航）：左侧品牌「Planloom」；居中六项「日计划」「目标」「任务」「作息」「规则与决策」「统计」，「目标」「规则与决策」带待确认数量徽标；右侧连接状态与「设置」。已同步 [sitemap.md](../assets/sitemap.md) 与 `docs/engineering/code-structure.md`。
2. **待确认变更卡片只占左侧主栏**，位于页头下方；右栏从顶部依次为「进度」「目标属性」「变更历史」；左栏在待确认变更之后依次为「阶段路线」「里程碑」。
3. **目标属性默认显示说明、期望成果、完成标准三项**，「查看全部属性」展开为全部七项；**变更历史默认显示最近两条**，「查看全部」打开右侧抽屉列出全部记录。
4. **进度用分段图形与计数表达**：阶段四段、里程碑三段、关联任务 15 个单元，以及累计投入与本月投入；不显示目标整体完成百分比（`ideas.md` F15）。
5. **成果证明缺失时「确认达成」禁用并提示缺失条数**（提示词中标为 Unconfirmed 的解读，随图片确认）。
6. **视觉语言**：暖白背景、白色卡片、细边框、低饱和多色阶段配色、青绿主色、Lucide 线性图标；具体色值与尺寸由 [goal-detail 复现提示词](../../../docs/design/frontend/prompts/goal-detail-replica.md) 给出（用户在出图对话中生成），在 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) 中以图片采样核对后固化为令牌。

复现提示词第 1 节「待确认变更跨两栏」的裁定与图片冲突，按本条第 2 项作废。
