# S1 核心闭环验收记录

实现以 `092652bd5c6d698951b0dc67ce649ac168d7f04a` 为起点，评审以第 14 票指定的 `14da5dd` 为基线。冻结的 OpenAPI 为 `1.2.0`。各项状态的含义如下。

- **Verified** 表示列出的观察已从指定的真实入口获得，并有版本控制中的期望或可复跑的命令。
- **Failed** 表示已运行，但实际观察未满足该验收条件。
- **Unverified** 表示该条件缺实测，或现有证据的入口和覆盖范围不足。

## 逐票对账

| 票 | 主入口与观察 | 仍待对账 |
|---|---|---|
| 01 初始化并读写 | **Verified** `SetupContractTest` 由真实 Spring、Flyway V1、SQLite 与 MockMvc validator 验证目录检查无落地、四步初始化、配置和日期读回，以及非法 JSON、未知字段和显式 null 的响应。**Verified** `ExecutionContractTest` 验证无时段活动的创建与读回。 | **Verified** 打包 JAR 中从 Web 初始化并记录无时段活动，PID 保持相同，刷新读回唯一活动。视觉对照见下。 |
| 02 中断接续与同版本接入 | **Verified** 完整 JAR 的 `setup_http.py` 验证同版本重启、接入后继续写入、目录逐字节不变并读到已提交 WAL、轮换 0600 令牌。`PersistenceRoutingTest` 验证读写分池、外键、五次真实 BUSY 后恢复。`setup_http.py --recovery` 实测在 V1 执行中及配置提交后切换前分别结束进程，重启接续正确。迁移进行中同参复用、异参和异址 409，最终只写一次初始化记录。 | **Unverified** 迁移报错后进程继续运行、长事务高负载和雪花 ID 回拨边界。 |
| 03 业务日期与空间状态 | **Verified** `SetupContractTest` 从测试时钟 `FIXED` 与首日界读回业务日期。 | **Verified** 独立 JAR 中 `RUNNING` 跨 04:00 切换业务日，回拨及无效文件返回 500，未来读没有固化。数据库暂不可用时健康为 `DEGRADED`，业务设置读取返回 500，规划空间路径继续返回 200。部分情况下的前端断连恢复仍 **Unverified**。 |
| 04 周模板和规划偏好 | **Verified** `ScheduleContractTest` 验证 31 天聚合、预算、待生效版本、幂等和冲突。Chromium 验证周模板 409 时规划偏好保存成功、保留输入，单独重试周模板返回 200。另一个真实 JAR 用例中，服务已写入但响应丢失。失败读回保持禁用，成功读回后保留原键和原载荷，重放 200 且不增加设置版本。 | **Unverified** 其余竞态排列。 |
| 05 作息例外 | **Verified** MockMvc 验证无效本地时刻、业务日锚点、删除重放和以新 ID 重建。Chromium 验证单日创建例外、删除后恢复周模板。 | **Unverified** Gap、Overlap、短／长过渡日锚定等全部边界。 |
| 06 活动标签 | **Verified** Chromium 验证停用引用 409 及引用日期，解除引用后停用、恢复沿用原 ID，同名恢复 409。 | **Unverified** 历史引用和所有冲突分支的完整组合。 |
| 07 创建与修改生活草稿 | **Verified** `DayPlanContractTest` 经真实 SQLite 和 validator 创建首份草稿，读回首份草稿版本及生活项。 | **Verified** 打包 JAR 做 40 次 Web 修改并经真实 MCP HTTP 读取全部 42 份修订，HTTP 200，20,627 字节，本地 12.9–17.2 ms。完整来源归并和改回基准值矩阵仍 **Unverified**。 |
| 08 发布与拒绝 | **Verified** `DayPlanContractTest` 验证拒绝 A、建立 B、拒绝针对 A 的过期发布、成功发布及同键重放，读回第 1 版。 | **Unverified** 并发发布、所有发布重校验失败与回滚分支。 |
| 09 日界和业务时区变更 | **Verified** 真 SQLite 验证 DST 23 小时业务日和 22 小时过渡日。Chromium 验证 04:00 改至 06:00 预览 1,560 分钟，确认 200 并读回待生效配置。 | **Unverified** 所有 DST 与旧预览竞争场景。 |
| 10 正式计划版本 | **Verified** `DayPlanContractTest` 验证正式项修改、无实质改动、冲突字段来源、业务日冻结与历史读回。 | **Unverified** 新增／移除的全部状态、标题固化及各变体版本差异。 |
| 11 计时生命周期 | **Verified** `ExecutionContractTest` 验证同键重放、带错旧时段 ID 和新对象不可用时旧计时保留、精确切换及并发开始。 | **Verified** Chromium 验证生活项精确停止和计划外活动计时。跨日提醒的完整交互矩阵仍 **Unverified**。 |
| 12 执行补录、修正与备注 | **Verified** `ExecutionContractTest` 验证带时段活动、跨日补录与修正、错误归属日期拒绝、备注字段版本和写入。 | **Verified** Chromium 验证与运行中或已结束时段重叠时保留输入，修正后保存首尾相接的时段。全量断连和结果待核实矩阵仍 **Unverified**。 |
| 13 执行作废与恢复 | **Verified** `ExecutionContractTest` 验证独立作废与随活动作废、重叠恢复回滚、仅恢复随活动作废时段，以及备注作废、恢复、清除。 | **Verified** Chromium 作废、恢复活动与备注。所有 Web 变体的视觉证据仍 **Unverified**。 |
| 14 核心闭环与全片门禁 | **Verified** 最终完整 JAR 和 Chromium 主链路通过，读回第 1 版正式计划与 600 秒执行时段。 | **Failed** 正式画板同数据视觉签收仍有差异。 |

## 静态门禁

- **Verified** 契约 lint、反向夹具、契约约束检查和八类注入快照。命令为 `cd docs/contracts && npm ci && npm run verify`，Python 环境安装 `requirements.txt`。
- **Verified** `OASDIFF_BIN=<oasdiff 1.38.0> bash docs/contracts/check-breaking.sh` 报告 `No changes detected`。
- **Verified** OpenPencil `0.16.0` 用 `openpencil tokens docs/design/frontend/planloom.fig --format tailwind` 重导出，`cmp` 和版本控制的 `theme.css` 逐字节一致。
- **Verified** `npm run build -w web` 生成 Orval React Query、Zod 和 MSW、Vite 生产包并执行类型检查。独立 `npm run test -w web` 用 Orval 生成的 handler 与客户端真实调用 MSW `3.0.6`，通过 1 项。

## 打包 JAR 与第 14 票

在 macOS 27.2.1、Java 25.0.4.1、Node 24.22.3、Playwright 1.65.1 的 Chromium 159.0.8154.6 运行。JAR 只监听独立环回端口，测试为每项新建配置目录、规划空间和固定业务时钟，核对 PID 并结束临时进程。以下为可复跑入口。

```sh
npm run build -w web
npm run test -w web
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
(cd server && ./mvnw clean package)
export PLANLOOM_TEST_JAR="$PWD/server/target/planloom-0.0.1.jar"
npm run test:e2e -w web -- --workers=1
python3 server/src/test/runtime/setup_http.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR"
python3 server/src/test/runtime/setup_http.py "$JAVA_HOME/bin/java" "$PLANLOOM_TEST_JAR" --recovery
```

本机 Maven 从已锁定的 3.10.0 缓存构建，实际用 `mvn -B -o -s /tmp/planloom-s1-offline.xml -Dmaven.repo.local=/tmp/planloom-s1-m2 -f server/pom.xml clean package`。Chromium 缓存在隔离的 `/tmp/planloom-s1-browsers`，首次复跑可用 `npx playwright install chromium`。本机需要在允许 Chromium 注册 macOS Mach 端口的环境中运行。

- **Verified** 最终完整套件为 Maven 5 项、Vitest 1 项、打包 JAR 与 Playwright 10 项，均零失败。浏览器套件耗时 34.0 秒。
- **Verified** `core-loop.spec.ts` 在真实 JAR 中通过。业务日期 `2026-11-20`，MCP `replaceDraft` 返回 201，草稿版本为 0，Web 发布返回 201。计时用测试时钟准确推进 600 秒，刷新后读取结束时段、`actualSeconds=600`、无运行中计时、版本历史仍为第 1 版。初始化 Cookie 到 CSRF 请求头、前后 PID、规划空间路径、版本浮层焦点与设置路径复制均在同一快照。
- **Verified** 基础防护入口验证错误 Host、Origin、CSRF、无效 Bearer 及挑战头、健康例外、MCP 访问 Web 专属 operation 拒绝。核心测试还验证 Web 访问 MCP 专属草稿入口以及无效 Bearer 对同一幂等键不降级。初始化前对 58 个已交付 operation 实发请求，错 Bearer、错 Host、渠道各 58 项，非健康跨站来源 57 项，均符合期望。
- **Verified** 六个核心画面在 1440×900 和 1366×768 的横向溢出均为 0。初始化页在两种视口以 PingFang SC 和 DPR 1 截得重复差 0 像素。人为右移一像素后都识别出 7,769 个差异像素。
- **Failed** 当前初始化画面与正式画板各有 20,493 个差异像素。正式作息、草稿、日计划、版本和设置参考图也有实测差异。差异图与计数保存为 Playwright 附件。其余同数据状态、规定字重和视觉阈值尚未定稿。双向吸附与全部滚动、键盘和防重提轨迹仍 **Unverified**。
- **Unverified** 设计稿中的初始化「位置无法访问」画板将「路径不存在」列作原因之一，冻结契约规定可创建的不存在路径为 `EMPTY`。产品按服务端状态决定能否创建。该文案与规则的差异留待设计确认，原始画板和契约保持现状。

## 评审

基于 `14da5dd` 的 Standards 和 Spec 评审确认并推动以下修复。服务只注册已实现的 operation。SQLite 忙锁应答为 `INTERNAL_ERROR`，因此不会被当成同字段版本冲突。计划项执行写入与读回移入同一个 Service 事务。修改执行时段保留未编辑端点的秒级精度，冲突中的计时修正重新读取指定的时段。作息保存结果待核实时，只有成功读回后允许重试。已把三个浏览器期望改为版本化文件。

尚存工程差异包括部分 MyBatis Mapper 注解 SQL 与手动行版本管理，以及 Web 自建的部分表单和对话框仍需对齐 ADR 中的 shadcn、React Hook Form 和生成 Zod 方案。正式视觉门禁与这些差异仍需处理。

## 实现阶段验收场景

| 清单 | S1 主入口与结果 |
|---|---|
| A1 | **Verified** 打包 JAR 错误 Bearer 返回 401，挑战头保留。MCP 进程的错误翻译由 S4 验证。 |
| A2 | **Verified** 打包 JAR 拒绝有效 MCP 访问 Web 专属写入和读取。 |
| A3 | **Verified** Chromium 以 Web Cookie 和 CSRF 提交 MCP 草稿，响应 403。 |
| A4 | **Verified** 打包 JAR 验证 Host、跨站来源、缺 CSRF，健康检查按约保留例外。 |
| A5 | **Verified** 草稿和有效作息由 MCP 和 Web 各走合法的读取路径。首片 DTO 的全部渠道专属字段 **Unverified**。 |
| B1 | **Verified** `DayPlanContractTest` 中拒绝 A 后建立同版本 B，过期 A 请求含正确的当前身份。 |
| B2 | **Verified** 核心 HTTP 用例重放同键但凭据无效，认证优先。永久删除归 S2／S5。 |
| B3 | **Verified** 打包 JAR 的 `draft-history.spec.ts` 读回完整修订。 |
| B4 | **Verified** 输出生活项标题和时间更改后计划版本。修改作息、更换标签、重新生成和名称回退的完整矩阵 **Unverified**。 |
| C1 | **Verified** `ExecutionContractTest` 两种切换失败均保留旧计时。 |
| E4 | **Verified** 真实 Spring 容器启动并验证 S1 跨模块事务。后续模块的循环依赖与回滚归对应切片。 |
| F1 | **Verified** `ScheduleContractTest` 与 Chromium 发现待生效版本基准已变化并拒绝保存。跨日界后再次保存等分支 **Unverified**。 |
| F2 | **Verified** `ScheduleContractTest` 实测 Gap 与非 24 小时业务日。完整 Overlap 与日界矩阵 **Unverified**。 |
| F5 | **Verified** 有效作息引用阻断停用。仅被历史计划引用和待生效模板引用的组合 **Unverified**。 |
| F6 | **Verified** Chromium 验证 S1 两对象部分成功与只重试失败对象。第三对象归 S2。 |
| F7 | **Verified** `ScheduleContractTest` 读回 31 天及预算、偏好。性能负载上界 **Unverified**。 |
| G2 | **Verified** `ScheduleContractTest` 验证例外删除重放与重建新 ID。统计和七类永久删除按原切片执行。 |
| G5 | **Verified** 真实响应 validator 与字段冲突快照核对 `FieldValue`。 |
| G6 | **Unverified** 同版本接入、周模板和日界写入不生成跨模块变更历史的完整对账。 |
| H1 | **Verified** 打包 JAR 初始化并发、两个退出点、只读目录检查、已初始化拒绝、同版本接入与读写。其余预览竞态及存活迁移异常 **Unverified**。 |
| H3 | **Verified** 发布及生活计划层修改。这些动作触发快照联验归 S5。 |
| I1 | **Verified** 真实 Spring、Mapper、Flyway、SQLite 验证 S1 主路径。剩余边界见逐票记录。 |
| I2 | **Verified** Orval MSW 3 生成、类型检查与调用。 |
| I3 | **Verified** Java 和 Web 生成、Jackson 和真实响应 validator。Codex 配置归 S4。 |
| J1 | **Verified** 固定时钟、跨午夜、DST Gap 与过渡日。历史非整点和 DST Overlap 等完整矩阵 **Unverified**。 |
| J2 | **Verified** 发布、草稿终态、幂等和版本隔离。完整并发发布仍 **Unverified**。 |
| J3 | **Verified** 实际时段、并发计时、拒绝重叠、首尾相接、作废和恢复。全部 DST 写入组合 **Unverified**。 |
| J4 | **Verified** Java 25 JAR、Flyway V1、无库启动、异常退出、重启与接入。 |
| J5 | **Verified** 真实约束、全局单计时与 SQLite 忙锁连接恢复。雪花回拨边界 **Unverified**。 |
| J6 | **Verified** 作息例外首末锚点与无效本地时刻。配置改动引起的全部例外组合 **Unverified**。 |
| J7、J8 | **Verified** 真实 SQLite 与浏览器验证已实现的执行状态与原子计时切换。任务依赖归 S2。 |
| J11 | **Verified** 未来读取未固化业务日，草稿 1 项及 2 项均为 9 次 JDBC prepare。日计划更大数据的查询预算 **Unverified**。 |
| J12 | **Verified** MockMvc 复核预览依据，Chromium 显示实际生效日。全部预览期间影响变化 **Unverified**。 |
| J13 | **Verified** Web 和 MCP 草稿编辑冲突、版本以及来源。全部恢复基准和去重排列 **Unverified**。 |
| J14 | **Verified** 真实浏览器刷新业务日、计时与版本。全量动作和过期切换组合 **Unverified**。 |
| J15 | **Verified** 冻结契约生成 Java 泛型和 Web 包装，真实 200、201 与 `Problem`。 |
| J16 | **Failed** 构建与运行通过，双轴评审仍有工程约定差异，见评审。 |
| J17 | **Failed** 校准与双视口溢出通过，正式画板视觉差异仍存在。 |
| J18 | **Verified** 版本浮层关闭归还焦点，设置分类键盘激活后焦点进入内容。完整吸附、防重提与所有浮层 **Unverified**。 |
| J19 | **Verified** 隔离 JAR 降级后配置路径仍可读，浏览器复制路径，位置检查无写入。全部前端断连变体 **Unverified**。 |
| J20 | **Verified** Chromium 行内恢复及同名 409。 |
| J21 | **Verified** 独立目录、端口、令牌、配置和测试时钟，非法回拨及配置返回错误。 |
| J23、J29 | S1 提供已验证健康和发布、计划层修改前置。真实 Codex 和快照验收归 S4／S5。 |
| J31 | **Verified** Chromium 用真实写入和受控响应丢失验证读回、锁定和不重复重放。全站三态和所有写入口组合 **Unverified**。 |

## 跨片归属

验收场景按[实现阶段验收清单](../planloom-clarify/assets/implementation-acceptance.md)和[第 14 票验收追踪](issues/14-verify-core-loop.md#验收追踪)登记。S2 接续 `TASK`、任务执行反馈和三对象作息写入。S3 接续 `REVIEW`、复盘、统计和历史查询。S4 在真实 Codex 中验证健康预检、401 映射、令牌轮换和 MCP 上下文。S5 联验正式安装包、全量渠道、备份升级和 HTML 快照。
