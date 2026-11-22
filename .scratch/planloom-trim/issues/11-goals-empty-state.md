# 11: 目标列表空状态

**What to build:** `/goals` 没有任何目标时显示空状态：已装 AI 集成提示「在 Claude 或 Codex 里说『帮我规划一个目标』」；未装提示到设置页安装 AI 集成，并说明可在任务页手动新建单个任务。见 [spec](../spec.md)、讨论记录 Q25、原型方案。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 两种状态的页面文字/可访问性快照与溢出 0 快照

## Comments
- Chromium 对比同一空目标列表的已安装与未安装 AI 集成状态，采集两个可访问性快照和溢出 0。空筛选结果会额外核对含归档对象的目标列表。
