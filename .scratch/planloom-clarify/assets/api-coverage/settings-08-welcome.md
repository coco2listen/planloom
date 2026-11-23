# 设置重构 #08 首次引导契约覆盖

- 首次引导 [定稿规格](../../../settings-redesign/spec.md#首次引导) 与 [设计索引](../../../../docs/design/frontend/README.md#welcome) 对应 P2、K1、D6 和 A3。安装未完成时设置示例为 3/4，初始化时写入的当前业务日期已计入。作息仍由 `/api/schedule` 的基础模板判断。
- `GET /api/welcome` 继续读取已持久化的 `aiSkipped` 与 `completedAt`。旧版完成记录继续准入，未完成记录根据当前四项设置条件与基础模板推导。V5 已移除旧步骤字段，现有数据无需新迁移。
- `POST /api/welcome/complete` 仍为仅 Web 的 CSRF 写入，保留请求和响应字段。首次写入复核业务日期、作息及默认记录项目中的安装状态。同一个客户端的 MCP 与 Skill 都须为 `INSTALLED`。不满足完成条件时继续使用 `WELCOME_STEP_INVALID`；数据库降级沿用 `SERVICE_UNAVAILABLE`。历史重放返回原来的完成时刻和跳过标记。
- `/api/health` 的请求成功表示服务进程可达，`UP` 加上规划空间可用表示数据库通过。数据库降级时仍可通过已有规划空间、更换位置、取消和重启接口恢复。
