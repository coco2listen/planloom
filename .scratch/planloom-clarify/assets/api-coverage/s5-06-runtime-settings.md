# S5 本地服务设置对账

依据 [S5 本地服务工单](../../../planloom-s5-local-release/issues/06-runtime-status-and-launch-mode.md)、[本地服务规则](../../issues/07-snapshot-and-service.md)、[设置页交互](../../issues/39-settings-design.md)、[launchd ADR](../../../../docs/adr/0008-local-service-launchd-and-request-protection.md) 和 [设置契约](../../../../docs/contracts/openapi.yaml)。通过 OpenPencil CLI 检查 `settings` 双视口画板、`Components` 的 `Choice` 组件（`0:461`）及运行配置相关的实例。应用配置与 macOS 提供运行时数据，规划空间数据库不保存启动方式。

| 画板 | Operation | 实现 |
| --- | --- | --- |
| 本地服务、服务详情与启动方式、运行中（非受管进程） | `getRuntimeStatus` | 服务响应进程的 PID 与 launchd 状态比对后判断进程来源。独立展示从实际 plist 读出的下次登录模式。按需展开服务地址、启动和停止时间、日志目录。日志路径复用 `getPlanningSpace`。 |
| 本地服务加载中、本地服务读取失败 | `getRuntimeStatus` | 独立加载与失败，可刷新读回。保留的配置标明上次读取，核实前禁用切换。 |
| 启动配置无法识别、恢复启动方式确认 | `updateLaunchMode` | 明确选定恢复方式后确认，提交 `expectedMode: UNRECOGNIZED`。服务器检查实际方式再写入。 |
| 启动方式切换失败、启动方式切换结果待核实 | `updateLaunchMode`、`getRuntimeStatus` | 成功返回实际读回值。冲突返回 `actualLaunchMode`，写入失败返回 `launchModeFailure`。前端在错误后重新读回，读回前禁用切换。 |

成功响应使用 `Result<RuntimeStatusVO>`，失败使用类型化 `Problem`。两个 operation 仅 Web 可调用，切换受 CSRF 保护，无幂等键。
