# 12: 本次升级清空规划空间与全量回归

**What to build:** 在用户对本机实际规划空间位置明确授权后，清空并重新建库，走一遍首次引导；完成全量回归与 spec 中 Unverified 项的实测。见 [spec](../spec.md) Further Notes、讨论记录 Q27。

**Blocked by:** 02, 03, 04, 05, 06, 07, 08, 09, 10, 11

**Status:** ready-for-human

- [ ] 用户对实际位置的删除授权记录在本票 Comments 后才执行清空
- [ ] 全量后端、Vitest、Playwright、MCP 测试通过
- [ ] 实测从 launchd 启动时的建库、升级与搬迁耗时，以及中途被杀后的恢复，结果记录为 Verified 或 Unverified
