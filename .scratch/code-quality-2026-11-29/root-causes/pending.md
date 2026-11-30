# Q-001 至 Q-014 复核结果

基线为 `8d20551b4b24218daf7bae4792417a66bb13d29b`。原 14 项各对应 1 条记录。复核后新增 7 个修复项、剔除 7 条、待核查 0 条。沿用本文件路径和原 Q 编号，最终归属见[逐条底账](record-map.json)。

| 原编号 | 最终归属 | 复核结论 |
|---|---|---|
| [Q-001](#q-001) | P3 · [F-106](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/root-causes/confirmed.md:408>) | 打包版安装接口缺少异常回执与重试的快照 |
| [Q-002](#q-002) | P3 · [F-104](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/root-causes/confirmed.md:360>) | 启动方式变更超时丢失命令阶段诊断 |
| [Q-003](#q-003) | 剔除 · X-768 | 重启交接信号流由子进程协议和 JVM 生命周期收束 |
| [Q-004](#q-004) | 剔除 · X-769 | 现行数据库激活在 HTTP 服务启动之前完成 |
| [Q-005](#q-005) | P3 · [F-105](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/root-causes/confirmed.md:376>) | 安排搬迁时源数据库身份错误缺少稳定说明 |
| [Q-006](#q-006) | 剔除 · X-770 | 主脚本尺寸提示尚无性能违约证据 |
| [Q-007](#q-007) | P3 · [F-102](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/root-causes/confirmed.md:344>) | 作息结果读回可在同一渲染周期重复进入 |
| [Q-008](#q-008) | 剔除 · X-771 | 任务 ID 的路径构造差异未影响合法 ID |
| [Q-009](#q-009) | P2 · [F-100](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/root-causes/confirmed.md:99>) | 任务 API 将请求中的小数版本号截断后继续处理 |
| [Q-010](#q-010) | P2 · [F-101](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/root-causes/confirmed.md:115>) | 独立嵌套仓库的 Codex MCP 状态误报已安装 |
| [Q-011](#q-011) | 剔除 · X-772 | CI 标签和同仓条件符合当前自管 runner 放行流程 |
| [Q-012](#q-012) | 剔除 · X-773 | ECJ 本地报告无独立时限，尚无正常运行预算 |
| [Q-013](#q-013) | 剔除 · X-774 | 历史契约差异脚本的成功与失败门禁均生效 |
| [Q-014](#q-014) | P3 · [F-103](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/root-causes/confirmed.md:392>) | JDI 探针的 Python 握手等待缺少截止时间 |

## Q-001

打包版安装接口缺少异常回执与重试的快照

原题　安装器异常回执的特定分支覆盖待查。

范围　测试与评估。原始记录 1 条。

**验证方法**　交叉阅读现有 Playwright 安装接口快照。用 OpenJDK 25 和现有打包 JAR 启动隔离服务，以临时安装器逐次输出指定回执，直接调用 GET 和 POST。

**观察结果**　安装器 stdout 为 `{` 时，GET 返回 200，两个客户端均为 `UNKNOWN / UNPARSEABLE_OUTPUT`，POST 返回 `500 INTEGRATION_INSTALLER_UNAVAILABLE`。在同一服务中立即换成混合回执（合法已请求项、缺少 failure 的 FAILED 项、合法但未请求项）后重试，POST 返回 200，只保留合法已请求项。现有快照覆盖真实安装、缺安装器、并发拒绝和客户端安装失败后的重试，未发现上述安装器回执边界的持久用例。

**最终判定**　P3 · F-106。确认测试覆盖缺口。隔离观察显示现行回执过滤和失败后释放标记符合预期。

**修复建议**　在现有打包 JAR 的 HTTP 测试中用一条快照覆盖无法解析回执后立即重试、过滤额外或不一致条目，复用现有夹具。

涉及位置　[server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:142](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/integration/service/impl/IntegrationServiceImpl.java:142>) · [web/tests/integrations.spec.ts:114](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:114>) · [web/tests/integrations.spec.ts:457](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:457>) · [web/tests/integrations.spec.ts:613](</Users/silas/workspace/planloom/web/tests/integrations.spec.ts:613>)。

原始明细与来源　[Server AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-ai.md:376>)。

## Q-002

启动方式变更超时丢失命令阶段诊断

原题　启动方式变更的超时细节未写入错误映射。

范围　后端与数据。原始记录 1 条。

**验证方法**　追踪设置接口的超时生产、捕获、映射和前端显示，并核对 API 的失败约定。

**观察结果**　源码显示超时来自外部进程的 `waitFor` 返回 false，限时 2 秒，随后销毁进程。涉及 `id` 和 `launchctl print-disabled/enable`。抛出的 `TimeoutException` 带可执行文件名，捕获后仅保留 `TIMEOUT`、路径和读回模式，异常信息未传入 cause 或日志。Web 显示超时、路径和读回重试提示。未注入实际 macOS 命令超时。

**最终判定**　P3 · F-104。确认本机诊断缺口。现有 HTTP 错误与恢复提示符合约定，无法据此判定具体卡在哪个外部阶段。F-007 处理持锁进程回收，F-037 处理未映射 500，均无法保留此处丢弃的诊断。

**修复建议**　在读、写两条捕获路径记录脱敏的外部命令阶段和限时，保留现有 HTTP 错误语义及读回。

涉及位置　[server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:107](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:107>) · [server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:202](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:202>) · [server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:412](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/LaunchConfiguration.java:412>) · [web/src/features/settings/components/RuntimePanel.tsx:82](</Users/silas/workspace/planloom/web/src/features/settings/components/RuntimePanel.tsx:82>) · [docs/contracts/openapi.yaml:10759](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:10759>)。

原始明细与来源　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:449>)。

## Q-003

重启交接信号流由子进程协议和 JVM 生命周期收束

原题　重启交接的信号读取流由谁关闭尚未明确。

范围　后端与数据。原始记录 1 条。

**验证方法**　追踪父子进程的 stdout、确认管道、失败销毁与退出，用项目 OpenJDK 25 对 `ProcessImpl$ProcessPipeInputStream.processExited()` 做字节码核对。

**观察结果**　源码中，stdout 只发送一次交接信号 `1`。子进程在确认前有 10 秒期限，确认后通过 `exec 1>&2` 关闭原 stdout 管道，后续日志走 `restart.log`。成功路径随后结束旧 JVM，失败路径有进程销毁或子进程限时退出。JDK 25 字节码证实子进程退出时关闭底层输入流。未运行实际服务重启。

**最终判定**　剔除 · 已有反证或工具误判。按已有反证剔除。在现行交接协议中，成功返回的 Process 无需额外的 stdout 消费者，也没有据此确认未释放的长期管道。

涉及位置　[server/src/main/java/com/planloom/settings/service/impl/RuntimeRestart.java:38](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/RuntimeRestart.java:38>) · [server/src/main/java/com/planloom/settings/service/impl/RuntimeRestart.java:103](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/RuntimeRestart.java:103>) · [server/src/main/java/com/planloom/settings/service/impl/RuntimeRestart.java:187](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/settings/service/impl/RuntimeRestart.java:187>)。

原始明细与来源　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:102>)。

## Q-004

现行数据库激活在 HTTP 服务启动之前完成

原题　工作空间激活状态被拆成普通字段和 volatile 引用发布。

范围　后端与数据。原始记录 1 条。

**验证方法**　全仓追踪 `activate`、`enable` 和搬迁设置入口。对打包 JAR 中实际使用的 Spring Context 7.0.11 和 Spring Boot 4.1.3 启动类做字节码核对。

**观察结果**　唯一的 `RoutingDataSource.activate` 调用来自 `WorkspaceDatabase.enable`，业务激活在 `PlanningSpaceServiceImpl.afterSingletonsInstantiated` 期间完成。设置请求只保存待执行搬迁配置，下次 JVM 启动时生效。实际 Spring 顺序为 `finishBeanFactoryInitialization` 后进入 `finishRefresh`，由生命周期处理器启动 HTTP 服务。源码中的普通字段读取顺序仍无法单靠读取 volatile 引用来证明发布。

**最终判定**　剔除 · 已有反证或工具误判。按已有反证剔除。现行调用链没有运行中的设置请求与业务请求争用首次激活的入口。若将来增加在线切换，需重新核对状态发布。

涉及位置　[server/src/main/java/com/planloom/config/RoutingDataSource.java:52](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/RoutingDataSource.java:52>) · [server/src/main/java/com/planloom/setup/service/impl/WorkspaceDatabase.java:220](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/WorkspaceDatabase.java:220>) · [server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:67](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:67>) · [server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:221](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:221>)。

原始明细与来源　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:63>)。

## Q-005

安排搬迁时源数据库身份错误缺少稳定说明

原题　数据库身份读取失败被映射为规划空间位置无效。

范围　后端与数据。原始记录 1 条。

**验证方法**　核对源文件属性读取、错误呈现及 API 约定。用 Java 25 启动隔离打包服务，在 MOVE 请求通过前置检查后用 JDI 暂停到源数据库身份读取入口，临时移开该临时空间内的数据库再恢复请求。

**观察结果**　隔离请求返回约定的 `422 PLANNING_SPACE_LOCATION_INVALID`，detail 只有 `<isolated>/app/Planloom/planloom.db`，未写入搬迁安排或创建目标目录。源码显示原生异常消息直接进入 detail，未保留为 cause，业务异常处理也未记录该原因。Web 原样展示该详情，并同时显示用户输入的目标位置。

**最终判定**　P3 · F-105。确认可操作诊断缺口，保留既有 422。源位置不可验证与目标路径填写错误需要不同的用户操作。F-037 的通用 500 处理无法补回此处已转换的异常。

**修复建议**　在源身份读取边界返回稳定的源位置诊断和下一步，保留脱敏的本机故障原因。

涉及位置　[server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:221](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:221>) · [server/src/main/java/com/planloom/setup/service/impl/WorkspaceFiles.java:85](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/setup/service/impl/WorkspaceFiles.java:85>) · [server/src/main/java/com/planloom/common/exception/BusinessException.java:29](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/BusinessException.java:29>) · [server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:64](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/exception/GlobalExceptionHandler.java:64>) · [web/src/features/settings/components/PlanningSpacePanel.tsx:214](</Users/silas/workspace/planloom/web/src/features/settings/components/PlanningSpacePanel.tsx:214>) · [docs/contracts/openapi.yaml:10867](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:10867>)。

原始明细与来源　[PMD 7 Quickstart](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/server-pmd-quickstart.md:461>)。

## Q-006

主脚本尺寸提示尚无性能违约证据

原题　Web 主脚本超过其构建器的尺寸提示线。

范围　Web。原始记录 1 条。

**验证方法**　复核原 Vite 构建数据和关闭自动路由拆分的理由。在同一台 Mac 上用 Chromium 159.0.8154.6 与本机环回打包 JAR 做 5 次全新浏览器上下文采样、一次 V8 trace，以及停止服务后的导航对照。检索批准的性能预算。

**观察结果**　原构建估计约 1,875.23 kB，gzip 575.05 kB。实际本机响应未压缩，为 1,875,239 字节。`/schedule` 到点击「时长与偏好」后字段可见为 218–309 ms，DOMContentLoaded 为 68–86 ms。单次 trace 记录后台解析 26.553 ms、主线程模块求值 49.410 ms，两个线程的耗时不能相加代表首屏。隔离服务停止后首次进入「任务」仍渲染标题，新增脚本请求为 0。

**最终判定**　剔除 · 指标、偏好或现有证据不足以要求修改。按指标不足剔除。仓库未发现批准的启动预算。采样只覆盖本机单设备环回，可用来复查该环境，较慢设备或其他运行条件未经测量。

涉及位置　[web/vite.config.ts:11](</Users/silas/workspace/planloom/web/vite.config.ts:11>) · [web/src/features/schedule/pages/SchedulePage.tsx:26](</Users/silas/workspace/planloom/web/src/features/schedule/pages/SchedulePage.tsx:26>)。

原始明细与来源　[TypeScript 与 Vite](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/typescript-extra.md:631>)。

## Q-007

作息结果读回可在同一渲染周期重复进入

原题　同一渲染周期内两次调用 `read()` 可以绕过读回中的判断。

范围　Web。原始记录 1 条。

**验证方法**　用打包 JAR 和 Chromium 打开实际「时长与偏好」对话框，拦截保存回执。在同一个浏览器任务内同步触发两次真实读回按钮事件，分别挂起两个结果请求，再只释放第一个。用原生双击做对照。

**观察结果**　连续同步事件发出两次 `/api/schedule/settings/result` 请求。第一个返回且第二个仍挂起时，「读回」消失，取消和「重试作息设置」已启用。原生双击只产生一个请求，服务恢复回调与手动入口的自然竞争未复现。源码确认两次调用均可读到上一次渲染的 `reading=false`，两者的 finally 均清除该状态。

**最终判定**　P3 · F-102。确认局部并发保护缺口。F-003 的传输故障分类和 F-006 的工作区准入均不控制该 hook 的单次读回。

**修复建议**　在异步调用前用同步引用占用读回入口，在 finally 释放，保留 state 驱动界面。验证第一次结果返回前只能有一条在途读回。

涉及位置　[web/src/lib/useWriteReadBack.ts:23](</Users/silas/workspace/planloom/web/src/lib/useWriteReadBack.ts:23>) · [web/src/features/settings/api/health.ts:34](</Users/silas/workspace/planloom/web/src/features/settings/api/health.ts:34>) · [web/src/features/schedule/components/SchedulePreferencesDialog.tsx:204](</Users/silas/workspace/planloom/web/src/features/schedule/components/SchedulePreferencesDialog.tsx:204>) · [web/src/features/schedule/hooks/useScheduleConnection.ts:33](</Users/silas/workspace/planloom/web/src/features/schedule/hooks/useScheduleConnection.ts:33>)。

原始明细与来源　[Web AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/web-ai.md:778>)。

## Q-008

任务 ID 的路径构造差异未影响合法 ID

原题　任务客户端路径段编码差异的影响待核实。

范围　Web。原始记录 1 条。

**验证方法**　追踪路由、任务详情、历史查询及编辑挂载条件，以正常浏览器入口打开良性无效深链 `/tasks/abc`，核对服务端 ID 契约。

**观察结果**　历史查询对 ID 编码，详情和操作客户端直接拼接，十进制 ID 经两者构造完全一致。无效示例向 `/api/tasks/abc` 发出 GET，得到 HTTP 400，页面显示「请求参数不合法」和「重新读取」。编辑入口只在收到成功详情后挂载。

**最终判定**　剔除 · 指标、偏好或现有证据不足以要求修改。按现有证据不足剔除。核查限于受支持入口、合法 ID 契约和所列良性无效深链。项目生成的 ID 未发现受影响行为。

涉及位置　[web/src/routes/tasks.$taskId.tsx:9](</Users/silas/workspace/planloom/web/src/routes/tasks.$taskId.tsx:9>) · [web/src/features/task/api/tasks.ts:100](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:100>) · [web/src/features/task/api/tasks.ts:127](</Users/silas/workspace/planloom/web/src/features/task/api/tasks.ts:127>) · [server/src/main/java/com/planloom/task/controller/TaskController.java:458](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java:458>)。

原始明细与来源　[补充 AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md:9>)。

## Q-009

任务 API 将请求中的小数版本号截断后继续处理

原题　任务版本号的整数校验影响待核实。

范围　后端与数据。原始记录 1 条。

**验证方法**　在 Java 25 的隔离打包服务中创建版本为 0 的任务。对同一只读完成预览 HTTP 入口分别发送合法整数、小数、负小数和负整数。并核对 OpenAPI、实际 Jackson 3.1.8 的绑定行为、DTO 约束及 Web 版本来源。

**观察结果**　`0`、`0.5`、`-0.5` 均返回 `200 SUCCESS`，`1.5` 返回 `409 VERSION_CONFLICT`，`-1` 返回 `400 VALIDATION_FAILED`。服务器先把小数绑定为 `Long`，再运行非负约束，因而接受了契约外值，负小数也可截断为零。支持的 Web 流程从任务详情或预览取版本，未看到手工输入小数的路径。运行证据覆盖只读完成预览，没有执行真实任务状态变更。

**最终判定**　P2 · F-100。确认服务端的契约校验缺口，原始 Web 记录归入这一后端根因。仅在 Web 加整数检查无法覆盖 API 入站请求。

**修复建议**　按整数契约在服务端 JSON 绑定边界拒绝带非零小数部分的版本。补请求级快照覆盖合法整数、负整数和非整数，并核对同类 DTO 的影响范围。

涉及位置　[docs/contracts/openapi.yaml:7451](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:7451>) · [docs/contracts/openapi.yaml:12744](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:12744>) · [docs/contracts/openapi.yaml:17486](</Users/silas/workspace/planloom/docs/contracts/openapi.yaml:17486>) · [server/src/main/java/com/planloom/config/JacksonConfig.java:27](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/config/JacksonConfig.java:27>) · [server/src/main/java/com/planloom/task/controller/TaskController.java:384](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/task/controller/TaskController.java:384>) · [server/src/main/java/com/planloom/common/model/dto/VersionedActionDTO.java:16](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/model/dto/VersionedActionDTO.java:16>) · [server/src/main/java/com/planloom/common/model/dto/PreviewedActionDTO.java:13](</Users/silas/workspace/planloom/server/src/main/java/com/planloom/common/model/dto/PreviewedActionDTO.java:13>) · [web/src/features/task/components/TaskCompletionDialog.tsx:113](</Users/silas/workspace/planloom/web/src/features/task/components/TaskCompletionDialog.tsx:113>)。

原始明细与来源　[补充 AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/optional-ai.md:21>)。

## Q-010

独立嵌套仓库的 Codex MCP 状态误报已安装

原题　嵌套 Git 仓库的信任状态推断待核对。

范围　本地 CLI、MCP 与安装。原始记录 1 条。

**验证方法**　用基线本地 CLI 的隔离编译产物运行正常的安装和状态入口。建立外层仓库、普通子目录和含独立 .git 的嵌套根，仅信任外层，在隔离 `CODEX_HOME` 对照 Codex 0.169.0 与 0.172.0 的 `codex mcp list --json`。

**观察结果**　Planloom 在普通子目录和嵌套根均报告 `AVAILABLE / VERIFIED / INSTALLED`。Codex 两版本均只在外层及普通子目录发现相应项目级 MCP，未显式信任的嵌套根列表为 `[]`。单独信任内层后，内层列表包含该 MCP。Planloom 的 `#trust` 在显式匹配后从 `dirname(project)` 起找 .git，跳过了项目本身的 Git 根。

**最终判定**　P2 · F-101。确认连接状态误报。运行观察到注册发现和状态展示为止，未启动 MCP。

**修复建议**　保留显式路径匹配优先，从当前项目目录查找最近 Git 根。覆盖普通子目录、嵌套独立仓库和显式信任三个状态。

涉及位置　[local/src/planloom-integrations.ts:604](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:604>) · [local/src/planloom-integrations.ts:661](</Users/silas/workspace/planloom/local/src/planloom-integrations.ts:661>) · [docs/adr/0009-skill-and-mcp-distribution.md:34](</Users/silas/workspace/planloom/docs/adr/0009-skill-and-mcp-distribution.md:34>)。

原始明细与来源　[Local AI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/local-ai.md:677>) · [Codex 0.169.0 官方发行](https://github.com/openai/codex/releases/tag/rust-v0.169.0)。

## Q-011

CI 标签和同仓条件符合当前自管 runner 放行流程

原题　缺少自动执行的基础检查，未加标签或来自 fork 的 PR 跳过唯一验证作业。

范围　构建、发行与契约工具。原始记录 1 条。

**验证方法**　核对唯一工作流、验证文档、提交 `81d9c731` 及 GitHub 实际运行。读取仓库 fork 配置、全部 PR 元数据和分支保护相关 API。

**观察结果**　工作流将全部八阶段验证绑定同仓 PR 与 `verify-macos`，文档要求一次性自管 runner 加标签前预检。PR #19 的同一 head `199a3c44` 有 run `45850871213`（`skipped`）和 `45850877904`（`success`）。GitHub 返回私有仓库 `allow_forking=true`，19 条现有 PR 均为同仓。分支保护、分支规则和规则集接口均返回 HTTP 403，消息为 `Upgrade to GitHub Pro or make this repository public to enable this feature.`。

**最终判定**　剔除 · 符合项目约定或既有意图。按既有意图剔除。源码确认 fork PR 或无标签 PR 会跳过此作业。未实测 fork PR，未能从 API 核实分支规则，也未查到获批的每个 PR 自动跑基础检查要求。若要改变验证流程，由维护者明确基础检查与 fork 的验收策略。

涉及位置　[.github/workflows/verify.yml:11](</Users/silas/workspace/planloom/.github/workflows/verify.yml:11>) · [scripts/verify.sh:29](</Users/silas/workspace/planloom/scripts/verify.sh:29>) · [docs/engineering/verification.md:3](</Users/silas/workspace/planloom/docs/engineering/verification.md:3>)。

原始明细与来源　[CSS、SQL、Mapper 与 CI](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/css-sql-mapper-ci.md:70>) · [PR #19](https://github.com/coco2listen/planloom/pull/19) · [GitHub Actions run 45850871213](https://github.com/coco2listen/planloom/actions/runs/45850871213) · [GitHub Actions run 45850877904](https://github.com/coco2listen/planloom/actions/runs/45850877904)。

## Q-012

ECJ 本地报告无独立时限，尚无正常运行预算

原题　ECJ 辅助构建是否需要独立超时。

范围　构建、发行与契约工具。原始记录 1 条。

**验证方法**　核对三处子进程调用和仓库内调用入口。隔离复制脚本，用静默等待的前台 Maven 替身跑正常入口，向独立前台进程组发 SIGINT 模拟终端中断。

**观察结果**　Python 对合成编译等待 2 秒仍运行，与源码的无 timeout 一致。向进程组发 SIGINT 后，Python 记录 `KeyboardInterrupt` 并以信号 2 退出，等待中的 Maven 替身也退出。对照只覆盖同一前台进程组内的替身，未测真实 Maven、ECJ 在异常环境中的后代进程。

**最终判定**　剔除 · 指标、偏好或现有证据不足以要求修改。按现有证据不足剔除。仓库只见本机报告入口，未找到自动调用方或可接受耗时的约定。若以后需要自动运行，先从调用方的总期限和实际大型编译耗时确定是否需要阶段限时。F-016 继续处理编译结束后报告可能陈旧或缺失的问题。

涉及位置　[server/.mvn/ecj-report.py:69](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:69>) · [server/.mvn/ecj-report.py:84](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:84>) · [server/.mvn/ecj-report.py:105](</Users/silas/workspace/planloom/server/.mvn/ecj-report.py:105>)。

原始明细与来源　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:190>)。

## Q-013

历史契约差异脚本的成功与失败门禁均生效

原题　历史契约差异检查的失败路径是否可靠。

范围　构建、发行与契约工具。原始记录 1 条。

**验证方法**　在临时 Git 仓库使用真实 `contract-v1.2.0` 内容与脚本。下载官方 macOS 发行包并核对 SHA-256，工具报告 `oasdiff version 1.38.0`。对同样的基线、移除一条现有 GET 操作、错误工具版本与缺少标签分别运行脚本。

**观察结果**　相同输入退出 0，输出 `No changes detected`。单独删除 `GET /api/health` 退出 1，输出 `api-path-removed-without-deprecation` 和方法、路径。1.34.1 退出 1，stderr 为 `Expected oasdiff version 1.38.0, got oasdiff version 1.34.1`。删除隔离仓库基线标签后退出 128，stderr 为 `fatal: invalid object name 'contract-v1.2.0'.`。临时基线均已清理。额外用当前 1.4.0 文档对比 1.2.0 时退出 1。差异内容未逐条核查。

**最终判定**　剔除 · 已有反证或工具误判。按已有反证剔除。所需的版本门禁、基线读取和破坏变更退出码均已通过隔离运行核对。未在项目中新增测试。

涉及位置　[docs/contracts/check-breaking.sh:4](</Users/silas/workspace/planloom/docs/contracts/check-breaking.sh:4>) · [docs/contracts/check-breaking.sh:13](</Users/silas/workspace/planloom/docs/contracts/check-breaking.sh:13>)。

原始明细与来源　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:130>) · [oasdiff 1.38.0 官方发行](https://github.com/oasdiff/oasdiff/releases/tag/v1.38.0)。

## Q-014

JDI 探针的 Python 握手等待缺少截止时间

原题　JDI 探针的 Python 端握手是否会无限等待。

范围　测试与评估。原始记录 1 条。

**验证方法**　用 OpenJDK 25、现有打包 JAR 和原 `setup_http.py --clock` 跑正常对照。第二轮保留真实服务，仅把 `--add-modules jdk.jdi` 的监听器替换为保持 stdout 管道打开且不发送信号的前台进程。

**观察结果**　正常运行约 7.05 秒，退出 0 并通过 `requestSample` 快照。替身启动后等 12 秒，Python 和监听器仍运行，stdout 和 stderr 均无诊断。向 Python 发 SIGINT 后，堆栈停在等 `ARMED` 的 `readline()`，监听器退出且测试目录清理。源码中的两次 `readline()` 都没有截止时间。Java 的 10 秒 attach 与 30 秒事件等待只覆盖 Java 到达相应语句后的阶段，CI 30 分钟作业上限也不适用于本地入口。第二个握手的静默场景由源码核对。

**最终判定**　P3 · F-103。确认本地测试挂起路径。F-079 属于另一脚本的 ps 查询，F-090 属于断点对私有实现的依赖。如果 F-090 先移除本探针，复核并一并结案。

**修复建议**　为 `ARMED` 和 `PAUSED CLOCK` 设有界的阶段等待，基于 Java 端 10 秒和 30 秒限时分别留出启动或日志刷新的余量。超时后先终止并回收监听器，再处理在途请求并报告等待阶段。

涉及位置　[server/src/test/runtime/setup_http.py:169](</Users/silas/workspace/planloom/server/src/test/runtime/setup_http.py:169>) · [server/src/test/runtime/ClockSampleBreakpoint.java:25](</Users/silas/workspace/planloom/server/src/test/runtime/ClockSampleBreakpoint.java:25>) · [scripts/verify.sh:44](</Users/silas/workspace/planloom/scripts/verify.sh:44>) · [.github/workflows/verify.yml:23](</Users/silas/workspace/planloom/.github/workflows/verify.yml:23>)。

原始明细与来源　[辅助工具](</Users/silas/workspace/planloom/.scratch/code-quality-2026-11-29/auxiliary-report.md:196>)。

