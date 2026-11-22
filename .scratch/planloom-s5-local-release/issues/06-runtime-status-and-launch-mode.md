# 06: 本地服务设置：运行状态与启动方式切换

Status: ready-for-agent
Blocked by: 01, 05

## What to build

用户在设置的「本地服务」分区看到实际运行状态和启动方式，两者分开显示，并可按需查看服务地址和日志目录。切换到「登录后自动启动」或改回手动后，界面显示 macOS 中实际生效的配置。`getRuntimeStatus` 提供运行状态。`updateLaunchMode` 带 `expectedMode`，切换后重读 macOS 实际状态。遇到无法识别的配置，用户确认选定的模式后才替换。切换只影响之后的登录，当前服务保持运行。

## 验收条件

- [ ] 两种启动方式互相切换后，重读得到 launchd 中的真实配置，当前服务不中断。
- [ ] `expectedMode` 不符时拒绝并返回当前真实状态。遇到无法识别的 plist 时，确认前不替换。
- [ ] 写入失败后，Web 显示的是真实状态，不是请求中的目标值。
- [ ] 结果核实之前不允许下一次切换。
- [ ] 记录受隐私保护目录的实际访问结果。
- [ ] Web 分区的加载、失败和恢复有 Playwright 页面快照，双视口溢出为 `0`。

## 验收追踪

- 用户故事 5、6、7。
- [S5 spec](../spec.md)「设置与恢复连接」 · [HTML 只读快照与本地服务规则 Q5、Q13](../../planloom-clarify/issues/07-snapshot-and-service.md) · [设置原始操作与状态](../../planloom-clarify/issues/39-settings-design.md)。
