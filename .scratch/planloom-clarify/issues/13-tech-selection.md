# 13: 技术选型确认

Type: grilling
Status: open
Blocked by: 01, 08, 09, 10, 11, 12, 23, 24

## Question

基于五张检索 ticket 的结论，逐项确认后端、数据库、迁移、契约工具链、前端配套库（路由、请求、表单、日期、图表）、MCP 语言与传输、测试与本地运行方案，每项一篇 ADR。组件库、样式与主题方案、日计划时间轴方案已拆到 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md)，本 ticket 在其结论基础上确认配套库的兼容性。

## Comments

- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q14：业务日期与时间区间由服务端按 `java.time` 规则计算，前端只显示结果；前端日期库的选型与用法须与此一致，见 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md)。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md) Q5、Q6、Q10、Q12–Q14：本地运行用 LaunchAgent，不配置 `KeepAlive`（本机 `man launchd.plist`：`KeepAlive` 隐含 `RunAtLoad`），只按 `RunAtLoad` 区分「手动启动」与「登录后自动启动」，默认手动；启动方式的真相来源是系统中的实际配置，须能识别「配置无法识别」与「非受管进程」；`planloom` CLI 在服务停止时须可独立运行，进程身份依据须能防 PID 重用；只监听 `127.0.0.1`，CLI、Spring Boot 与 MCP 共用同一份本地配置（含端口），端口被占用时报错；Host 校验、按请求类别区分的 Origin/`Sec-Fetch-Site`/CSRF 过滤、MCP 本机访问令牌（`0600`）的生成与轮换、最小化健康检查端点。Q3、Q11：快照的原子替换须核实 APFS 能力；生成须串行化或可合并，并保证旧数据不覆盖新数据；正常停止前生成快照。
- 来自 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md)：已定 shadcn/ui（Radix）+ Tailwind v4、`lucide-react`、shadcn Calendar（`react-day-picker` 10，依赖 date-fns 4 与 `@date-fns/tz`）；全局日期库仍由本 ticket 决定，须确认路由、请求、表单、日期、图表等配套库与上述选型兼容。
