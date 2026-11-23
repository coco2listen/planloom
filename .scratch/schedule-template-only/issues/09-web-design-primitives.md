# 09: 作息页使用公共设计令牌与组件

**What to build:** 作息页使用公共设计令牌与组件。按 [spec](../spec.md)「修订：单页网格改版」及对应画板验证。

**Blocked by:** 02, 08

**Status:** resolved

- [x] 将定稿的颜色、尺寸、文字与阴影令牌接入 Web 的现有主题链路，供作息页使用。
- [x] 复用或补齐作息所需的公共状态胶囊、入口胶囊、弹窗、浮层、表单与反馈样式，保留现有调用方。

## Comments

通过 FigCraft MCP 读取公共组件库的 76 个颜色变量、17 个尺寸变量、7 个文字样式和 3 个阴影样式，接入现有 [Tailwind 主题](../../../docs/design/frontend/tokens/theme.css)。作息页、弹窗与浮层通过 [共享样式](../../../web/src/styles/design.css)使用定稿令牌。Web 生产构建与类型检查通过。
