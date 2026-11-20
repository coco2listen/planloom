# 24: 前端组件库与 UI 相关选型确认

Type: grilling
Status: resolved
Blocked by: 10

## Question

基于 [前端技术栈检索](10-research-frontend-stack.md) 的结论，只确认直接影响核心页面组件可实现性或交互形态的选择：组件库及其底层原语（检索推荐 shadcn/ui `-b radix`）、样式与主题方案（Tailwind v4，OpenPencil tokens 接入 shadcn 主题）、日计划时间轴自研还是采用现成日历组件（检索未确认 FullCalendar 能否表达超过 24:00 的时段与不拆分的跨天事件）。每项一篇 ADR；npm 版本按官方 registry 复核。路由、请求、表单、日期、图表等不影响效果图的配套库仍由 [技术选型确认](13-tech-selection.md) 决定。本 ticket 从「技术选型确认」拆出，使 [核心页面效果图](16-core-page-visuals.md) 不必等待 MCP 传输探针。

## Answer

已解决。组件层采用 shadcn/ui（Radix）+ Tailwind v4，OpenPencil token 是唯一主题来源，界面字体为 PingFang SC 唯一字体族，只做浅色主题（[ADR 0003](../../../docs/adr/0003-ui-component-layer-and-token-chain.md)）；图标 `lucide-react`；日期选择器 shadcn Calendar；`day-plan` 为计划项列表 + 自研比例缩略时间轴，不做拖拽，不引入日历库（[ADR 0004](../../../docs/adr/0004-self-built-mini-timeline.md)）。路由、请求、表单、全局日期库、图表等配套库仍由 [技术选型确认](13-tech-selection.md) 决定，本 ticket 未留下需要它推翻的冲突。

### 第一轮（已确认）

版本核对（2026-11-15，`npm view --registry https://registry.npmjs.org`）：`shadcn` 4.23.0、`radix-ui` 1.8.1、`@base-ui/react` 1.9.0、`tailwindcss` 4.3.5、`@tailwindcss/vite` 4.3.5、`react-day-picker` 10.0.2，与 [前端技术栈检索](10-research-frontend-stack.md) 一致。

1. **组件库**：采用 shadcn/ui + Tailwind v4。OpenPencil 定稿的 Components 页是组件视觉验收标准，OpenPencil token 是设计值的唯一来源；允许在前端做必要的语义变量映射以兼容 shadcn 的 CSS 变量约定，但不维护两套独立主题值。
2. **OpenPencil 组件导出**：`--framework react` 导出的组件只用于对照和参考，不提交生成代码；组件经 shadcn CLI 添加后按定稿设计调整。Radix / Base UI 底座下一轮确认。
3. **暗色模式**：只实现浅色主题，不做暗色模式（已列入 map 的 Out of scope）。
4. **日计划时间轴形态**：按开始时刻排序的计划项列表 + 比例缩略时间轴。
   1. 计划项列表承担主要信息展示和操作，1440×900 首屏尽量完整展示 5 个计划项。
   2. 缩略时间轴只读展示作息色带、固定占用、计划项分布和当前时刻。
   3. 点击缩略轴中的计划项，定位到列表中的对应条目。
   4. 跨午夜计划项保持一个完整条目，不拆分。
   5. 缩略轴的时间比例遵守业务日界与 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md) 的夏令时规则，不假设业务日实际时长恒为 24 小时。
   6. 本轮只确认交互形态，不决定使用日历库还是自行实现。
5. **时段修改方式**：不支持拖拽或拉伸修改时段；通过计划项编辑表单修改起止时间，沿用已确认的自动保存、排程冲突提示与版本控制机制；不为拖拽引入依赖。
6. **ADR 拆分**：两篇。ADR 0003 记录 shadcn/ui、最终选定的组件底座、Tailwind v4 与 OpenPencil token 主题链路，底座确认后定稿；ADR 0004 记录日计划时间轴的技术实现与取舍，完成日历库与自研方案比较后定稿。

### 第二轮（已确认）

7. **组件底座**：Radix 为统一底座，`npx shadcn@latest init -b radix`（官方 registry 当前 `shadcn` 4.23.0、`radix-ui` 1.8.1）。OpenPencil 导出的 React 代码只用于对照，不进仓库。不主动混用 Base UI；只有确实需要 Radix 不提供的组件时才单独评估替代方案，不为跟随 shadcn 新默认值迁移已有组件。
8. **token 链路**：
   1. OpenPencil `.fig` 中的设计变量是具体主题值的唯一来源。
   2. 优先按 Tailwind v4 与 shadcn 的语义命名空间设置变量，包括颜色、圆角、间距和字号。
   3. 用 `openpencil tokens docs/design/frontend/planloom.fig --format tailwind` 生成 `docs/design/frontend/tokens/theme.css`，纳入版本控制。
   4. 前端在 Tailwind 导入之后引入生成的主题文件。
   5. 不维护第二套手写的颜色、圆角、间距或字号具体值。
   6. shadcn 需要 `--chart-1`、`--radius` 等兼容变量时，允许独立维护只含引用关系的别名文件，不写具体值。
   7. 移除 shadcn 初始化生成的重复主题值与暗色模式配置，但不机械删除组件仍依赖的基础样式、动画、变量或功能性 CSS。
   8. 主题替换后，须确认 Button、Dialog、Popover、Select、Tabs、Calendar 等已选核心组件能正常渲染。
   9. 发现设计令牌缺失时，先在 OpenPencil 补齐再重新导出，不在前端硬编码补值。
   10. 生成一致性的自动校验交给 [自主实现规则与交付切片](22-afk-rules-and-slices.md) 决定。

   字体渲染与字体文件解析不在本题锁定，等待独立排查结果。
9. **图标库**：采用 `lucide-react`（官方 registry 当前 1.73.0）。ChatGPT 效果图提示词与 OpenPencil 设计统一采用 Lucide 风格线性图标；尺寸、线宽、间距与颜色由 Components 页统一规定。
10. **日期选择器**：采用 shadcn Calendar，以实际 registry 安装的 DayPicker 版本和 API 为准（当前 `react-day-picker` 10.0.2）。
    1. 使用简体中文 `zhCN` locale。
    2. 一周从周一开始。
    3. 展示遵守规划空间配置的 IANA 时区，不依赖浏览器默认时区。
    4. 选择结果作为业务日期标签 `YYYY-MM-DD` 处理，不经 UTC 转换推断业务日期。
    5. 业务日界仍由服务端与 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md) 决定，Calendar 不自行计算 04:00 归属。
    6. 支持日计划的单日选择，以及作息例外与规则适用范围的日期区间选择。
    7. 不因 DayPicker 的内部依赖提前决定全项目使用 date-fns；全局日期库交给 [技术选型确认](13-tech-selection.md)。
    8. DayPicker v10 的包名与导入路径以实际安装结果为准，不混用旧版示例。
11. **缩略时间轴实现**：自研，不引入 FullCalendar 或其他完整日历库，取舍见 ADR 0004。FullCalendar v7.1.5 的核实依据（源码阅读与官方文档，未实际渲染）：`slotMaxTime: '28:00:00'` 可设，跨午夜事件在单列中为一整块；timegrid 为 MIT，位于 `@fullcalendar/react/timegrid`，peer 依赖 `temporal-polyfill`；时间按墙上时钟计算，夏令时日仍画 24 个墙上小时；官方示例引入的 `skeleton.css` 含 158 处 `!important`，z-index 固定。
    1. 只读展示作息色带、固定占用、计划项分布和当前时刻，支持点击定位计划项。
    2. 业务日起止时刻由后端返回，前端按真实时间差计算比例位置，不自行推导业务日界。
    3. 正常日、夏令时过渡日与日界调整后的过渡日，比例都采用该业务日实际经过的时长。
    4. 夏令时重复和跳过的本地时刻须正确标识，不产生含糊的时间标签。
    5. 跨午夜计划项在主体列表中保持完整条目。
    6. 计划项跨过当前业务日边界时，缩略轴只绘制落在当前业务日范围内的部分，不改变计划项的日期归属或完整记录。
    7. 不提供拖拽、拉伸、直接编辑或自动排程能力。
    8. 样式复用 OpenPencil 生成的设计令牌，按定稿 Components 页实现。

### 第三轮（已确认）

12. **界面字体**：PingFang SC 是唯一界面字体族。
    1. Web 端使用 `font-family: "PingFang SC", -apple-system, sans-serif`，直接调用 macOS 系统字体，不随项目打包字体文件。
    2. OpenPencil CLI 暂时锁定 `0.16.0`，用已验证的预加载方式注册本机 PingFang SC。
    3. 预加载脚本可以纳入仓库，但不提交 PingFang 字体文件，也不依赖写死的个人电脑绝对路径；须明确记录使用内部 API `fontManager.markLoaded` 的兼容性风险。
    4. Components 页用到的 Regular（400）、Medium（500）、Semibold（600）及其他实际字重，须逐项验证中文、英文和数字的渲染结果。
    5. HTML 导入时须正确解析字体族名，剥离错误保留在字体名数据中的外围引号；正常 CSS 中 `font-family: "PingFang SC"` 的引号合法，不得误删。
    6. OpenPencil 导出后必须检查文字完整性；CLI 成功退出不等于文本已渲染。
    7. ChatGPT 效果图提示词统一要求 macOS PingFang SC 风格；OpenPencil Components 页统一字号、字重、行高与间距。
    8. 设计 PNG 与实际 Web 截图使用相同的字体族和已验证字重。Pixelmatch 测试固定截图尺寸、DPR、测试系统与浏览器环境，容差按实测结果标定，不要求不同渲染引擎逐像素相同。
    9. OpenPencil 升级导致内部 API 失效时，先重新验证字体加载；不自动升级，不静默替换字体。
    10. 不把在线下载 `Noto Sans SC` 作为正式导出链路。

    验证范围（OpenPencil 0.16.0，本机 headless 导出，探针记录见 [font-probe](../assets/font-probe/README.md)）：
    - **Verified**：PingFang SC Regular（400）的中文、英文、数字及 `%`、`·`、`–` 渲染完整，无字体替换警告（`pre3-regular-digits.png`）；`Inter` 使用 OpenPencil 自带字体无需联网。
    - **Unverified**：Medium（500）、Semibold（600）及其他字重；桌面版 OpenPencil 读取系统字体；在线下载 `Noto Sans SC` 时整行静默缺失的原因。
    - 已知问题：HTML 导入只去掉双引号，`font-family:'Inter'` 会把单引号留在字体名里，导致整行不画；`openpencil fonts` 检查前关闭在线字体，报告不代表导出结果；字体缺失时不回退，整行不画。

### 对其他 ticket 的影响

- [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md)：字体要求写入其正文的验收条件。
- [核心页面效果图](16-core-page-visuals.md)：提示词设计输入追加浅色主题、Lucide 风格图标、PingFang SC 风格、`day-plan` 列表 + 缩略时间轴形态与不做拖拽（见其 Comments）。
- [技术选型确认](13-tech-selection.md)：DayPicker 依赖 date-fns，但全局日期库仍由该 ticket 决定；须确认配套库与 Radix 底座、Tailwind v4、`react-day-picker` 10 兼容。
