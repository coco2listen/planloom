# 前端配套采用 TanStack Router/Query、React Hook Form + Zod、date-fns 与 Recharts

前端是 React + Vite + TypeScript，组件层与样式已由 [ADR 0003](0003-ui-component-layer-and-token-chain.md) 确定。本文确认其余配套库，均须与 shadcn/ui 兼容；精确版本见 [技术选型确认](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/13-tech-selection.md) 第二轮 Q15，选型依据见 [前端技术栈检索](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/10-research-frontend-stack.md)。

- 语言：TypeScript 锁 6.0.x（直接用 `typescript` 包，不用别名包）。
- 路由：TanStack Router 文件路由。日期、筛选与统计范围放在带类型校验的 search params，页面状态不另建全局 store。
- 服务端状态：TanStack Query v5，全局 `networkMode: 'always'`，mutation 不自动重试，同一对象的自动保存用 `scope.id` 串行。
- 表单：React Hook Form + Zod，各 feature 手写 Zod 校验并复用模块内规则。
- 日期：date-fns 4 + `@date-fns/tz` + `zhCN`，只做格式化与展示；业务日期与业务日起止时刻取后端返回值，见 [ADR 0001](0001-business-day-boundary.md)。不引入 Temporal。
- 图表：Recharts 3，经 shadcn `chart` 使用。
- 请求层：各 feature 使用 `lib/http.ts` 的共用 fetch 请求函数处理 CSRF 请求头和错误转换，接口代码遵循 [ADR 0014](0014-openapi-as-design-document.md)。

## Consequences

- 已定的自动保存、版本冲突、幂等重试与服务恢复规则不因前端库改变；mutation 不自动重试是为了不与幂等键表和用户可见的「结果待核实」状态冲突。
- 前端不推导业务日界，日期库没有承担业务日期计算的职责。
- 未确认任何全局客户端状态库，`store/` 不预先创建，需要时另行决定。
- 浏览器基线只有 macOS Chrome 与 Playwright Chromium；不安排 Safari 人工或 WebKit 自动化测试，未验证时不宣称 Safari 兼容。

## Considered Options

- TanStack Router 之外的 React Router：search params 的类型校验与文件路由生成不如 TanStack Router 完整，而日期与筛选状态大量依赖 search params。
- Day.js、Luxon 或 Temporal：`react-day-picker` 10 已依赖 date-fns 4 与 `@date-fns/tz`，再引入第二套日期库会重复；业务日期不在前端计算，Temporal 没有收益。
- Zustand、Redux：当前没有需要全局客户端状态的场景，未引入。
