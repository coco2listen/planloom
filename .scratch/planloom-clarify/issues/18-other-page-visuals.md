# 18: 其他页面效果图

Type: task
Status: resolved
Blocked by: 27, 02, 03, 04, 05, 06, 07

## Question

HITL：基于核心页面与设计规范，为其余页面（含 HTML 只读快照）逐页设计并由用户确认。设计方法见 map Notes「设计方法」：agent 直接在 OpenPencil 中用 Components 设计、导出图交用户确认，视觉质量被整体否定时该页退回 ChatGPT 出图；按会话的拆分见本 ticket Answer。页面清单与画板以 [sitemap.md](../assets/sitemap.md) 为准；`day-review` 须完整覆盖已确认的复盘功能与交互状态。

## Comments

- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q10、Q11、Q19、Q20、Q22、Q26：`day-review` 只有未确认与已确认两态，按钮文案「确认今日复盘」或「确认该日复盘」，确认后显示「复盘确认后有更新」；`task-detail` 显示历次估计进度、「本身累计耗时」与「含子任务累计耗时」、任务完成确认入口；`stats` 区分计划预计时长、计划内、计划外与总实际投入，周从周一开始，标注「不完整」周期与尚未计入的未结束时段。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q3、Q7、Q8、Q12、Q14、Q15：`task-list` 可新建单个独立任务，按四态任务状态与派生的「未开始/已开始」筛选，归档项默认隐藏；`task-detail` 可改名称、类型、说明、优先级、期限、预计耗时，完成标准与执行详情在已完成后锁定，提供完成确认、撤销完成、暂停、取消、从已取消恢复、归档与永久删除（列出阻断项）；父任务确认完成时列出未完成子任务；`goal-list` 支持归档筛选。
- 来自 [目标与任务模型及可改字段](05-goal-task-model.md) Q16、Q18：`task-detail` 提供「更正历史归属」入口（业务日期区间、原目标 → 新目标，预览统计变化后确认）；依赖区标记「依赖已取消」。
- 来自 [作息、规则与复习](06-schedule-rules-review.md) Q1、Q3、Q11、Q13–Q18、Q26：`schedule` 含周模板（七天）与作息例外编辑、未配置状态与示例模板（需保存才生效）、活动标签（任务类/生活类、固定占用、纳入计划与记录开关、停用）、全局专注与休息时长、复习默认间隔分区、研究建议开关、修改生效日期与受影响预算的预览。Q5、Q26：`rules` 编辑目标集合 × 日期区间范围，显示派生「已过期」。Q11、Q25、Q29：`task-detail` 显示复习序列状态、各轮完成日期与到期日，提供「暂停复习」「恢复复习」与剩余间隔调整；过去业务日的复习计划项与关联原任务并标记为复习的计划外活动可补确认复习达标（Q24、Q28），入口所在页面在设计阶段确定。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md) Q2：`snapshot` 画板按 Q2 的闭合清单设计（页头生成时间与业务时区、可能过期提示、`planloom start` 恢复说明；每个日期分区用显式日期加星期，复盘状态用「已确认」「未确认」；自包含、无外部资源；本地可读文件的隐私提示）。Q3–Q5、Q13：`settings` 的快照区含文件路径与复制、最近成功与失败的时间及原因、手动生成、「包含备注与反馈」开关、云同步目录提示；运行配置区分开显示启动方式与运行状态，含「启动配置无法识别」与恢复入口、「运行中（非受管进程）」、切换失败状态；永久删除结果中的快照残留警告。
- 来自 [技术选型确认](13-tech-selection.md) 第一轮 Q9：`settings` 画板新增「AI 集成」区域：分别展示 Claude Code 与 Codex 的 MCP、Skill 安装状态（未安装、已安装、冲突、失败及原因），提供「一键安装全部」与按客户端安装入口；冲突时明确提示、不覆盖；说明安装包内另有可双击的 `.command` 安装脚本。
- 来自 [day-draft 设计](27-day-draft-design.md)：会话切分规则已由 day-plan 与 day-draft 两次验证——每页的默认页面一个会话、状态变体另起一个 ticket（[day-plan 状态变体](28-day-plan-state-variants.md)、[day-draft 状态变体](29-day-draft-state-variants.md)）。开始本 ticket 时先按此规则把其余页面拆成逐页 ticket。草稿差异、删除线等新组件与 `check-overlaps.mjs` 可直接复用。

## Answer

2026-11-16 用户决定（只做拆分，本会话不设计页面）：

1. 粒度：其余 11 个画板各建一个页面设计 ticket。状态变体不预先建 ticket，由各页面设计 ticket 在默认页面确认后决定是在本 ticket 内完成，还是另起 ticket（做法同 [day-plan 设计](26-day-plan-design.md) → [day-plan 状态变体](28-day-plan-state-variants.md)）。理由：变体清单要等默认页面定版后才能写准；小页面可能一个会话就能完成。
2. 串行：所有页面都修改同一个 `build.mjs`，并从零重建同一个 `planloom.fig`，并行会互相覆盖，逐像素回查的基线也会漂移。因此用 `Blocked by` 串成一条链；另起的状态变体 ticket 插在所属页面之后，即下一个页面 ticket 与 [跨页一致性收口](19-full-replica.md) 的 `Blocked by` 加上它。
3. 顺序按组件复用排列，复用多的页面在前，引入新组件族（列表筛选、图表）的页面在后：
   1. [day-review 设计](31-day-review-design.md)：复用 day-plan；负责决定 06 Q24 计划外活动复习达标的入口。
   2. [day-versions 设计](32-day-versions-design.md)：复用 day-draft 差异标记；负责决定与 Popover/Panel 规范的统一方式。
   3. [task-detail 设计](33-task-detail-design.md)：复用 goal-detail；负责决定从日计划跳转与返回的方式。
   4. [task-list 设计](34-task-list-design.md)：引入列表与筛选组件。
   5. [goal-list 设计](35-goal-list-design.md)。
   6. [schedule 设计](36-schedule-design.md)：负责决定自定义活动标签的颜色分配。
   7. [rules 设计](37-rules-design.md)。
   8. [stats 设计](38-stats-design.md)：引入图表组件。
   9. [settings 设计](39-settings-design.md)。
   10. [setup 设计](40-setup-design.md)。
   11. [snapshot 设计](41-snapshot-design.md)：复用日计划与复盘的内容表达，放在最后。
4. 本 ticket 的 Comments 已按页面分发到上述 ticket；另补充了 02 Q14（goal-list 与 rules 的待确认提议标记）、04 Q14（day-review 的未结束计时提醒）与 13 第四轮 Q29（settings 不得把 Claude Code 显示为「已验收」）。
5. [全部页面复现与验收](19-full-replica.md) 收窄为「跨页一致性收口」：统一 day-plan 页面级令牌与共享令牌、审查 Components 页、核对全局元素与各页两种宽度的画板；`Blocked by` 全部页面设计 ticket。[契约对账与冻结](20-contract-freeze.md) 仍 `Blocked by` 19。
