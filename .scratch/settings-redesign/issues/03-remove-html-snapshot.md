# 03: 删除 HTML 只读快照

**What to build:** 彻底删除 HTML 只读快照：界面、后端、生成触发、数据表、错误码、术语和 ADR 规则都去掉。删除后，设置页的「数据与快照」只剩规划空间。用户磁盘上已有的快照文件不删。详见 [spec](../spec.md)「删除 HTML 只读快照」和[快照示意页](https://claude.ai/artifact/F9GfiHcdeZoSEF3EAqEKTi)。

**Blocked by:** 02

**Status:** resolved

- [x] 删除后端的快照模块：
  - 各业务服务在提交后触发重新生成的调用；
  - 服务启停时的快照生成和回执。
- [x] 删除前端的快照功能模块和相关路由，从设置页移除快照区块。
- [x] 新增 Flyway 迁移，执行 `DROP TABLE snapshot_state`。**执行前必须再次取得用户确认**；如果本文件 `## Comments` 中已有用户对这一具体操作的书面授权，则以该授权为准。
- [x] 删除与快照相关的 `Problem` 错误码，并更新 `openapi.yaml`。
- [x] 删除 GLOSSARY 中只服务于 HTML 快照的词条，修订 ADR 0008 中的快照写入规则。
- [x] 删除 `SnapshotStateTransactionTest`、`snapshot*.spec.ts` 及其基线。
- [x] 计划版本、草稿修订、容量快照和 `SNAPSHOT_IMMUTABLE` 触发器保持不变，相关的现有测试全部通过。
- [x] 在发布说明中提示用户：已有的快照文件可以手动删除。

## Comments

2026-11-23，用户对本工单执行 `DROP TABLE snapshot_state` 的范围明确答复「仅授权在临时测试数据库中执行」。

## Answer

- 临时规划空间的 V6 → V7 启动升级和中断恢复通过。升级后 `snapshot_state` 已移除，已有 HTML 文件的内容保留，启停无快照回执。SQLite 对比确认 8 个 `SNAPSHOT_IMMUTABLE` 触发器定义一致。现用规划空间未执行迁移。
- 打包服务上的三个旧 API 均返回 404，规划空间读取返回 200。默认 Playwright 回归通过 168 项，审查修订后另用打包 JAR 复测了 20 项设置、删除和权限流程。默认跳过的目标与任务删除弹窗严格视觉检查在改动前的 `40b0bedb` 上出现同样的尺寸差异，本票保留原基线。
- 后端 67 项测试、本地 18 项测试、Web 类型检查和 OpenAPI 校验通过。[发布说明](../../../local/release/RELEASE-NOTES.md)已纳入发行打包脚本。
