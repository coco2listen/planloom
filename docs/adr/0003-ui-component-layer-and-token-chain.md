# 前端组件层与设计令牌

前端使用 ReUI、shadcn/ui、Radix 和 Tailwind v4。直接在 `web/` 实现和调整页面，复用仓库里的组件，在浏览器核对渲染与交互。

## 2026-11-25 修订

主题值统一维护在 [theme.css](../design/frontend/tokens/theme.css)，由 Web 样式入口引入。组件使用 Tailwind v4 的语义令牌，shadcn 兼容变量引用已有令牌。主题调整通过 CSS diff 和浏览器渲染验证。

视觉回归读取仓库中的 PNG 基线，见 [ADR 0010](0010-test-baseline.md)。设计文件与原先的导出流程见 [历史版本](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/adr/0003-ui-component-layer-and-token-chain.md)。

## 组件约定

- 优先复用已安装的 ReUI 和 shadcn/ui 组件。需要添加 shadcn/ui 基础组件时使用 shadcn CLI 的 Radix 版本。
- 调整主题时保留组件依赖的基础样式、动画、局部变量与功能性 CSS，并检查受影响的组件。
- 图标统一使用 `lucide-react`。沿用 PingFang SC 字体栈和数值、日期的比例数字。需要对齐数字时使用固定列宽并右对齐。
