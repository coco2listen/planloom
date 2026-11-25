# 03: 目标详情平铺全部关联任务

**What to build:** 用户在目标详情直接查看该目标下全部当前关联任务、归属和状态，也可以进入任务详情。

**Blocked by:** None (can start immediately).

**Status:** resolved

- [x] 以同一目标对照任务页、按目标过滤的任务读取结果和目标详情进度，记录导致明细缺失的前端、查询或归属证据，修复已证实的缺口。
- [x] 无阶段与里程碑、仅有其中之一及混合归属均可查看任务。列表每项任务一行，阶段与里程碑作为归属信息呈现。
- [x] 包含当前归属的子任务、共享任务、已取消和已归档任务。同一目标内按任务 ID 去重，任务状态与任务页一致，任务名可打开任务详情。
- [x] 任务进度沿用现有聚合口径，已取消任务不计入分母，已归档的已完成任务仍计入。改变任务状态或归属后，明细和进度能刷新到同一事实。
- [x] 使用现有 FigCraft 设计与 ReUI 组件。真实 Chromium 验证列表数据、加载、有操作的空状态、明细出错后重试、详情跳转和移动端无横向溢出。

原始需求 11。 [规格](../spec.md)

## Comments

2026-11-25 验收记录。使用实际打包服务、隔离规划空间和 Chromium。[可复跑用例](../../../web/tests/goal-tasks-browser.spec.ts) 通过正式 HTTP 写入准备数据，读取对照使用正式任务列表和目标详情接口。

1. 通过。修复前，按目标过滤的任务页与 `GET /api/tasks?goalIds=…&status=ALL&includeArchived=true` 都得到相同的 6 项，进度为 1／5，Chromium 在目标详情找不到关联任务区。已补详情页的 API 读取和列表。[来源快照](../../../web/tests/expected/goal-tasks-source.json)
2. 通过。分别打开无路线、仅阶段、仅里程碑和混合路线的目标，任务均按行展示，现有阶段和里程碑显示在对应任务下。[明细快照](../../../web/tests/expected/goal-tasks-detail.json)
3. 通过。共享任务与继承其归属的子任务在双方目标分别各出现一次，显示该目标对应的路径。主目标中的任务 ID 集合与任务页和 API 一致，含取消任务和归档完成任务。点击共享任务名称打开同 ID 的任务详情。[明细快照](../../../web/tests/expected/goal-tasks-detail.json)
4. 通过。6 条可见任务的初始进度为 1／5。取消一项、移除共享根任务的该目标归属并加入一项后，刷新可见明细，原共享根任务及其子任务离开列表，进度与 API 同为 1／3。[明细快照](../../../web/tests/expected/goal-tasks-detail.json)
5. 通过。Chromium 延迟任务请求后读到骨架，注入 HTTP 503 时保留目标标题和路线，重试回到真实空状态，空状态入口打开按同一目标筛选的任务页。390 px 视口中长任务名换行，横向溢出为 0 px。用项目级 FigCraft MCP 更新并截图核对 D1、D13、D21、D31–D33，更新设计索引及现有 D1 PNG。首次追加导出时控制端拒绝连接，唯一控制实例恢复后重新打开票 03 的已保存设计并成功导出六张画板。D1 导出与旧 PNG 在上方 740 px 的像素差为 0。[状态快照](../../../web/tests/expected/goal-tasks-states.json) [目标设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/goals.figcraft)

### 评审复验（2026-11-25）

真实 Chromium 通过目标详情的正常入口分别保存阶段和里程碑名称。旧包的任务归属仍显示旧名，修复包在同一页面显示两个新名称。平铺联验快照用稳定别名分别记录目标详情、任务页和 HTTP 返回的同一批六个任务，窄屏记录 `documentElement.scrollWidth - documentElement.clientWidth` 为 0 px。任务行保留一个 ReUI 状态 Badge，归档为辅助文字，阶段和里程碑间用装饰圆点。FigCraft MCP 更新 D1、D33，并重新导出 D1，D1 上方 740 px 的像素与前一版完全相同。ReUI C1–C4、MCP 审计清单与 Web 类型检查已执行。MCP 确认 Badge 的 `variant` 属性，四个变体值按已安装的 Radix Badge 源码核对。项目未配置独立 Web lint。

[重命名快照](../../../web/tests/expected/goal-tasks-rename.json) · [任务集合与溢出快照](../../../web/tests/expected/goal-tasks-detail.json) · [目标设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/goals.figcraft)
