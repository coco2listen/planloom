# 03: 删除 HTML 只读快照

**What to build:** 彻底删除 HTML 只读快照：界面、后端、生成触发、数据表、错误码、术语和 ADR 规则都去掉。删除后，设置页的「数据与快照」只剩规划空间。用户磁盘上已有的快照文件不删。详见 [spec](../spec.md)「删除 HTML 只读快照」和[快照示意页](https://claude.ai/artifact/F9GfiHcdeZoSEF3EAqEKTi)。

**Blocked by:** 02

**Status:** ready-for-agent

- [ ] 删除后端的快照模块：
  - 各业务服务在提交后触发重新生成的调用；
  - 服务启停时的快照生成和回执。
- [ ] 删除前端的快照功能模块和相关路由，从设置页移除快照区块。
- [ ] 新增 Flyway 迁移，执行 `DROP TABLE snapshot_state`。**执行前必须再次取得用户确认**；如果本文件 `## Comments` 中已有用户对这一具体操作的书面授权，则以该授权为准。
- [ ] 删除与快照相关的 `Problem` 错误码，并更新 `openapi.yaml`。
- [ ] 删除 GLOSSARY 中只服务于 HTML 快照的词条，修订 ADR 0008 中的快照写入规则。
- [ ] 删除 `SnapshotStateTransactionTest`、`snapshot*.spec.ts` 及其基线。
- [ ] 计划版本、草稿修订、容量快照和 `SNAPSHOT_IMMUTABLE` 触发器保持不变，相关的现有测试全部通过。
- [ ] 在发布说明中提示用户：已有的快照文件可以手动删除。
