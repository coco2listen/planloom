# 06: 暂停、恢复、取消与影响预览

**What to build:** 暂停、恢复或取消目标和里程碑前核对具体影响，取消时可以逐条辨认将失效的待确认变更。

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] 在现有目标及里程碑操作入口展示后果、数量和可展开明细，区分任务可排程性、对象只读、共享任务和将失效的待确认变更。影响行可供完成与删除复用。
- [x] 评审 OpenAPI 的影响预览差异并记录设计覆盖。后端提供含稳定标识、变更类型及目标引用的类型化失效明细，兼容已有 Web 和 MCP 消费者。
- [x] 同一对象的多条待确认变更按各自标识、类型展示。执行继续核对对象版本与预览依据，过期时要求重新核对。
- [x] 用真实 SQLite 的 HTTP Expect Test 核对明细、过期和权限。用 Chromium Expect Test 核对展开、确认和对象反馈。

## 验证记录

OpenAPI 在实现前复审通过，覆盖对照及红绿记录见[生命周期影响覆盖](../../planloom-clarify/assets/api-coverage/goal-redesign-06-lifecycle-impact.md)。

真实 SQLite 的 5 个 HTTP 用例与 1 个 Chromium 用例均通过。两个桌面视口中，页面和弹窗横向溢出均为 0 px。相同主目标引用的多条明细由 Chromium 兼容载荷核对，通过提议标识分别保留。SQLite 用例验证了同一目标下多个主目标各有提议时的实际失效范围，沿用每个主目标最多一条待确认变更的规则。
