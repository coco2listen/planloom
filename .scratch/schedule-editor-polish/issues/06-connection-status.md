# 06: 顶栏连接状态改为图标加文字

**What to build:** 顶栏的连接状态不再显示圆点。连接正常时显示中性灰色的云朵加对勾图标和「已连接」，看起来和「设置」是同一组；「服务异常」用琥珀色图标加文字；「服务不可用」显示为浅红底胶囊，内含断开的云朵图标。点击后仍然刷新状态。见 [spec](../spec.md)「连接状态」。

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] 三种状态使用 lucide 图标加文字，颜色只用设计令牌（缺少的令牌补进主题文件），字号和高度与「设置」对齐
- [ ] 文字、`aria-label` 和点击刷新的行为不变
- [ ] Playwright 快照覆盖三种状态的视觉和可访问名称（沿用 `workspace-availability.spec.ts`、`settings-sections.spec.ts`）
- [ ] 通过 FigCraft MCP 更新 `components.figcraft`「导航」页的 `Shell / 主导航` 三种连接状态，并同步各功能设计文件中的导航本地副本
