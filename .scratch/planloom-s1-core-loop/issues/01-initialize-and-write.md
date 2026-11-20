# 01: 从 Web 初始化规划空间并当场读写

Status: ready-for-agent

Blocked by: 无

## What to build

用户首次打开 Planloom，在 Web 检查位置并确认创建规划空间。后台完成初始化后，用户进入今日日计划，可在作息未配置、没有正式计划时记录一条无时段的计划外活动，刷新后仍能看到。整个操作在同一服务进程中完成。

## 验收条件

- [ ] **打包 JAR + Playwright**。启动隔离服务，首次打开进入无顶栏的 `/setup`。填写名称、位置、业务时区与日界，检查位置后确认创建。首次加载取得的 CSRF Cookie 经 Web 请求头用于检查位置和提交。按照公开初始化状态显示四步进度，完成后用后端返回的当前业务日期打开今日日计划。选择已初始化的活动标签，填写计划外活动名称并保存，无需填写时段。刷新后读回同一条活动，仍无正式计划，作息仍为未配置。快照记录实际日期、活动读回、初始化前后 `getHealth.pid` 指向同一进程的可观察结果。
- [ ] **打包 JAR 进程与公开 setup 状态**。在空规划空间启动，初始化前的落地与被拒业务读取均不产生 SQLite 文件。有初始化正在进行时复用当前任务或明确报告冲突。初始化完成后的再次写入返回 409 `ALREADY_INITIALIZED`。两类真实并发请求的主验收入口见 02。正式 Flyway `V1` 与最后一步提交连贯，读回唯一的初始配置、默认标签及相应初始化操作记录。未切换可用数据源时业务读取仍受限。
- [ ] **真实 HTTP**。对本票 operation 的适用场景验证 Host、来源、`Sec-Fetch-Site`、CSRF 和渠道权限。无效 Bearer 返回 401 `MCP_TOKEN_INVALID`、含 `WWW-Authenticate`，没有降级到 Web。对一条已成功写入的请求保留原幂等键，以无效凭据重发仍应返回认证拒绝。有效 MCP Bearer 访问 Web 专属操作返回 403 `CHANNEL_FORBIDDEN`，共享读取允许合法 Web 与 MCP 调用。防护拒绝返回 403 `REQUEST_REJECTED`。健康检查仅适用 Host 与 Bearer 校验，正常报告未初始化和初始化完成两种状态，不暴露路径或令牌。核对只监听环回地址，并检查启动轮换后的令牌文件状态和权限 `0600`。
- [ ] **正式构建与生成门禁**。使用冻结契约和正式 Web、Java 生成配置。以编译与静态门禁验证泛型 `Result<T>`、DTO/VO 命名、Orval 保留包装、锁定版 `oasdiff`、Redocly 与反向夹具。生成的 MSW `3.0.6` mock 通过类型检查与实际调用，失败时按 ADR 0010 回退到 `2.15.0` 并记录证据。
- [ ] **MockMvc + 正式 Flyway / SQLite**。以 validator 和响应快照验证 200、201、未知或渠道不适用字段、不可空字段的显式 null、非法 JSON 与结构化 `Problem`。查看实际实现的公开字段值类型和对应值块，兼顾生成和序列化。对无时段计划外活动同键重放，读回一条活动及一次业务写入。
- [ ] **真实 SQLite 持久化集成测试**。以正式迁移和 MyBatis-Plus 验证路由切换，读写分别使用既定连接池，写事务采用 Spring 管理的 `IMMEDIATE`。沿用分页、乐观锁和忙锁驱逐配置，故障与并发观测归 02。以 Java 25 打包构建与 Standards 检查确认生成模型隔离、依赖和工程规范。
- [ ] **隔离进程与配置观察**。为服务和浏览器用例使用隔离的 `PLANLOOM_HOME`、规划空间、SQLite 库、端口、令牌及日志，无效隔离配置时明确失败。业务当前时刻由注入的 `Clock` 提供。核对请求一次采样、初始化后台与持久化填充的时间结果。业务日期读回与两种隔离测试时钟模式的边界由 03 验收。
- [ ] **Chromium 视觉与静态令牌检查**。以定稿 `setup` 默认态开始校准，在固定 macOS、锁定 Chromium、PingFang SC、DPR 及对应状态、数据下保留双视口重复截图、已知偏移、差异图和实测容差，并证明门槛能捕捉校准偏移。两视口各保存页面横向溢出量，期望均为 `0`。定稿视口为 1440×900 和 1366×768。新增导出的设计 PNG 检查文字完整，主题来源或导出 CSS 有变更时重导出并逐字节核对。

## 验收追踪

- 本票负责 A1、A2、A4、A5 的首批入口，G5 公共契约基线，H1③④⑬的首次创建分支，I1–I3 的首个后端与 Web 基线，J4、J5 的基础部分，J15–J17、J19、J21、J31 的首个入口。位置检查的已有目录、真实中断与重启接续交 02，`DEGRADED` 与规划空间状态交 03，MCP 专属操作的 A3 随首个正式 MCP 专属写入交付。首票不引入计时、周模板或 AI 客户端。
- 各场景按一个主入口保存 Expect Test 期望与实测结果。后续 operation 随所在票增加渠道覆盖，S5 联验冻结清单全量。业务日期推进联验接续到 S3 与 S4。
- [S1 spec](../spec.md) · [实现阶段验收清单](../../planloom-clarify/assets/implementation-acceptance.md) · [切片与自主实现规则](../../planloom-clarify/issues/22-afk-rules-and-slices.md#answer) · [冻结契约](../../../docs/contracts/openapi.yaml)
- [请求防护](../../../docs/adr/0008-local-service-launchd-and-request-protection.md) · [后端运行时与持久化](../../../docs/adr/0005-backend-runtime-and-persistence.md) · [测试基线](../../../docs/adr/0010-test-baseline.md) · [业务时钟](../../../docs/adr/0013-test-business-clock.md) · [契约生成探针](../../planloom-clarify/issues/47-contract-codegen-probe.md#answer) · [初始化探针](../../planloom-clarify/issues/25-mybatis-plus-dynamic-init-probe.md#answer)
- [正式导出与联验](../../planloom-figma-ia/assets/acceptance.md) · [初始化设计](../../planloom-figma-ia/assets/audits/planloom-setup.md) · [日计划定稿审核](../../planloom-figma-ia/assets/audits/planloom-day-plan.md)
