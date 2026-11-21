# 03: 已有规划空间的数据结构升级与续接

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

拥有旧版本规划空间的用户，在确认位置和源、目标数据版本后升级，之后继续使用原有数据。`useExistingPlanningSpace` 的 `UPGRADE_REQUIRED` 路径依次执行 `CHECK_LOCATION`、`BACKUP_DATABASE`、`MIGRATE_SCHEMA`、`VERIFY_DATABASE`、`REMOVE_BACKUP`：

- 用 `VACUUM INTO` 创建唯一且可识别的临时备份，并验证完整性。
- Flyway 只执行 `validate` 和 `migrate`。
- 迁移后检查完整性、外键和结构。

升级中断后，系统以真实数据库、备份和迁移历史为准，从中断位置续接，已成功的步骤不重复。仅剩清理时，`resumeSetup` 只核实并继续清理。用户已手工移除备份的，核验后完成。正式服务启动时发现旧版本，先请用户确认所需升级。较新或不可读的数据库拒绝开放业务 API，保留原数据。Web 显示升级进度和恢复提示。

已确认的测试做法：当前只有 V1 迁移，测试构建另设一个只用于测试的迁移位置（如 V2），用来构造「应用目标版本高于数据库」的场景，正式迁移集不变。

## 验收条件

- [ ] 分别从检查位置、确认接入和启动入口，验证版本或位置变化后拒绝旧确认。
- [ ] 备份失败时不迁移。升级失败时不开放业务 API，并报告恢复文件路径。
- [ ] 成功清理备份。备份移除失败时持久化 `REMOVE_BACKUP` 步骤和备份路径，健康检查、初始化状态和 `resumeSetup` 仍可用。`resumeSetup` 只续接清理。手工移除备份后核验完成。
- [ ] 迁移过程中进程退出后恢复，以及异常退出后不重复备份或迁移，均用可复现的文件与进程条件观察，并保留事前和事后证据。
- [ ] 较高版本或不可读的数据库被拒绝，原文件字节不变。只处理本次升级可可靠识别的受控文件。
- [ ] 升级接入前的只读检查能读到已提交的 WAL 内容，且不创建 WAL 或 SHM 文件。
- [ ] 正式服务启动时发现旧版本，先确认升级。重启只在原授权仍绑定同一位置和升级版本时续接。
- [ ] 升级接入不产生变更历史。同版本接入和初始化的早期恢复能力不回退。
- [ ] Web 升级进度和恢复提示有 Playwright 页面快照。

## 验收追踪

- 用户故事 9、10、11、12。
- [S5 spec](../spec.md)「数据结构升级」 · [设置与初始化契约决定](../../planloom-clarify/issues/52-contract-setup-settings.md) · [初始化定稿](../../planloom-clarify/issues/40-setup-design.md)。
