# 07: HTML 快照与本地服务

Type: grilling
Status: open
Blocked by: None

## Question

HTML 只读快照的触发节点（原文用「等」，L2523）、粒度（每日一份还是整体一份）、保存位置与配置入口、可配置的内容项（疑点 16）；本地服务的启动方式、开机自启（macOS launchd）以及服务状态检查的机制（F03、疑点 17）。

页面层面已由 [页面清单与页面关系](01-page-inventory.md) 确定，本 ticket 不再决定：不建服务状态页，不建 macOS 原生菜单栏应用；Web 运行期间显示连接状态，断连后停止提交并反馈；服务停止后通过 HTML 只读快照查看，快照归为离线静态产物（画板 `snapshot`），不是 Spring Boot 路由；快照相关入口放在设置页 `/settings`。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q14：HTML 只读快照不包含待确认变更。
- 来自 [执行记录与复盘口径](04-execution-and-review.md) Q7：执行记录永久删除后，应用管理的 HTML 快照含已删除数据时须按 F87 机制及时更新；不保证删除用户自行复制或导出的快照。
