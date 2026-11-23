# 10: 主导航采用页面底色

**What to build:** 主导航采用页面底色。按 [spec](../spec.md)「修订：单页网格改版」及对应画板验证。

**Blocked by:** 09

**Status:** resolved

- [x] 连接正常与服务不可用时，主导航底色均与画板页面底色一致，保留导航内容与行为。
- [x] 检查受影响的视觉基线。

## Comments

两种连接状态均从同一页面底色令牌读取底色，作息页窄屏将主导航排列为三列两行。375px Chromium 快照记录暖白 rgb(250, 247, 242) 和横向溢出 0。检查了任务、目标、规则和任务详情的画板对照区域，它们从 y=56 开始。作息周矩阵使用单独的全屏基线。见 [公共状态回归](../../../web/tests/schedule-public-states.spec.ts)和[作息视觉回归](../../../web/tests/schedule-visual.spec.ts)。
