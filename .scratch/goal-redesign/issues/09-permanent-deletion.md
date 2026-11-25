# 09: 永久删除与结果落点

**What to build:** 永久删除目标、阶段或里程碑前核对范围，完成后直接在相应列表或详情看到结果。

**Blocked by:** 01 目标列表与筛选、02 目标详情与阶段路线、06 暂停、恢复、取消与影响预览。

**Status:** resolved

- [x] 区分阻断、将删除及继续保留的对象，明确共享任务的剩余归属和转为独立任务的情形。名称匹配按需展开，保留其有限匹配含义。
- [x] 永久删除必须明确确认并绑定有效预览。过期需重新核对，失败或结果待核实时按实际状态反馈。
- [x] 删除目标成功后直接返回原列表，恢复查询并反馈结果。删除阶段或里程碑成功后留在目标详情，更新路线、进度和变更历史。
- [x] Chromium Expect Test 核对阻断、共享任务和删除落点。真实 SQLite HTTP Expect Test 核对删除后保留范围与 Web 专属权限。

## 验证

- Chromium 核对阶段阻断、目标阻断后的可用操作、共享任务的保留归属、转为独立任务与名称匹配展开。真实 SQLite HTTP 核对两项目标归属保留、独立任务、删后历史和字段清理，以及归属变化后的旧依据拒绝。现有渠道矩阵覆盖目标、阶段、里程碑的预览与执行，MCP 令牌均遭拒绝。[API 覆盖](../../planloom-clarify/assets/api-coverage/goal-redesign-09-permanent-deletion.md)
- Chromium 核对预览过期后主动刷新并再次确认，服务明确失败时保留对象。成功响应丢失后先读回，再以原版本、预览依据和幂等键重放。另一窗口先删除时按失败反馈留在详情。删除目标后返回原列表，搜索、筛选和 120 px 滚动位置恢复。删除阶段和里程碑后留在详情，路线更新，里程碑进度由 0 / 2 更新至 0 / 1，变更历史使用删除占位名称。[浏览器快照](../../../web/tests/expected/goal-deletion-browser.json) [恢复快照](../../../web/tests/expected/goal-deletion-recovery-browser.json) [列表和任务快照](../../../web/tests/expected/permanent-goal-task-browser.json)
- 已对照当前 Goals X1、X2、X3、X5、X6、X7、X9、X10、X11、X13、X14 查看 Chromium 截图。1440×900、1366×768 下页面和弹窗的横向溢出为 0 px，390 px 宽下测得的溢出也为 0 px。复用已安装的 AlertDialog、Skeleton 和 GoalImpactRow，无新增依赖和自定义动效。
- 合入 01–08 后，相关打包 Chromium/HTTP 回归 32 条通过。Maven verify 的 72 条、Web 构建与类型检查、Vitest、ReUI C1–C4、ReUI MCP 检查及 `git diff --check` 均通过。项目未配置独立 Web lint。
- 旧版任务弹窗的可选正式画板像素门禁在集成基线 `d3401f60` 即失败，两种桌面尺寸实测 520×268 px，既有期望为 520×284 px。保留任务像素判定，默认任务交互和横向溢出回归通过。
