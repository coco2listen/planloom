# 22: 自主实现规则与交付切片

Type: grilling
Status: open
Blocked by: 20, 21

## Question

确定 AFK 规则：契约缺陷上报流程（ticket 标 needs-triage、继续其他 frontier、不改契约与后端逻辑）、截图比对容差、两个视口的横向溢出断言；划定交付切片（初案 S1 核心闭环、S2 目标与任务、S3 复盘与统计、S4 MCP 与 Skill、S5 可靠性/快照/本地服务与全局验收），以及各切片的测试 seam 初案。

## Comments

- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q16：必测 seam 为业务日期计算、配置切换、发布事务与版本并发，用例清单见该 ticket 的 Q16。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q15、Q16、Q19、Q20、Q7：必测 seam 增加执行时段重叠与并发计时、跨业务日归属、统计去重与层级汇总、作废与永久删除后的统计及历史一致性。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md)：S5 范围包括单文件快照（Q1–Q4）、10 项触发（Q11）、`planloom start`/`stop`/`status` 与退出码（Q12）、启动方式切换（Q5、Q13）、Web 三态连接状态（Q8）、Host/Origin/CSRF 与 MCP 令牌（Q10、Q14）；必测 seam 候选：快照转义与内容闭合、永久删除与关闭备注后的残留处理、并发生成不倒退、Web 专属操作拒绝 MCP 令牌、跨站请求被拒。
- 来自 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md) Q8、Q12：须决定 `design/tokens/theme.css` 与 `design/planloom.fig` 的生成一致性自动校验；设计 PNG 与 Web 截图使用同一字体族（PingFang SC）和已验证字重，pixelmatch 固定截图尺寸、DPR、测试系统与浏览器环境，容差按实测标定，不要求不同渲染引擎逐像素相同。
