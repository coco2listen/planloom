# 04: 目标、阶段与里程碑编辑

**What to build:** 在目标上下文中编辑目标属性、阶段与里程碑的名称和说明，安全处理保存冲突。

**Blocked by:** 02 目标详情与阶段路线。

**Status:** resolved

- [x] 目标属性可直接编辑。阶段编辑在原阶段面板内切换，完成或取消后回到同一阶段。沿用各对象现有的可写字段与业务校验。
- [x] 冲突字段并列显示当前值、来源和草稿，支持采用当前值或保留草稿后重新提交。关闭有未保存改动的表单时提供明确选择。
- [x] 保存后显示具体影响。写入结果待核实时先读回，满足重试条件时复用原请求。
- [x] Chromium Expect Test 覆盖编辑返回、同字段冲突和结果待核实。服务端现有版本、审计和幂等保证继续由相应 HTTP Expect Test 验证。

## Comments

- Chromium 先复现阶段二次弹窗、缺少离开确认、未区分读回结果和缺少提议影响提示。改动后，原阶段浮层节点在编辑、保存与放弃间保持同一身份，焦点返回编辑按钮。目标和里程碑冲突保留来源及草稿，选择后使用新的版本依据与幂等键。并发两次提交只发出一个写请求。[Chromium Expect Test](../../../web/tests/goal-edit-browser.spec.ts)
- 隔离 SQLite 中分别丢弃写入请求和提交后的响应。前者读回原版本后使用原请求体、版本及幂等键重试，后者读回字段一致后结束核实，未发出第四次 PATCH。目标保存展示服务端返回的影响数量。里程碑保存后，按重新读取的 `possiblyStale` 状态提示需重新校验的提议数量。[读回快照](../../../web/tests/expected/goal-edit-readback-browser.json) · [提议影响快照](../../../web/tests/expected/goal-edit-milestone-impact.json)
- 对照 FigCraft MCP 导出的 E1、E2、E4–E7、E15–E17、E21 核对 Chromium 截图。390 px 冲突窗口与字段区域的横向溢出均为 0，底部操作保持可见。目标长文本继续用多行控件，离开确认用共享 `DesignAlert` 覆盖草稿，里程碑的提议影响显示在保存反馈内。[目标设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/goals.figcraft) · [冲突快照](../../../web/tests/expected/goal-edit-browser.json)
- 合入 03 和 08 后，用打包 JAR 运行编辑浏览器、字段并发 HTTP、路线 HTTP、目标完成、任务编辑、提议审核和归档，共 19 条通过。Web 构建、类型检查、Vitest、`git diff --check`、ReUI `validate_usage`、审查清单及 C1–C4 均已执行。复用已有组件和动效。项目未配置 Web lint 脚本。[目标编辑 HTTP](../../../web/tests/goal-edit-http.spec.ts) · [路线编辑 HTTP](../../../web/tests/goal-edit-route-http.spec.ts)
