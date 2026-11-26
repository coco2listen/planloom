# 设置改版：规划空间更换位置对账

依据[已确认规格](../../../settings-redesign/spec.md)「数据」、[第 6 轮评审](../../../settings-redesign/issues/02-user-review-and-confirm-design.md)、[ADR 0015](../../../../docs/adr/0015-planning-space-auto-provisioning.md)和[接口设计](../../../../docs/contracts/openapi.yaml)。已在 FigCraft 检查[设置设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/settings.figcraft)的 D1、D3–D6、R1–R2、R4–R8。

| 画板 | Operation | 接口覆盖 |
| --- | --- | --- |
| D1、D3 | `getPlanningSpace` | `location` 包含显示位置与可复制的完整位置，`database`、`appDirectory`、`logDirectory` 提供本地路径，`cloudSync` 标记云同步目录。 |
| D4 | `getPlanningSpace` | `backupPath` 表示升级失败留下的可用临时备份，`residualPath` 可表示升级清理残留，也可能是搬迁暂存或旧目录清理残留。 |
| D5 | `getPlanningSpace` | `relocationFailureTargetPath` 记录失败目标的完整路径。搬迁回滚后保留 `relocationFailure` 与该路径，`pendingRelocation` 已清空。较早保存的失败记录可以缺失目标路径。 |
| D6、R8 | `getPlanningSpace`、`schedulePlanningSpaceRelocation` | 数据库不可用时保留数据库位置和错误原因，允许 `NEW`，禁止 `MOVE` 或删除原目录，非法请求返回 422 `PLANNING_SPACE_LOCATION_INVALID`。 |
| R1、R2、R6 | `schedulePlanningSpaceRelocation`、`cancelPlanningSpaceRelocation` | 更换使用空位置，已有安排时须先取消。只有显式确认完整旧路径的 `NEW` 才能递归删除，`MOVE` 的回执中 `deleteOldDirectory` 为 false。搬迁后只清理已验证、已迁移的数据库，用户文件及历史 HTML 文件留在原位，仅数据库随之搬迁。旧版清理回执缺少模式时保留原目录。 |
| R4、R5、R7 | `restartLocalService`、`getHealth`、`getPlanningSpace` | 详见[重启本地服务接口对账](settings-restart-local-service.md)。 |

[Spring 启动与 HTTP 测试](../../../../server/src/test/java/com/planloom/setup/PlanningSpaceStartupTest.java)覆盖保留用户文件、精确确认、取消、失败目标路径及源数据库在发布后被替换或修改时的保护。[安装包启动快照](../../../../server/src/test/runtime/workspace-startup.expected.json)覆盖旧版待处理请求、搬迁中断恢复与源目录为空时的移除。

全站体验工单 13–14（SH04、SE06、SE07）在同环回端口实际替换两个隔离进程和 SQLite。旧页发出的 `POST /api/settings/planning-space/relocation` 在候选包中携带原 PID 并得到 `409 SERVICE_PROCESS_CHANGED`，新规划空间没有搬迁记录。新空间核实后再次打开弹窗时输入为空。撤回和重启也携带对应进程 PID，当前进程的降级恢复入口保留。读取业务列表同样使用可选的 PID 前置条件，旧页暂扣健康刷新时读新库返回 409，随后核实新库才显示其任务。无该头的外部调用沿用原行为。
