# 08: 记录与修改处置意愿

Status: resolved
Blocked by: 05

## What to build

用户在计划项和已关联任务的计划外活动上记录处置意愿（继续、延期、暂停、取消），表达对后续规划的决定。处置意愿不改变任务状态。Web 通过执行和计划外活动的修改写入。MCP 通过两个专属写入写入，这是 MCP 在执行侧唯一可以做的写入。两个渠道共用执行层或活动的版本，以及同字段冲突检测。未关联任务的计划外活动不能记录处置意愿，并提示「关联任务后才能记录处置意愿」。目前两条 Web 路径都会拒绝 `disposition`，两个 MCP 路由也没有实现，这一票按契约补齐。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：Web 经 `updatePlanItemExecution`、`updateUnplannedActivity`，MCP 经 `updatePlanItemDisposition`、`updateUnplannedActivityDisposition` 写入后，读回处置意愿、执行层版本和 `field_revision(disposition)`；任务状态不变。未关联任务返回 `DISPOSITION_REQUIRES_TASK`。存在有效处置意愿时取消活动关联的任务被拒。计划项不在当前计划返回 409 `PLAN_ITEM_NOT_IN_CURRENT_PLAN`。已作废的活动返回 409 `RECORD_VOIDED`。
- [x] 真实 HTTP + 打包 JAR（J13）：Web 与 MCP 交替写入同一字段时，返回同字段冲突，带双方值与来源。修改不同字段的写入可以合并。
- [x] 真实 HTTP 渠道矩阵：两个专属写入只接受 MCP，Web 调用返回 403 `CHANNEL_FORBIDDEN`。
- [x] Playwright + 打包 JAR：日计划共用详情右栏可编辑处置意愿，并显示未关联任务时的提示与同字段冲突。按 OpenPencil 画板比对「同字段冲突_处置意愿」。
- [x] 设计与 API 对账记录在 `api-coverage/s3-08-*.md`。
- [x] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 处置意愿的归属说明见 [S3 spec](../spec.md) 实现决策「复盘」。S4 的 Plan Tomorrow 依赖这项写入。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) J13、A3。
- [执行记录和复盘](../../planloom-clarify/issues/04-execution-and-review.md) Q3、Q8 · [复盘状态与跨页交互](../../planloom-clarify/issues/42-day-review-state-variants.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `execution`。


## Comments

- **Verified** · `disposition.spec.ts` 通过打包 JAR 验证两条 Web 和两条 MCP 写入路由。读回处置意愿、承载版本、`field_revision(disposition)`、清除保留原行与重建，以及计划项删除阻断中的 `DISPOSITION`。计划项执行状态保持 `NOT_STARTED`，原任务始终为 `TODO`。过期计划项返回 409 `PLAN_ITEM_NOT_IN_CURRENT_PLAN`，作废活动返回 409 `RECORD_VOIDED`，取消有有效处置意愿的活动关联返回 409 `DISPOSITION_REQUIRES_TASK`。延期可省略日期，其余处置类型携带日期返回 400。证据见 `s3-disposition-http.json`。
- **Verified** · 同一版本域跨渠道更新。Web 后 MCP、MCP 后 Web 均观察到 409 `VERSION_CONFLICT`，当前值和拟写入值带 `DISPOSITION` 值块，真实来源记录为 Web 或 MCP。两个承载对象分别用持有旧版本的备注与问题请求验证不同字段仍可合并。相关回归 27/27。
- **Verified** · Web 调 MCP 专属路径及 MCP 调 Web 路径均为 403 `CHANNEL_FORBIDDEN`，无效 Bearer 为 401 `MCP_TOKEN_INVALID`。自主裁定遵循契约的渠道差异，未关联任务的 Web 活动修改返回 409 `DISPOSITION_REQUIRES_TASK`，MCP 专属修改返回 422 `NOT_LINKED_TO_TASK`。要解除存在有效处置意愿的关联，先清除处置意愿再解除。计划项没有独立的 MCP 编辑动作枚举，保留 MCP 读回中的 Web 动作抑制。已关联的有效计划外活动对两个渠道均提供适用的 `EDIT_DISPOSITION`。
- **Verified** · 日计划共用详情的处置意愿独立于其他反馈提交。浏览器选择暂停后用真实 MCP 写入构造冲突，截图中显示双方值、来源与待解决状态，选择自己的值后按冲突反馈中的当前版本重新提交。未关联活动显示提示。证据见 `s3-disposition-browser.json`。
- **Verified** · 完成[设计与 API 对账](../../planloom-clarify/assets/api-coverage/s3-08-execution-disposition.md)，包括画板 `0:23352`、`0:54594`、`0:24915` 与 Components 的 `Status/Save`（`0:1776`）。同字段冲突按 02 Q3 原子拒绝，独立字段请求按版本合并。未改契约、画板和既有规则。
- **Verified** · `PLANLOOM_ENFORCE_FORMAL_VISUAL=1 npx playwright test disposition.spec.ts` 通过 2/2。macOS 27.2.1、Chromium 159.0.8154.6、DPR 1 的两种视口比较右栏区域，1440×900 差 **6,442** 像素，1366×768 差 **5,535** 像素，均低于 **7,000** 门槛，双视口横向溢出 0，无视觉放行。JDK 25.0.4.1 下 Web 先构建、再验证和打包，共 33 个后端测试通过，Spotless 与 p3c 通过。新增处置意愿读回使计划外活动批读增加一条固定查询，1 条和 2 条活动查询数均从 2 变为 3，单一连接数保持 1。
