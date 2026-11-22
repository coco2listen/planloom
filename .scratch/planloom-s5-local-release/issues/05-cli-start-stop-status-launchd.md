# 05: `planloom start`/`stop`/`status` 与 launchd 管理

Status: ready-for-agent
Blocked by: 04

## What to build

用户从命令行启动和停止服务，并查询服务状态。launchd 用同一个 Label 管理手动启动和登录后自动启动，默认手动。三个命令结合 launchd 和健康检查中的服务标识与 PID 核实实例，管理动作只作用于可识别的受管实例。独立启动的 Java 进程显示为非受管进程。异常退出后保留真实状态和退出信息，不自动重启，由用户发起下一次启动。退出码规则：启停成功或已达到目标时返回 0，健康运行的状态查询返回 0，其他状态查询返回非 0，并用输出区分状态。

## 验收条件

- [ ] 已运行时再启动、已停止时再停止的结果和退出码。
- [ ] 端口冲突、非受管进程、PID 与健康检查不一致、启停超时导致状态未知，各有确定输出和退出码。
- [ ] 异常退出后不自动重启，`status` 报告退出信息和日志位置。
- [ ] 每种情况的命令输出和退出码存为 Expect Test 期望。真实 launchd 的证据记录观察环境。
- [ ] 测试服务、规划空间、端口和日志都隔离，启动前核对配置路径和实例身份。

## 验收追踪

- 用户故事 4、7、8。
- [S5 spec](../spec.md)「正式安装与进程身份」 · [HTML 只读快照与本地服务规则 Q12](../../planloom-clarify/issues/07-snapshot-and-service.md) · [ADR 0008](../../../docs/adr/0008-local-service-launchd-and-request-protection.md)。
