# 07: 固定占用禁止新写入

**What to build:** 新写入（Web 新增或修改计划项、MCP `replaceDraft`）与固定占用时段重叠时直接拒绝并列出被占用的固定时段；作息变更前已存在的重叠仍报「占用固定活动」、草稿禁止发布；生活类时段仍只提示冲突。固定占用旁加 ⓘ 悬停说明。见 [spec](../spec.md)「固定占用与空时段」、讨论记录 Q18。

**Blocked by:** 05

**Status:** resolved

- [x] 新的 422 业务错误，细节列出固定时段；Web 与 MCP 渠道各一条 HTTP 快照
- [x] 已存在重叠的冲突报告与发布拦截快照；生活类时段写入仍成功并报冲突
- [x] Web 计划项表单展示拒绝原因；作息页与时间轴的固定占用 ⓘ 文案：「这段时间有固定安排（如上班），AI 规划不会在这里安排任务，也不能手动排入任务；不计入可分配时间。」
- [x] `plan-tomorrow` Skill 不排入固定占用并如实处理拒绝；契约同步


## Comments

- `DayPlanContractTest` 的 HTTP 快照验证 Web 和 MCP 写入均返回 `422/FIXED_OCCUPATION_OVERLAP`，包含固定安排的实际起止。已有重叠的草稿返回 `409/SCHEDULING_CONFLICTS_UNRESOLVED`，普通生活类重叠仍能保存并报告 `SLEEP_OR_FREE_TIME`。
- 生活类冲突在写入时作为提示保留。沿用草稿发布时校验排程冲突的规则。
- 打包 JAR 的浏览器快照验证草稿与正式计划表单显示固定占用的活动名称和时段。
- Skill 避开固定占用与未安排时段；MCP 拒绝时转述被占用时段并明确该次未保存。OpenAPI 同步 422 与 `schedulingConflicts`。
