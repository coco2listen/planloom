# 06: 本地服务设置：运行状态与启动方式切换

Status: resolved
Blocked by: 01, 05

## What to build

用户在设置的「本地服务」分区看到实际运行状态和启动方式，两者分开显示，并可按需查看服务地址和日志目录。切换到「登录后自动启动」或改回手动后，界面显示 macOS 中实际生效的配置。`getRuntimeStatus` 提供运行状态。`updateLaunchMode` 带 `expectedMode`，切换后重读 macOS 实际状态。遇到无法识别的配置，用户确认选定的模式后才替换。切换只影响之后的登录，当前服务保持运行。

## 验收条件

- [x] 两种启动方式互相切换后，重读得到 launchd 中的真实配置，当前服务不中断。
- [x] `expectedMode` 不符时拒绝并返回当前真实状态。遇到无法识别的 plist 时，确认前不替换。
- [x] 写入失败后，Web 显示的是真实状态，不是请求中的目标值。
- [x] 结果核实之前不允许下一次切换。
- [x] 记录受隐私保护目录的实际访问结果。
- [x] Web 分区的加载、失败和恢复有 Playwright 页面快照，双视口溢出为 `0`。

## 验收追踪

- 用户故事 5、6、7。
- [S5 spec](../spec.md)「设置与恢复连接」 · [HTML 只读快照与本地服务规则 Q5、Q13](../../planloom-clarify/issues/07-snapshot-and-service.md) · [设置原始操作与状态](../../planloom-clarify/issues/39-settings-design.md)。

## Comments

- 2026-11-21 · 实现决定：启动方式以应用目录的手动 plist、用户 LaunchAgents 下的同 Label plist 与 launchd 读回为准。运行中的作业仍保有当前会话启动时的路径和标志。切换与 CLI 和安装器共用应用目录操作锁，当前作业继续运行。正常停止时间由服务退出时原子写入应用目录。接口和真实画板对照见 [对账](../../planloom-clarify/assets/api-coverage/s5-06-runtime-settings.md)。
- Verified · macOS 27.2.1 arm64，使用正式目录结构、正式 Label 和独立的临时 HOME、端口与应用配置。手动切到登录启动时 PID 26984 保持不变。用安装后的 CLI 显式停止并按自动 plist 启动后，切回手动时 PID 27252 保持不变。核实自动 plist 的 `RunAtLoad=true`、手动模式下自动 plist 已移除、两次切换期间作业均保持运行及正常停止时间。实际 macOS 登录过程未触发。证据 `/tmp/planloom-s5/evidence/06/formal-runtime.log` 与同目录的 `launchctl print` 记录。
- Verified · 正式布局测得 `expectedMode` 不符时返回 409 和实际模式。损坏 plist 的请求在确认前返回 409，文件 SHA-256 保持一致。禁止写入 LaunchAgents 时返回 500 `PERMISSION_DENIED`，读回 `MANUAL`。浏览器验证成功读回前禁用操作、写入失败后保留手动模式、取消恢复后原文件字节保持一致。
- Verified · 通过独立 LaunchAgent 用同一 Java 25 可执行文件实测，临时对照目录读取成功，当前用户的 `~/Documents` 触发 macOS TCC 提示（`AUTHREQ_PROMPTING`），10 秒内访问未返回。保留系统权限并清理隔离作业。授权后和明确拒绝后的行为未验证。证据 `/tmp/planloom-s5/evidence/06/privacy-launchd.log`、`privacy-tcc.log`。
- Verified · [Chromium Expect Test](../../../web/tests/runtime-settings.spec.ts) 三项通过。已保存 1440×900 与 1366×768 的全页、画板对照及差异图，加载、失败和读回后横向溢出均为 0。受管进程单独用真实 launchd 核对，视觉测试的直接启动进程状态行对照非受管变体。六次像素比较均在容差内。证据 `/tmp/planloom-s5/evidence/06/playwright`。前端构建及后端 `mvn -DskipTests verify` 通过。
- 2026-11-21 · 集成决定：移除初始化回归中专门断言旧版本不存在 `/api/settings/runtime` 的观察。06 的 MockMvc/Playwright 正向验收已覆盖正式入口，旧期望在本票交付后失效。
- 2026-11-21 · 评审修复决定：用 macOS `lockf` 串行化设置、CLI 启停及安装器的操作。进程退出后管道关闭，释放锁；外部文件和 launchd 调用均在数据库事务之外。前端请求按工程规范归属 settings API，并以 Zod 校验写入参数。
- Verified · 正式打包服务与 CLI 共用操作锁的实测结果见 `/tmp/planloom-s5/evidence/18/formal-probes.log`。外部持锁时，Web 切换返回 500 `LAUNCH_MODE_UPDATE_FAILED` 并重读为 `MANUAL`，CLI 返回 1，自动启动文件未创建。
