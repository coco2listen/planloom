# 39: settings 设计

Type: task
Status: open
Blocked by: 38

## Question

HITL：设计 `settings`（`/settings`），按 map Notes「页面设计 ticket」执行。本页状态多，状态变体预计需要另起 ticket。

构建与检查（用户决定，适用于本 ticket 全程；工具见 [构建与检查提速](43-build-speedup.md)）：

1. 迭代时不从零重建 `planloom.fig`：用 `build.mjs --pages <本页>`（覆盖层加宿主页）把 Components 与本页构建到草稿目录的临时文件，评审图从临时文件导出；`check-text`、`check-overlaps` 只跑改动过的画板。
2. 改动波及共享模块（`components.mjs`、`page.mjs`、`day-plan.mjs` 等）时，迭代构建加入受影响的页面，一并回查这些页面的已确认画板。
3. 定稿前只做一次完整重建并写入 `docs/design/frontend/planloom.fig`：已确认画板的生成 JSX 与 RGBA 逐像素回查、`exports/` 默认导出图回查，全量 `check-text`、`lint`（与基线逐项比对）、`analyze`，以及本页 `check-overlaps`。

设计依据：

1. 页面职责：[sitemap.md](../assets/sitemap.md) 的 `settings` 行。
2. 业务日界与业务时区：[日计划生命周期](03-daily-plan-lifecycle.md) Q1、Q2、Q11、Q15，修改只对未来生效，修改前预览影响与生效日期（[ADR 0001](../../../docs/adr/0001-business-day-boundary.md)）。
3. 快照区：[HTML 快照与本地服务](07-snapshot-and-service.md) Q2–Q4、Q11，显示文件路径并可复制，显示最近一次成功与失败的时间及原因，提供手动生成、「包含备注与反馈」开关与云同步目录提示；永久删除结果中的快照残留警告。
4. 运行配置区：07 Q5、Q6、Q13，启动方式与运行状态分开显示，包含「启动配置无法识别」及恢复入口、「运行中（非受管进程）」、切换失败等状态。
5. AI 集成区：[技术选型确认](13-tech-selection.md) 第一轮 Q9，分别展示 Claude Code 与 Codex 的 MCP、Skill 安装状态（未安装、已安装、冲突、失败及原因），提供「一键安装全部」与按客户端安装入口；冲突时明确提示且不覆盖；说明安装包内另有可双击的 `.command` 安装脚本。第四轮 Q29：Claude Code 的兼容性为 Unverified，不得显示为「已验收」。
6. 规划空间信息：13 第一轮 Q4 中的规划空间与应用目录约定。
