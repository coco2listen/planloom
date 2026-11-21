# 11: 复盘读取与复盘页

Status: resolved
Blocked by: None (can start immediately)

## What to build

用户打开某个业务日期的复盘页，可以看到当日的正式计划、实际时段、计划外活动和待核对事项。过去日期显示最后一个有效的正式版本，计划层冻结。没有正式计划时，计划预计时长与计划内实际投入显示缺失，计划外和总实际投入按有效事实计算。未结束的计时有明确提示。未来日期跳回该日的日计划。规划客户端经 MCP 读到相同的复盘事实。这一票新增 `day-review` 路由。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`getDayReview` 分别覆盖当天、过去日期（正式计划有多个版本）、没有正式计划、未结束计时，比较统一的可读结果。未来日期按契约返回结果。日期参数非法返回 400。
- [x] 真实 HTTP 渠道矩阵：Web 和 MCP 均可调用，业务事实相同，`allowedActions` 只包含对应渠道可执行的动作。
- [x] MockMvc + 真实 SQLite（J11）：同一读取使用同一个时刻和 SQLite 读快照，无 N+1，读取不写表。跨日界与 DST 时，执行时段归入开始时刻所在的业务日期（J1）。
- [x] Playwright + 打包 JAR：复盘页覆盖过去日期、没有正式计划、未结束计时，以及从未来日期跳转到日计划。按 OpenPencil 画板比对对应状态。按页面布局与滚动规范记录两个视口的滚动坐标（J18），并各保存横向溢出为 `0` 的快照。
- [x] 设计与 API 对账记录在 `api-coverage/s3-11-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 1、2（提示部分）、4、6。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) J1（复盘部分）、J11（复盘）、J18（复盘页）、I1（复盘）。
- [S3 spec](../spec.md) 实现决策「复盘」 · [复盘默认页](../../planloom-clarify/issues/31-day-review-design.md) · [复盘状态与跨页交互](../../planloom-clarify/issues/42-day-review-state-variants.md) · [页面布局与滚动](../../../docs/design/frontend/page-layout.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `getDayReview`。


## Comments

- **Verified** · 打包 JAR 的 `day-review-http.json` 与 `day-review-plan-http.json` 覆盖当天计划第 3 版、过去日冻结的第 2 版、无正式计划、未结束的计时、未来日期和非法日期。当天预计 410 分钟，计划内有效投入 16,800 秒，计划外 3,600 秒，19:05 起的运行中计时未计入。过去日期按 7 项最后有效计划读取，三类实际值为 20,100 / 1,800 / 21,900 秒。
- **Verified** · Web 与 MCP 读取事实相同，MCP 读取剔除 Web 专属操作，非法 Bearer 返回 401 `MCP_TOKEN_INVALID`，非法日期返回 400 `VALIDATION_FAILED`。新开计时和计划层修改均不出现在复盘动作中。
- **Verified** · MockMvc、真实 SQLite 的复盘查询覆盖 1 → 11 项，加 0 条 SQL，1 个 JDBC 连接，`DEFERRED/false/true`，观察到 0 条写入。首次查询期间推进时钟，该请求仍为 `TODAY`，新请求为 `PAST`。纽约 DST 回拨的两次 01:20 及跨 04:00 日界的第三个时段整体归入 2026-10-31，共 3,600 秒，后一个业务日为 0。
- **Verified** · 真实 Chromium 通过日计划进入当日复盘，显示尚未结束的计时和待核对事项，读回过去日冻结的计划版本及无计划时的两项缺失值，未来 URL 跳回同日的日计划。正式画板三种状态均取证。双视口横向溢出均为 0，滚轮 100 px 往返的主栏与侧栏坐标见 `day-review-scroll.json`。严格视觉结果单列如下。
- **Verified** · [画板、定稿、数据库和 API 对账](../../planloom-clarify/assets/api-coverage/s3-11-day-review.md)。
- **Failed，放行** · 以 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 比对正式画板，1440×900 / 1366×768 的差值，等待核对的当天 **50,248 / 50,965 px**、过去日期 **60,575 / 51,278 px**、无正式计划 **16,717 / 16,651 px**。每个样本门槛 **7,000 px**。已调整空计划面板、复盘概况、待核对区与状态胶囊。差异仍主要来自 12、13 尚待接入的复盘右栏编辑、计时和确认动作，以及工具栏、轨道、行高和文字的少量错位。严格期望仍为通过，本验收保留未勾选。放行阅读与导航切片，后续并入 12、13 后按 [复盘整页视觉复测工单](../visual-follow-ups/11-day-review.md) 修正和重测。
- 自主决定。契约对未来日期只定义 200 的聚合响应，返回 `FUTURE` 与空事实，由 Web 重定向。契约要求 `plannedActualSeconds` 是非空整数，无正式计划时响应给 0，UI 按 `formalPlan` 缺失显示「—」。运行中的计划项只列作运行计时提醒，按默认画板避免重复计数。契约缺少服务端当前时刻字段，时间轴用本机当前绝对时刻与响应的业务日期区间对齐，取证同步固定浏览器和业务时钟。确认与修正动作分别交 13、12，当前只展示读回和定位。
- JDK 25。先执行 Web `npm run build`，随后 `./mvnw package` 通过（31 项），Spotless 与 p3c 通过。用 `PLANLOOM_TEST_JAR` 指向打包产物运行 `day-review.spec.ts`，3/3 普通用例通过。
