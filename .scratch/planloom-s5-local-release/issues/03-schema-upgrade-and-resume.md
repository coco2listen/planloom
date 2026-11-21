# 03: 已有规划空间的数据结构升级与续接

Status: resolved
Blocked by: None (can start immediately)

## What to build

拥有旧版本规划空间的用户，在确认位置和源、目标数据版本后升级，之后继续使用原有数据。`useExistingPlanningSpace` 的 `UPGRADE_REQUIRED` 路径依次执行 `CHECK_LOCATION`、`BACKUP_DATABASE`、`MIGRATE_SCHEMA`、`VERIFY_DATABASE`、`REMOVE_BACKUP`：

- 用 `VACUUM INTO` 创建唯一且可识别的临时备份，并验证完整性。
- Flyway 只执行 `validate` 和 `migrate`。
- 迁移后检查完整性、外键和结构。

升级中断后，系统以真实数据库、备份和迁移历史为准，从中断位置续接，已成功的步骤不重复。仅剩清理时，`resumeSetup` 只核实并继续清理。用户已手工移除备份的，核验后完成。正式服务启动时发现旧版本，先请用户确认所需升级。较新或不可读的数据库拒绝开放业务 API，保留原数据。Web 显示升级进度和恢复提示。

已确认的测试做法：当前只有 V1 迁移，测试构建另设一个只用于测试的迁移位置（如 V2），用来构造「应用目标版本高于数据库」的场景，正式迁移集不变。

## 验收条件

- [x] 分别从检查位置、确认接入和启动入口，验证版本或位置变化后拒绝旧确认。
- [x] 备份失败时不迁移。升级失败时不开放业务 API，并报告恢复文件路径。
- [x] 成功清理备份。备份移除失败时持久化 `REMOVE_BACKUP` 步骤和备份路径，健康检查、初始化状态和 `resumeSetup` 仍可用。`resumeSetup` 只续接清理。手工移除备份后核验完成。
- [x] 迁移过程中进程退出后恢复，以及异常退出后不重复备份或迁移，均用可复现的文件与进程条件观察，并保留事前和事后证据。
- [x] 较高版本或不可读的数据库被拒绝，原文件字节不变。只处理本次升级可可靠识别的受控文件。
- [x] 升级接入前的只读检查能读到已提交的 WAL 内容，且不创建 WAL 或 SHM 文件。
- [x] 正式服务启动时发现旧版本，先确认升级。重启只在原授权仍绑定同一位置和升级版本时续接。
- [x] 升级接入不产生变更历史。同版本接入和初始化的早期恢复能力不回退。
- [x] Web 升级进度和恢复提示有 Playwright 页面快照。

## 验收追踪

- 用户故事 9、10、11、12。
- [S5 spec](../spec.md)「数据结构升级」 · [设置与初始化契约决定](../../planloom-clarify/issues/52-contract-setup-settings.md) · [初始化定稿](../../planloom-clarify/issues/40-setup-design.md)。

## Comments

- 实现决定。升级目标从打包 JAR 的 Flyway SQL 资源确定。验收只在 JAR 副本中加入 V2，另用 V3 副本验证原授权失效。正常发布包仍只含 V1。服务启动发现已配置的旧版本空间时，先在初始化页加载该位置，让用户确认源版本与目标版本。
- 实现决定。位置检查在服务内记录规范路径、文件身份和源目标版本。执行前重新读取数据库。以规划空间中的 `planloom-upgrade.json` 持久化授权、步骤、受控备份路径与文件身份。备份用 UUID 命名，以 `0600` 预留后交给 `VACUUM INTO`，打开校验并同步后才允许迁移。重启核对 Flyway 历史和真实文件，已验证、待清理时复核数据库并继续清理。启动路径以规范位置判断云同步。设计映射见[初始化升级的运行时覆盖](../../planloom-clarify/assets/api-coverage/setup-schema-upgrade.md)。
- **Verified** · 位置、版本及旧确认。实际打包服务在检查后改变已提交 WAL 中的迁移版本，或在原位置替换数据库文件，确认接入均返回 409 `SETUP_LOCATION_CHANGED`。环境配置改为复制出的空间，或把应用目标从 V2 改为 V3，重启及接续仍拒绝原授权，迁移历史为 V1。位置检查能读到 WAL 中的新名称，检查前后目录中文件的 SHA-256 投影相同。过新版本、校验和错误及物理不可读取的文件都被拒绝，原始文件字节保持一致。见[恢复与拒绝期望](../../../server/src/test/runtime/setup_upgrade_recovery.expected.json)。
- **Verified** · 备份、失败与清理。对隔离备份设置 macOS `uchg`，备份写入失败时 Flyway 历史仍为 V1。用 SQL 表名冲突触发真实迁移失败，业务 API 返回 409 并报告可读取的 V1 恢复文件。完成迁移后阻止删除，状态和重启后的 `REMOVE_BACKUP` 均为失败，记录的路径与实际文件相同。健康检查仍返回 200，业务 API 仍返回 409。保留用户放在同一路径的替换文件和旁边的手工备份。解除文件标志并手工删除原备份后，接续核验完成，清理阶段的 Flyway 迁移调用为 0。见[恢复与拒绝期望](../../../server/src/test/runtime/setup_upgrade_recovery.expected.json)。
- **Verified** · 进程中断。用 JDI 暂停实际 V2 SQL 执行后发送 SIGKILL，重启发现 V1，从迁移步骤接续，迁移调用为 1。另在 V2 已提交、校验开始前结束进程，重启直接接续校验与清理，迁移调用为 0。两种情况在清理前的备份 inode、SHA-256 与 mtime 均与重启前一致。见[恢复与拒绝期望](../../../server/src/test/runtime/setup_upgrade_recovery.expected.json)。
- **Verified** · 真实 `prod` profile 的 JAR 在隔离应用目录中启动，旧空间保持待确认，未写入、未开放业务。用户确认后原有计划外活动的名称及 ID 可读回，审计只有原先的 `START_SETUP` 与 `CREATE_UNPLANNED_ACTIVITY`，临时备份已删除。既有 `setup_http.py` 的同版本接入与 `--recovery` 初期中断回归都通过。见[正式启动与成功升级期望](../../../server/src/test/runtime/setup_upgrade.expected.json)。
- **Verified** · Playwright 使用打包服务、真实迁移线程和文件删除失败，记录确认、迁移进行中及清理失败三态。1366×768 与 1440×900 的横向溢出均为 0。清理失败可复制路径和重试，手工移除后重试进入日计划。浏览器页面、对应正式画板和差异图位于 `/tmp/planloom-s5/03-run/web-final/`，期望投影见[升级页面快照](../../../web/tests/expected/setup-upgrade-visual-observations.json)。
- 环境与范围。macOS arm64、Java 25.0.4.1、Node 24.22.3、Chromium。每轮使用隔离的 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`、数据库与端口。正式启动验收使用 `prod` profile 和隔离目录，无测试业务时钟。实际安装与 launchd 的端到端联验由发行与联验工单负责。
- 工程门槛。合入 `ca96ec73` 后重新构建。Maven `verify` 的 36 个测试全部通过，Spotless 与 p3c 检查通过。Web 构建与类型检查通过。打包 JAR 的 SHA-256 为 `ac6f76e84b4f83706cbcbd59edc4c53489ee3772e5d6bebd67150dd9ed2dcfb6`，其中正式迁移目录只有 `V1__initial_schema.sql`。升级页面同版产物和差异图另存于 `/tmp/planloom-s5/03-run/web-merged/`。
- 2026-11-21 · 评审修复决定：依据本票的中断续接与受控备份清理要求，若备份路径已存在但尚未记录文件身份，保留原文件，先持久化新的 UUID 再创建备份。仍只清理身份已核实的副本。
- **Verified** · 真实打包服务在创建备份占位文件后、写入文件身份前，用 JDI 暂停并发送 SIGKILL。旧版接续为 `BACKUP_FAILED`，Flyway 停留在 V1；修复后原 V1 与新 V2 迁移均成功，身份未核实的原路径及其内容保留。见[备份预留中断期望](../../../server/src/test/runtime/setup_upgrade_recovery.expected.json)、`/tmp/planloom-s5/03-run/reservation-red/result.log` 与 `/tmp/planloom-s5/03-run/reservation-fixed/result.log`。同一修复的 Maven `verify` 41 项通过，见 `/tmp/planloom-s5/03-run/reservation-fixed/maven.log`。
