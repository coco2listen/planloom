# 规划空间在服务启动时自动建库，取消 `/setup` 运行期初始化

2026-11-21。本决定取代 [ADR 0005](0005-backend-runtime-and-persistence.md) 中「数据库在运行期初始化」的部分及其相关 Consequences，并取代 [ADR 0008](0008-local-service-launchd-and-request-protection.md) 中「未初始化阶段的初始化接口同样受保护」一句。讨论记录见 [加减法讨论](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-trim/issues/01-trim-grilling.md) 需求 1。

一个用户只有一个规划空间，逐步初始化与接入已有空间的流程对单人本地工具代价过高。决定：服务启动时、Web 服务器接收请求之前，同步且幂等地确定位置、建目录、建 `planloom.db`、执行 Flyway 并在一个写事务中写入初始配置；缺什么补什么，已完整则直接使用。位置取应用配置的 `workspace`，为空时用 `~/Planloom` 并写回配置；`PLANLOOM_HOME` 测试隔离时落在隔离目录下。删除 `/setup`、409 `NOT_INITIALIZED`、`planloom-setup.json`、健康检查的 `initialized` 字段与「规划空间名称」概念。

## Consequences

- `WorkspaceDataSource` 在核验后挂载业务连接池。业务读写统一使用单个连接，事务规则见 [ADR 0005](0005-backend-runtime-and-persistence.md)。
- 位置无法访问、非空且不是规划空间、版本过新或无法读取时，服务照常启动并以 `DEGRADED` 降级：业务 API 不可用，Web 显示「服务异常」，设置页显示位置与原因。不往非空且不是规划空间的目录里建库。
- 数据库版本落后时启动时自动升级，不再需要用户确认：`VACUUM INTO` 临时备份并做完整性检查 → Flyway 只 `validate` 与 `migrate` → 完整性、外键与结构检查 → 移除临时备份。失败时保留备份、不动原库并降级；临时备份移除失败只在设置页提示残留路径，不阻止使用。
- 设置页可更换位置，重启后生效，不做热切换。用户选择「搬迁当前数据」或「新建空规划空间」；新位置须为空或不存在。搬迁在启动时复制、校验、切换配置，只清理已验证、已迁移且复制后未变化的 Planloom 数据库。旧目录为空时才移除，用户文件与历史 HTML 文件留在原位。新建时旧目录默认保留，用户勾选并输入完整旧路径确认后才递归删除。复制或校验失败时继续用旧位置并记录失败目标路径。清理失败时记录残留路径。
- 自动建库的初始值：业务时区取建库时从设备读取的本机时区，日界 00:00 自当前业务日起生效，默认十类活动标签，专注 50 分钟、休息 10 分钟，复习间隔 1、3、7、14、30 天。
- 原阶段计划曾提出清空规划空间和重走首次引导。该计划已结束。正式发布升级保留用户数据，现行启动流程见 [ADR 0018](0018-remove-first-run-guide.md) 和[产品需求 F01–F02](../product/requirements.md#f01--首次启动和自动建库)。
- `planning_space.setup_completed_at` 保留为「初始配置已写入」的幂等标记。
- [隔离 launchd 启动测试](../../server/src/test/runtime/workspace_startup.py)记录从启动到首个健康响应的时间，并通过[期望快照](../../server/src/test/runtime/workspace-startup.expected.json)验证进程在建库、升级、搬迁期间的就绪和中断恢复。

## Considered Options

- 保留 `/setup` 并只把默认位置预填：仍需逐步引导，未解决「打开就能用」的诉求。
- 首个请求时懒加载建库：要保留未就绪状态与 409，与删除初始化分支的目标冲突。
- 位置不可用时拒绝启动：Web 只能显示「服务不可用」，原因只在日志里。
- 升级前仍要求用户确认：需要保留等待确认的中间状态和页面；安装新版本本身即表示同意升级。
- 更换位置后热切换：需要保留运行期替换路由目标的机制。
