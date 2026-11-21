# 10: 在作息页保存复习默认间隔并只重试失败项

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

本票修改 S1 已有的作息页。用户可以在作息页修改五轮复习的默认间隔，与周模板、作息设置一起保存。三项设置各有版本、事务与幂等键，逐项显示保存结果，只重试失败的改动，保留已保存的设置。新保存的默认间隔只影响以后开启的复习序列。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`updateRepetitionSettings` 保存五轮间隔，`getSchedulePage` 读回新版本与修订来源。用旧版本保存返回 409 `VERSION_CONFLICT`，同键重放返回原结果。
- [x] 真实 HTTP 渠道矩阵：`updateRepetitionSettings` 按契约覆盖认证与渠道。
- [ ] Playwright + 打包 JAR（F6）：在作息页同时修改三项设置，构造周模板与作息设置保存成功、复习默认间隔保存失败。页面逐项显示结果，保留失败项的输入，只重试默认间隔。两对象部分保存的情形沿用 S1 证据。作息页按画板比对，并保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 26。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) F6（三对象部分）。
- [S2 spec](../spec.md) 实现决定 8 · [OpenAPI](../../../docs/contracts/openapi.yaml) `repetition` · [作息规则契约决定](../../planloom-clarify/issues/50-contract-schedule-rule.md#answer) · [作息及规则页面字段覆盖](../../planloom-clarify/assets/api-coverage/schedule-rule-repetition.md) · [S1 作息票](../../planloom-s1-core-loop/issues/04-save-week-template-and-preferences.md)。
- 11 在开启复习序列时快照这里的默认间隔。

## Comments

- 服务验收部分通过。打包 JAR 的 `repetition-settings.spec.ts` 读取到新版本和五轮间隔，旧版本提交相同字段得到 409 `VERSION_CONFLICT`，其中包含双方值与 `lastChange`，同键同请求重放得 200，异内容复用返回 422。按 OpenAPI 1.2.0，`getSchedulePage.repetitionSettings` 只声明间隔和版本。修订来源由冲突响应提供，作息页读取本身的来源项未验证。按数据库设计和既有审计行为，重放保留原状态码并读取当前资源表示。
- 渠道矩阵通过。合法 Web 保存成功，合法 MCP 凭据被拒绝，无效 Bearer 返回带认证质询的 401，缺少 CSRF、跨站来源与非环回 Host 返回 403。产物为 `repetition-settings-http.json`。
- F6 交互通过。Playwright 将首个复习间隔请求中的第 2 轮改为无效值，打包服务返回失败。页面分别显示周模板和专注与休息已保存、复习间隔保存失败，右栏保留 4 天并标错。重试只请求 `/api/repetition/settings`，两个视口的横向溢出均为 `0`。产物为 `schedule-partial-repetition-save.json`。两对象部分保存沿用 S1 的 `schedule-partial-save.json`，另以 `schedule-partial-preferences-conflict.json` 核对作息设置冲突时只重试作息设置。
- 视觉验收部分通过。使用 OpenPencil 检查了 `schedule / 变体 / 保存部分成功`（`0:98490`）、`Field/Input` 与 `Status/Save`，复用正式同数据双视口 PNG 和 S1 7,000 像素阈值。新增保存结果区纵坐标 176–342 在两视口均差 3,880 像素，通过 `schedule-partial-repetition-visual.json`。整页内容区在 1440×900 和 1366×768 分别差 51,149 和 36,218 像素，超过阈值。已有周模板在 S1 用折叠的只读表格实现，画板展示展开的行内编辑表单，差异仍保留。
- F6 视觉复核更新。正式双视口夹具经真实 API 配置 17:00–19:30 为实践，11 小时的预算分项与 `0:98490` 一致。部分保存后展示已保存周模板的只读时段、新保存的专注与休息数值、研究建议状态，以及按所选业务日生效版本计算的跨日承接；失败的复习间隔仍可修正后单独重试。常规作息编辑继续沿用 S1 浮层，部分保存状态下活动标签入口也暂停跳转周模板编辑，避免覆盖保留的复习输入。画板此处的复制、添加和行内编辑控件对应可编辑的周模板，回读区只提供真实数据与可用操作。
- 严格视觉验收仍未通过。保持既有 7,000 像素阈值，1440×900 / 1366×768 的整页内容区差异为 16,932 / 14,337 像素，保存结果区均为 3,285 像素，水平溢出均为 `0`。已将整页内容区布尔结果纳入 `schedule-partial-repetition-visual.json` 的严格检查，正式画板、浏览器截图、差异和像素计数均随 Playwright 产出。
- F6 字体和色带复核。用 OpenPencil 读取 `0:98490` 的文字样式、颜色和斜纹路径，按画板调整部分保存状态的预算字号与字重、辅助文字颜色和固定占用斜纹。JDK 25 打包 JAR 下作息、时区、设置及复习间隔相关 14 条 Playwright 用例通过，包括只重试失败对象。严格视觉门禁复跑后，1440×900 / 1366×768 的内容区为 15,381 / 13,089 像素，仍超过 7,000，保存结果区均为 3,404 像素，水平溢出均为 `0`。1440×900 的剩余差异中，保存结果区为 3,404 像素，可分配预算卡为 2,188 像素，周模板行的固定占用与操作两列为 1,712 像素。相同位置的短标签也有文字栅格差异。画板的复制、标签下拉、固定开关和时段菜单属于编辑态，部分保存页的周模板为只读回读。
