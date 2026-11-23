# 06: 顶栏连接状态改为图标加文字

**What to build:** 顶栏的连接状态不再显示圆点。连接正常时显示中性灰色的云朵加对勾图标和「已连接」，看起来和「设置」是同一组；「服务异常」用琥珀色图标加文字；「服务不可用」显示为浅红底胶囊，内含断开的云朵图标。点击后仍然刷新状态。见 [spec](../spec.md)「连接状态」。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 三种状态使用 lucide 图标加文字，颜色只用设计令牌（缺少的令牌补进主题文件），字号和高度与「设置」对齐
- [x] 文字、`aria-label` 和点击刷新的行为不变
- [x] Playwright 快照覆盖三种状态的视觉和可访问名称（沿用 `workspace-availability.spec.ts`、`settings-sections.spec.ts`）
- [x] 通过 FigCraft MCP 更新 `components.figcraft`「导航」页的 `Shell / 主导航` 三种连接状态，并同步各功能设计文件中的导航本地副本

## Comments

由 [PR #13](https://github.com/coco2listen/planloom/pull/13) 闭合。Chromium 快照覆盖三种图标、颜色、可访问名称及刷新恢复。异常和不可用在 735、760、1440 像素下的水平溢出为 0。已核对 FigCraft 共享导航与相关本地副本。
