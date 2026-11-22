# 组件层采用 shadcn/ui（Radix）+ Tailwind v4，OpenPencil token 是唯一主题来源

> **工具链迁移（2026-11-22）**：设计工具由 OpenPencil `0.16.0` 迁移到 FigCraft `0.18.1`。下文与 OpenPencil 绑定的操作细节由本节取代，组件层与令牌链的决策不变；历史正文保留以便追溯。
>
> - **CLI 与 MCP**：`figcraft-cli` 全局安装在 `~/.local/bin/figcraft-cli`（0.18.1）。项目级 MCP 见 `.mcp.json`（Claude Code）与 `.codex/config.toml`（Codex），以 `mcp --attach 7979` 连接用 `--control 7979` 启动的 FigCraft App；不属于全局 MCP 配置。
> - **令牌导出**：FigCraft 0.18.1 的 `variable.export` 支持 `tailwind` 格式（经 `figcraft-cli run` 或 MCP `run_command` 调用），可重新生成 Tailwind v4 主题。实测 `planloom.fig` 导出 111 个令牌，与版本控制的 `theme.css` 令牌集合一致；其中 5 个令牌写法不同，分 3 类：`--color-overlay` 写作 `0.10`（原 `0.1`，等价）、`--font-weight-normal/medium/semibold` 输出 `400px/500px/600px`（应为无单位数值）、`--font-sans` 输出 `" PingFang SC , …"`（引号包住整个字体栈）。文件头为 `@import "tailwindcss"` 与 `@theme static`，也与现有 `@theme` 的引入方式不同。在副本上实测：把三个 `font-weight/*` 变量的作用域设为 `FONT_WEIGHT` 后，导出为无单位数值；`font/sans` 即使去掉值内的引号，仍被整串加引号，需后处理或上游修正。因此 `theme.css` 暂不直接替换：先决定在后处理脚本中归一化、修正变量作用域，还是等上游修正；替换前须逐令牌 diff，并验证字重与字体栈在前端生效。
> - **字体**：FigCraft CLI 自行索引 macOS 系统字体，`planloom.fig` 的 `info` 报告无缺失字体，PingFang SC 可用。OpenPencil 锁定 `0.16.0` 与 `fontManager.markLoaded` 预加载脚本不再适用，相关脚本已删除。FigCraft 对缺失字体会回退绘制并报告 `missingFonts`，导出成功仍不代表字体正确，每次导出都要检查文字完整性。
> - **组件对照代码**：用 FigCraft 的 `inspect.code`（React 等）读取组件代码作对照；生成代码同样不进仓库，组件仍一律经 shadcn CLI 添加后再按定稿调整。
> - **数字样式**：维持既有画板的比例数字，前端不加 `tabular-nums`。FigCraft 支持 OpenType 特性不等于要改设计稿；切换等宽数字属于设计变更，须单独确认并重新校准像素比对。
> - **`.fig` 兼容性**：FigCraft 以 best effort 打开 `.fig`。只读读取 `planloom.fig` 已验证为 15 页、135,501 节点、111 个变量，无导入告警；写入与另存未验证，FigCraft 的另存格式是 `.figcraft`，因此在完成读写往返验证前不得用 FigCraft 覆盖或转换 `.fig`。

页面在 OpenPencil 中定稿，Components 页是组件视觉验收标准，实现须逐像素对齐，因此组件源码要留在仓库内可改，主题值要能从设计文件直接导出。决定采用 shadcn/ui + Tailwind v4，底座统一为 Radix（`npx shadcn@latest init -b radix`）；`docs/design/frontend/planloom.fig` 中的设计变量是颜色、圆角、间距、字号等具体值的唯一来源，用 `openpencil tokens docs/design/frontend/planloom.fig --format tailwind` 生成 `docs/design/frontend/tokens/theme.css` 并纳入版本控制，前端在 Tailwind 导入之后引入。只做浅色主题；界面只用 PingFang SC 一个字体族。决策细节见 [前端组件库与 UI 相关选型确认](../../.scratch/planloom-clarify/issues/24-ui-stack-selection.md) 第一至三轮。

## Consequences

- OpenPencil 变量优先按 Tailwind v4 与 shadcn 的语义命名空间命名（如 `color/primary` 导出为 `--color-primary`，供 `bg-primary` 使用）；圆角直接定义具体值，不用 shadcn 的 `--radius` 派生公式。
- 前端不维护第二套手写主题值。shadcn 需要的无命名空间兼容变量（如 `--chart-1`、`--radius`）只能放在独立的别名文件里，内容只有引用关系（如 `--chart-1: var(--color-chart-1);`）；令牌缺失时先在 OpenPencil 补齐再重新导出。
- 替换 `shadcn init` 生成的主题时，只移除重复的主题值与暗色模式配置，保留组件依赖的基础样式、动画、局部变量与功能性 CSS；替换后须确认 Button、Dialog、Popover、Select、Tabs、Calendar 等核心组件正常渲染。
- 组件一律经 shadcn CLI 添加再按定稿设计调整；OpenPencil `--framework react` 导出的组件只用于对照（同为 `radix-ui`，`data-state` 与 props 约定一致），生成代码不进仓库。
- 不主动混用 Base UI。只有 Radix 版不提供所需组件时才单独评估替代方案，不为跟随 shadcn 新默认值迁移已有组件。
- 图标统一用 `lucide-react`，规格由 Components 页规定。
- 设计 PNG 与 Web 截图要用 pixelmatch 比对，两边必须是同一字体族和已验证字重，因此选 PingFang SC。Web 端写 `font-family: "PingFang SC", -apple-system, sans-serif`，不打包字体文件。OpenPencil CLI headless 读不到系统字体，只能经预加载脚本调用内部 API `fontManager.markLoaded` 注册本机 PingFang SC；为此 OpenPencil 锁定 `0.16.0`，升级前须重新验证字体加载，不静默替换字体。PingFang 不可再分发，字体文件不进仓库，预加载脚本不得写死个人电脑绝对路径。
- OpenPencil 缺字体时不回退、整行不画，CLI 成功退出不代表文字已渲染，每次导出都要检查文字完整性。
- 数值与日期使用 PingFang SC 默认比例数字，前端不加 `tabular-nums`：OpenPencil 0.16.0 不支持 `fontFeatures`，设计稿只能是比例数字，等宽数字会让像素比对整体错位。需要对齐的数字列用固定列宽右对齐（[OpenPencil 复现核心页面并提取设计规范](../../.scratch/planloom-clarify/issues/17-core-page-replica.md) Comments）。
- 生成文件与 `.fig` 一致性的自动校验由 [自主实现规则与交付切片](../../.scratch/planloom-clarify/issues/22-afk-rules-and-slices.md) 决定。

## Considered Options

- Ant Design 6：主题是 `ConfigProvider` 的 JS 对象并经算法派生，读不了 Tailwind `@theme`，接 OpenPencil token 要自写转换，覆盖默认外观成本高。
- Mantine 9：每种颜色至少 10 个色阶，与 Tailwind 只能经 `className` 共存，没有 token 层集成。
- shadcn 默认底座 Base UI（2026-07 起）：可用，但 OpenPencil 导出基于 Radix，现有文档与示例也以 Radix 为主；代价是个别新组件可能只在 Base UI 提供。
- Noto Sans SC 作唯一字体族：OFL 可入库，但 OpenPencil 官方链路要在线下载，实测 3 次导出中 1 次整行静默缺失；改用本地注入则同样依赖内部 API，观感也不如 macOS 原生界面。
