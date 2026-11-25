# 设置改版：重启本地服务接口对账

依据 [设置改版 spec](../../../settings-redesign/spec.md)「立即重启」、[第 6 轮确认](../../../settings-redesign/issues/02-user-review-and-confirm-design.md)、[launchd ADR](../../../../docs/adr/0008-local-service-launchd-and-request-protection.md)与[规划空间启动 ADR](../../../../docs/adr/0015-planning-space-auto-provisioning.md)。在 FigCraft 中检查了 [设置设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/settings.figcraft) R4、R5、R6、R7、R8、D6 和 L7。

| 画板 | Operation | 接口行为 |
| --- | --- | --- |
| R4 现在重启、R6 已安排更换 | `restartLocalService` | `POST /api/settings/runtime/restart` 受理后返回 `200 Result<Void>`。使用已确认的 Planloom LaunchAgent 和 PID 判断当前进程归属。数据库降级时可调用。 |
| R5 等待服务恢复 | `getHealth`、`getPlanningSpace` | 在原地址读到不同的 Planloom PID 后确认是新进程，再读回规划空间。启动流程负责应用已安排的更换。超时后仍收到原进程的健康响应时，读回当前规划空间并恢复操作，已安排的更换由用户决定后续动作。 |
| R7 重启失败 | `restartLocalService` | 无法确认当前进程归属或准备交接时，返回 `500 SERVICE_RESTART_FAILED`，客户端可重试。响应丢失或已受理但服务迟迟未恢复时，由健康检查确认连接。 |
| R8、D6 数据库降级恢复 | `schedulePlanningSpaceRelocation`、`restartLocalService`、`getHealth` | 可安排新建规划空间并立即重启，恢复后读取新目录和健康状态。 |

操作仅 Web 可调用，要求同源与 CSRF。已受理的单个进程只执行一次交接。[HTTP 快照](../../../../server/src/test/runtime/workspace-startup.expected.json)记录了临时 launchd 作业 `UP → UP` 与直接启动 JVM 的 `DEGRADED → UP`。两者在原地址取得新 PID；后者正常退出，重启时应用待处理的新建操作。快照还记录了权限拒绝、JAR 被替换为目录或损坏文件、启动参数文件缺失，以及拒绝后原 PID 继续响应。恢复参数文件后，保留 `--disable-@files` 指定的字面 JAR 路径并成功重启。R4–R8、D6 的浏览器行为由[工单 04](../../../settings-redesign/issues/04-settings-single-page-skeleton.md)验证。
