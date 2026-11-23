# 09: 立即重启本地服务

**What to build:** 新增重启本地服务的接口，供更换规划空间位置后的「现在重启」使用。按实际进程归属选择重启方式，重启后服务在原地址恢复。不改变进程形态，搬迁仍只在启动时执行。详见 [spec](../spec.md)「各区块的交互 · 数据」中的「立即重启」。

**Blocked by:** 03

**Status:** resolved

- [x] 新增重启接口，返回 `Result<T>`；失败时返回 `Problem`，模型命名遵守 ADR 0012。
- [x] 按当前进程是否受 launchd 管理选择分支。受管进程用 `launchctl kickstart -k`；非受管进程先准备交接，旧进程正常退出并释放端口后，由替代进程在原地址启动。
- [x] 数据库降级时允许重启，以便完成规划空间恢复。新进程启动时照常执行已安排的规划空间搬迁。
- [x] 同步更新 `openapi.yaml` 和 api-coverage 记录。
- [x] 接口契约快照覆盖：受 launchd 管理和非受管两种情况下，重启后服务在原地址恢复，记录重启前后的健康状态。


## Answer

- 新增 `POST /api/settings/runtime/restart`，Web 同源请求通过 CSRF 后可受理，包括数据库为 `DEGRADED` 时。成功返回 HTTP 200 `Result<Void>`。无法准备时返回 HTTP 500 `SERVICE_RESTART_FAILED`。客户端以原地址出现新的 Planloom PID 确认服务恢复。
- 受管进程通过自己的 launchd 作业执行 `launchctl kickstart -k`。非受管进程沿用当前启动命令与环境，先准备交接，正常退出并释放监听后启动替代进程。已安排的规划空间更换由替代进程在启动时应用。
- 隔离的真实 macOS HTTP 快照通过。受管进程 `UP → UP`，非受管进程 `DEGRADED → UP`，两者在同地址返回新 PID。非受管旧进程退出码为 0，新的规划空间在重启时生效，旧用户文件保留。缺 CSRF、合法 MCP 令牌与交接准备失败均返回预期的 `Problem`，明确拒绝后原进程继续运行。
- 复核打包版非受管重启。将临时 JAR 换成目录或损坏文件、移除启动参数文件，均返回 HTTP 500 `SERVICE_RESTART_FAILED`，旧 PID 继续响应。恢复参数文件后，启动器遵循 `--disable-@files`，使用字面路径 `@app.jar`，服务在原地址以新 PID 恢复。
- `mvn verify` 通过（67 项测试），OpenAPI 通过 Redocly 和契约检查。设计与接口覆盖见 [接口对账](../../planloom-clarify/assets/api-coverage/settings-restart-local-service.md)，浏览器流程归工单 04 验证。

## 最终评审复核

重启 Controller 的映射沿用专用 HTTP 方法注解，通过 API 的统一媒体类型配置注册。实际 HTTP 快照确认受管和非受管进程在原地址返回新 PID，成功为 `application/json`，准备失败为 `application/problem+json`。交接进程的就绪检查与启动配置的持锁检查保持各自的异常和子进程清理方式。
