# 08: 快照发布协议：失效序号、互斥与中断恢复

Status: resolved
Blocked by: 07

## What to build

快照生成失败时，用户能看到旧文件已移除、仍有残留，还是结果尚未确认。Planloom 重启后会重新检查遗留的快照失效和受控临时文件。

所有入口共用一个串行生成流程：

1. 先取得生成锁，再读取一份一致的快照，内容包括数据和 `invalidation_seq`。
2. 在写事务之外生成临时 HTML。
3. 进入短 `IMMEDIATE` 写事务复核序号。序号未变，就在同目录原子替换文件并清除失效。序号变了，就丢弃临时文件，重新读取并生成。

SQLite 写锁使生成与失效标记互斥。按工程规范拆分 Bean：业务事务里只调用失效标记，提交后进入统一刷新。后续触发票和删除票都使用这个刷新入口。

失败与异常处理：

- 生成失败时记录失败，尽力移除已失效的旧文件，结果为 `REMOVED` 或 `RESIDUE`。未失效的旧文件可以保留。
- 手动生成等待超时、但生成仍在进行时，按契约返回，不记作生成失败。重试清理也走 `generateSnapshot`。
- 替换成功但事务提交失败时，保守保留失效状态，服务启动时复核，并清理受控临时文件。
- 只处理应用管理的快照。

## 验收条件

- [x] 实测生成与失效标记互斥，旧结果不会覆盖新结果。
- [x] 进程退出分别发生在替换前、替换后提交前、提交后三个点，启动后状态正确。另外单独验证文件替换成功但提交失败的情况，以及启动时的恢复。
- [x] 生成失败后旧文件移除成功（`REMOVED`）与移除失败（`RESIDUE`）的对比、手动等待超时、重试后恢复。
- [x] 清理受控的临时 HTML 和备份临时文件，用户自行复制的文件不受影响。原子替换不可用时有明确结果。
- [x] 每个场景都以数据库中的保守状态和实际文件作为证据。

## 验收追踪

- 用户故事 22、23。
- [S5 spec](../spec.md)「快照发布与中断」 · [数据库设计 `snapshot_state`](../../../docs/design/database/schema.md#snapshot_state) · [代码结构](../../../docs/engineering/code-structure.md)。

## Comments

- 实现决定。业务写事务调用 `SnapshotStateService.markStale` 叠加原因并记录最早的时刻，每次标记推进序号。提交后调用 `SnapshotService.refreshAfterCommit`，手动生成、自动刷新和启动恢复共用生成锁与发布流程。HTML 在事务外写入同目录的临时文件，按一致读取的序号在短 `IMMEDIATE` 事务内复核、替换并清除失效。SQLite 拒绝提交时显式回滚，已替换的文件与数据库保留的失效记录由重启重新核实。
- Verified · 并发和手动等待。Playwright 请求挂起实际打包服务。先提交失效后，旧临时文件被丢弃，正式文件保持旧字节到新内容准备完成。复核后暂停实际发布事务，第二连接的 `BEGIN IMMEDIATE` 得到 `database is locked`。手动请求等待上限后返回 409 `SNAPSHOT_GENERATION_IN_PROGRESS`，数据库没有生成失败，原请求恢复后成功发布。见[序号重读](../../../web/tests/expected/snapshot-publication-invalidation.json)、[互斥与超时](../../../web/tests/expected/snapshot-publication-mutex.json)。真实 Spring / SQLite 另外验证了[两项原因、最早时刻及业务回滚](../../../server/src/test/resources/expect/snapshot-invalidation.snap)。
- Verified · 中断和提交失败。向真实打包进程发送 SIGKILL，位置分别为替换前、替换后提交前、提交后。独立 SQLite 连接和磁盘文件在重启前后分别验证。延迟外键约束使 SQLite 在文件已替换后拒绝 COMMIT，服务返回 500 `IO_ERROR` 和 `STALE`，保留失效原因。去除故障后重启重新生成并清除失效。见[替换前](../../../web/tests/expected/snapshot-publication-crash-before-replace.json)、[替换后](../../../web/tests/expected/snapshot-publication-crash-after-replace.json)、[提交后](../../../web/tests/expected/snapshot-publication-crash-after-commit.json)、[拒绝提交](../../../web/tests/expected/snapshot-publication-commit-failed.json)。
- Verified · 失败、文件清理和原子替换。用真实数据库读取失败及 macOS `uchg` 分别观察 `REMOVED` 和 `RESIDUE`，解除故障后手动重试成功。只在隔离运行时让快照的 POSIX `rename` 返回 `EXDEV`，JDK 报原子替换不可用，旧文件逐字节保留。替换前崩溃遗留的临时 HTML 随重启清理，类似命名的用户副本保留。升级备份仍由 03 号票的升级恢复流程按授权和文件身份清理。本票复跑该流程，真实备份清理后手工备份字节保持不变。见[移除、残留与重试](../../../web/tests/expected/snapshot-publication-failure.json)、[原子替换](../../../web/tests/expected/snapshot-publication-atomic-unavailable.json)、[升级备份恢复](../../../server/src/test/runtime/setup_upgrade_recovery.expected.json)。
- 环境与证据。macOS 27.2.1 arm64、JDK 25.0.4.1、Node 24.22.3、Chromium，使用独立 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`、规划空间及端口。8 个 Playwright 场景通过，投影保存在上述版本化期望中，运行日志在 `/tmp/planloom-s5/evidence/08/`。HTTP 用例以独立 SQLite 写事务构造删除交错，实际业务删除和关闭备注入口分别由后续票据联验。
- 2026-11-21 · 全量并跑出现 `apiRequestContext.fetch: Timeout 10000ms exceeded.`，请求由 JDI 测试主动暂停。只为这组受阻断点测试给出 30 秒请求余量。生成服务的实际等待与超时行为继续用原期望验证。
