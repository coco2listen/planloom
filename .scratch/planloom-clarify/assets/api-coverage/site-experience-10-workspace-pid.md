# Web 写入的服务进程条件

依据 [SH04 与设置恢复](../../../site-experience-motion/issues/10-settings-and-recovery.md)、[ADR 0008](../../../../docs/adr/0008-local-service-launchd-and-request-protection.md) 和 [ADR 0015](../../../../docs/adr/0015-planning-space-auto-provisioning.md)。浏览器核实当前规划空间后，用健康检查返回的 PID 约束业务写入和按原请求核实的 POST。该条件在服务进程替换后生效，现有配置的规划空间切换通过重启应用。

| 行为 | 接口条件与反馈 | 验收 |
| --- | --- | --- |
| 浏览器仍显示旧连接状态时在旧任务表单按 Enter | `POST /api/tasks/independent` 带已核实的 `X-Planloom-Service-Pid`。服务端在渠道与 CSRF 校验后比较当前 PID，进程更换返回 HTTP 409 `SERVICE_PROCESS_CHANGED`，并触发浏览器重新核实规划空间。 | 锁定 Chromium 暂扣健康请求，实际更换同环回端口的 JVM 和 SQLite，比较新空间中的任务。 |
| 请求未携带进程条件，或已有作息模板版本条件 | 省略可选头时沿用现有接口。`PUT /api/schedule/template` 沿用自己的 `VERSION_CONFLICT`。MCP 按令牌和渠道判断。 | `request-protection.spec.ts` 既有来源和权限、过期 PID 仍不能绕过 CSRF。`ScheduleContractTest` 保留旧 PID 错误与模板版本条件。 |

支持的规划空间变更以实际服务进程更换为边界。手工在同 PID 下替换同路径数据库属于另一种数据损坏或恢复情形，现有数据库可用性与降级检查继续处理。
