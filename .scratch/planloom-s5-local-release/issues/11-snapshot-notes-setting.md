# 11: 关闭「包含备注与反馈」

Status: needs-triage
Blocked by: 08

## What to build

不希望备注和反馈出现在快照里的用户，关闭「包含备注与反馈」后，对应内容会从离线文件中真正移除。隐私提示仍会说明任务和目标名称等内容可能包含私人信息。`updateSnapshotSettings` 标记关闭备注类失效，并与永久删除类失效分开记录，保留最早失效时刻，推进 `invalidation_seq`。替换文件前如果依据已过期，就重新生成。

## 验收条件

- [x] 关闭后快照文件的实际字节中不含备注和反馈文本，隐私提示仍在。
- [x] 生成过程中途关闭备注（在替换前让依据过期），最终文件不含备注。
- [x] `updateSnapshotSettings` 不产生变更历史。
- [x] 生成失败时，已失效的旧文件按 08 票的规则显示 `REMOVED` 或 `RESIDUE`。
- [ ] 设置切换的两个 Playwright 视口均未通过正式画板像素门禁。

## 验收追踪

- 用户故事 20、22。
- [S5 spec](../spec.md)「离线内容」「永久删除与残留」。


## Comments

- 实现决定。按 `PATCH /api/snapshot/settings` 保存开关与版本。由同一写事务调用 `SnapshotStateService.markStale(NOTES_EXCLUDED, now)`，提交后调用 `SnapshotService.refreshAfterCommit()`。幂等键重放回读状态，不追加写入，也不触发生成。内部操作与单字段修订用于幂等和版本冲突来源，快照设置不进入变更历史 API。
- Verified · 打包服务从 Web 设置关闭开关后，正式 HTML 的实际字节移除计划备注、计划外活动备注、执行位置、问题和快捷反馈文本。任务及目标名称仍显示，保留离线文件的隐私提示。重新打开只保存配置，文件和最近成功时刻未变。原键重放返回 200，同键改请求返回 422，旧版本改写返回 409 和字段来源。见[实际文件与 HTTP 快照](../../../web/tests/expected/snapshot-notes-setting.json)。
- Verified · 在生成已读旧设置、刚写完临时文件时，以 JDI 暂停真实进程并提交 PATCH。暂停期间正式文件和旧临时文件仍含备注。恢复后旧临时文件被淘汰，下一次待发布文件、正式文件均无备注，两个请求成功。见[并发快照](../../../web/tests/expected/snapshot-notes-publication.json)。
- Verified · 隔离实例模拟生成数据读取失败。已失效的旧文件可移除时返回 200 `REMOVED`，通过 macOS `uchg` 阻止移除时返回 200 `RESIDUE` 和真实路径，开关均已关闭。后者同时保留早先的永久删除原因及最早时刻，失效序号继续推进。见[旧文件结果](../../../web/tests/expected/snapshot-notes-failed.json)。
- Verified · Playwright 键盘切换后读回实际设置，1440×900 与 1366×768 的横向溢出均为 0。丢弃已提交 PATCH 的浏览器响应后，开关与手动生成先锁定，完成 GET 回读后显示已保存的值，可继续操作。见 [HTTP 与溢出期望](../../../web/tests/expected/snapshot-notes-setting.json)和 [回读快照](../../../web/tests/expected/snapshot-notes-readback.json)。
- Failed · 只读加载用户确认且经正式 Figma 复验逐像素一致的 OpenPencil 导出，比对 `CURRENT` 且备注已经关闭的快照卡区域。1440×900 与 1366×768 均差 12,040 像素，门槛为 3,000 像素。同状态重复截图相差 0 像素，浏览器截图平移 4 像素后相差 12,672 像素。可见差异包括卡片高度、生成记录布局、复制控件和独立的橙色隐私提示。验收基线仍要求两个视口通过。见 [视觉期望](../../../web/tests/expected/snapshot-notes-off-board.json)及 [设计来源](../../planloom-clarify/assets/api-coverage/s5-11-snapshot-notes.md)。证据目录为 `/tmp/planloom-s5/evidence/snapshot-notes-design/`。
- 2026-11-21 · 评审修复决定：提交 API 增加契约的 Zod 约束，与读取和生成的契约描述一起按工程规范校正。共用窗口读取 Service 保留 SQLite 只读边界。
