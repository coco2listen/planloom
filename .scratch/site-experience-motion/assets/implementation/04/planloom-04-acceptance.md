# 工单 04 验收

实施分支 `coco8talk/site-experience-04`。验证的 HEAD 为 `f7705cd2`，包含当时集成分支的 `383957af`。实现提交为 `cbf1e28b`、`335a9310`、`2b630ae9`、`b35cee52`、`69302477`、`b77fc9e2`。

| 覆盖 | 可观察结果 | 版本化快照 |
| --- | --- | --- |
| SH01 | 新空间根地址进入欢迎，无主导航。旧 `/setup` 定位设置的数据区。旧已完成空间根地址和品牌进入当前业务日期，重新开 `/welcome` 进入目标。浏览器后退和前进恢复对应落点，降级时后退到业务路径转到数据区并显示数据库异常。 | `web/tests/expected/shell-entry-history.json` |
| SH02 | 日计划、草稿、复盘、规则与决策、统计在 8 个指定宽度上 40 项根溢出均为 0。390 与 1440 px 的 Tab 顺序、可见焦点与当前页符合快照。360 px 以 Chromium 触点仿真开日期浮层，组合长规则、12 条待确认和断线，再恢复并触点进入规则页。 | `web/tests/expected/shell-narrow-root-overflow.json`、`shell-navigation-tab-order.json`、`shell-touch-badges-offline.json` |
| SH03 | 直接访问服务未知前缀返回 404 Problem。已转交 SPA 的未知路径可键盘返程。格式有效但不存在的日历日期在三个日工作区聚焦错误标题，可用 Tab 与 Enter 返回当前业务日期，直接 API 仍为 400 Problem。未来复盘转该日的日计划，缺失目标原有重读和返回仍可用。 | `web/tests/expected/shell-error-return.json`、`shell-invalid-business-date.json`、`goal-detail-not-found.json` |
| WE01 | 实际隔离安装器写入 Codex MCP 与 Claude Code Skill 的拆装场景，页面读回后保持 3/4。补齐同一客户端后焦点留在对应作息入口。待信任不通过，信任后 4/4。旧跳过标记和完成日期经既有迁移测试保留，并可继续进入。读回使用真实服务器响应，浏览器以可见性事件与页面时钟控制触发。 | `web/tests/expected/welcome-live-readback.json`、`welcome-progression.json`、`welcome-settings-completion.json`、`shell-entry-history.json` |
| WE02 | 无基础模板时提供作息入口。实际保存和后台读回后，当前主操作焦点接续至开始规划，Enter 提交成功；375 px 下从作息面包屑返回也能直接开始。设置完成时若作息已配置可直接进入目标，作息读取一次 503 时可重试。 | `web/tests/expected/welcome-live-readback.json`、`welcome-progression.json`、`welcome-settings-completion.json` |

隔离 Playwright 按 ADR 0010 启动打包 JAR、独立 SQLite、环回端口和独立规划空间。隔离安装器写入实际项目配置，客户端可执行探测使用夹具。独立 V4 数据库迁移由既有 `PlanningSpaceStartupTest` 验证。

待验由 13 或 11 负责的物理触屏、VoiceOver、真实 Claude Code/Codex 客户端与正式发行环境。未开展 PR 或正式发行。

## 执行结果

- HEAD `f7705cd2` 的 Web 构建、TypeScript 检查与 JAR 打包通过。打包 JAR SHA-256 为 `1358be24fc996696f4df8529297e08fbe7a1f0c82cf647599f83a64fcde31488`。合入 01 后以禁止更新快照的方式复跑壳、欢迎与打包冒烟，共 13 项通过，38.6 秒。结果见 `/tmp/planloom-04-integrated-playwright.json`。
- 前一集成点 `cc2b778b` 的 Chromium 20 项全部通过，包含设置、统计和缺失目标的相关回归。结果见 `/tmp/planloom-04-final-playwright.json`。首次引导契约 4 项和规划空间启动 14 项均通过。
