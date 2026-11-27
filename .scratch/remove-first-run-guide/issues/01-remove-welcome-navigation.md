# 01: 直接进入业务页，移除欢迎页面与引导导航

Status: resolved
Blocked by: None (can start immediately).

## 当前结论

已在候选 `6f776f36` 通过五项验收。实现 `e0beeaa1` 由 `966ac750` 合入，与工单 02 同一候选交付。 [全量验证与评估结论](02-retire-welcome-api-and-state.md#验收证据)

## What to build

规划空间核验通过后，每次打开首页都沿用 `/` → `/day` → 当前业务日期。业务链接直达和刷新按当前 URL 打开对应页面。用户通过全局主导航和设置入口使用现有功能。删除 `/welcome`、跳往引导、设置和作息页的返回引导入口、引导进度及完成后的跳转。 [规格](../spec.md) · [ADR 0018](../../../docs/adr/0018-remove-first-run-guide.md)

## Acceptance criteria

- [x] 从空规划空间的打包版首页进入当前业务日期。新建、升级和日常打开共用现有首页路径。未配置作息、未安装 MCP 和 Skill 时仍能查看业务页。日计划显示现有的作息提示，排程和草稿发布按现有业务条件开放。
- [x] 新浏览器会话直接打开业务链接并刷新，URL 和页面保持对应。全局主导航可切换各业务页，设置入口和页面内的业务链接可用。
- [x] 设置和作息页可直接操作，引导状态、返回入口和完成动作已移除。打包版直达 `/welcome` 返回 HTTP `404`，前端未匹配路由沿用现有恢复页。
- [x] 规划空间核验依赖服务健康状态、当前 PID 和数据库路径。断连时已有页面可按现有规则只读，重启同一规划空间后可恢复。换库期间旧页面的写入被拦截，数据库降级时可从 `/settings?category=data` 恢复。
- [x] 受影响的打包版冒烟、业务流程和规划空间恢复用例通过。Web 页面和浏览器夹具已解除对引导接口及完成字段的依赖。用 Expect Test 检查相关的可观察结果，涉及窄屏布局时横向溢出快照为 `0`。当前前端设计索引反映上述入口。

## 验收证据

| 验收项 | 结果 |
| --- | --- |
| 首页、初始业务日期和作息限制 | 通过。空规划空间从 `/` 打开 `/day/2026-11-19`，出现原作息提示并链接到 `/schedule`。无 MCP 和 Skill 时仍能使用 Web。未配置作息时可向草稿加入两项任务，发布继续受限。使用打包 V8 JAR 写入的旧库实测升级到本候选，上海时间 22 日 01:00 仍按原 04:00 日界打开 `/day/2026-11-21`。 [空库首页](../../../web/tests/expected/packaged-empty-home.json) · [无作息草稿](../../../web/tests/expected/draft-task-unconfigured.json) · [旧库首页](../../../web/tests/expected/goal-soft-deletion-history-browser.json) |
| 业务直达、刷新和主导航 | 通过。Chromium 新会话直达历史日计划、作息、设置、目标、任务、规则与决策和统计，逐页刷新并由主导航切换。业务链接、设置和日计划返程按原路由打开。 [导航快照](../../../web/tests/expected/packaged-navigation.txt) · [业务链接](../../../web/tests/expected/formal-task-navigation.json) |
| 设置、作息和旧入口 | 通过。设置四区块可用，无引导动作，业务日期保存返回 200 并读回 06:00。作息以空库直达并真实保存。旧 `/welcome` 返回 HTTP 404，转交前端的未知路径显示现有恢复页。 [设置写入](../../../web/tests/expected/settings-workspace-admission.json) · [作息保存](../../../web/tests/expected/schedule-uncertain-save-trim.json) · [路由恢复](../../../web/tests/shell-narrow-layout.spec.ts) |
| 规划空间保护 | 通过。路径回执挂起时业务日期请求为 0，主导航隐藏，收到当前 PID 的可用路径后放行。断连只读并保留同库编辑，原库重启后恢复。换库时旧读写被拦截。冷启动降级进入 `/settings?category=data`，真正在隔离库安排更换，测试夹具替换进程后同一设置页可进入新库。 [同库恢复](../../../web/tests/expected/workspace-evidence-recovery.json) · [跨库写入](../../../web/tests/expected/new-workspace-stale-health.json) · [降级恢复](../../../web/tests/expected/workspace-degraded-recovery.json) |
| 浏览器回归、夹具和设计索引 | 通过。最终候选的 Chromium 打包冒烟 5 项、常规回归 314 项和严格视觉 1 项通过。Core Loop 从首页进入，发布生活计划并读回十分钟执行。相关窄屏根横向溢出快照为 0。业务夹具已移除引导依赖。 [Core Loop](../../../web/tests/expected/core-loop.json) · [前端设计索引](../../../docs/design/frontend/README.md) |

## Comments

- 基点 `5f1103a8` 的打包版空库首页 HTTP 200 后落到 `/welcome`。隔离红测还观察到规划空间路径未核实时设置已发出业务日读取并允许点击修改。候选按初始业务日期进入日计划，设置等到当前路径核实后才开放。
