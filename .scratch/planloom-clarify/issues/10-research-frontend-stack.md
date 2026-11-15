# 10: 前端技术栈检索

Type: research
Status: resolved
Blocked by: None

## Question

按一手资料检索：React + Vite + TypeScript 下的组件库候选（如 shadcn/ui、Ant Design、Mantine 等），重点检查能否承接 OpenPencil 导出的 Tailwind v4 主题或 W3C 设计 token（openpencil tokens --format tailwind/dtcg）；以及路由、服务端状态与请求、表单、日期时间（含跨午夜与时区）、图表（F79 统计）库。比较后给出推荐，不做最终决定。

## Answer

详情见分支 `research/frontend-stack` 上的 `.scratch/planloom-clarify/research/frontend-stack.md`（提交 `62ced9f`，版本均按官方 npm registry 复核）。推荐（待技术选型确认 ticket 决定）：

- shadcn/ui（`-b radix`）+ Tailwind v4；TanStack Router；TanStack Query（`networkMode: 'always'`）；orval 8.48.0 精确锁定；TypeScript 锁 6.0.x；React Hook Form + Zod；date-fns 4 + `@date-fns/tz`；Recharts 3（经 shadcn chart）。日计划时间轴建议自研。
- 已实测：`openpencil tokens --format tailwind` 输出的 `@theme` 可直接替换 shadcn 主题；OpenPencil 导出的 React 组件基于 `radix-ui`，故选 Radix 而非 shadcn 新默认的 Base UI。
- TS 约束：TS 7.0 不带编译器 API，`typescript-eslint` 要求 `<6.1.0`；`openapi-typescript@7.13.0` 与 TS 6 安装冲突（`ERESOLVE`）；orval 产物不导入 `typescript`。
- 业务对应：TanStack Query mutation 默认不重试、同 `scope.id` 串行，可支撑自动保存 + 手动重试；Recharts `connectNulls` 默认 `false`，可区分「未记录」与「0」。
- 未确认：FullCalendar 能否表达超过 24:00 的时段与不拆分的跨天事件；Recharts 如何标注不完整周期。
- 交给其他 ticket：同字段冲突的响应形状（API 草案）；业务时区与「今日」边界（日计划生命周期）；`.npmrc` 用官方 registry 还是镜像（技术选型确认）。
