# 13: 确认复盘、确认后更新提示，以及在复盘中确认和撤销达标

Status: resolved
Blocked by: 10, 12

## What to build

用户核对完一天后，在 Web 确认复盘。系统只记录首次确认及其时间，这项确认不可撤销，也不改变执行事实。补做复盘没有时间窗口限制，确认后待核对提醒仍然可见。确认后仍可合法修正执行记录，页面显示「复盘确认后有更新」和最近更新时间，首次确认时间保持不变。用户也可以在复盘页确认或撤销复习达标，规则与日计划相同。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`confirmDayReview` 成功后读回首次确认时间，执行事实不变。同键重放返回原 201，异键再次确认返回 409 `DAY_REVIEW_ALREADY_CONFIRMED`，并带首次确认时间。确认后补录一个时段，读回首次确认时间不变，并带确认后的更新标记和最近更新时间。确认未来日期返回 422 `DATE_NOT_OPEN`，过去日期的补做不受时间窗口限制。
- [x] 真实 HTTP + 打包 JAR（J29）：记录窗口内复盘确认的结果，供 S5 联验快照触发。
- [x] 真实 HTTP 渠道矩阵：`confirmDayReview` 只接受 Web。
- [x] Playwright + 打包 JAR：确认复盘弹窗、已确认、确认后有更新三种状态，覆盖提交中防重复、Esc 关闭后焦点回到触发元素。在复盘页确认和撤销达标后，任务详情与日计划同步刷新。按 OpenPencil 画板比对「复盘已确认」「确认后有更新」「确认复盘弹窗」「计划外活动_复习已达标」，两个视口各保存横向溢出为 `0` 的快照。
- [x] 设计与 API 对账记录在 `api-coverage/s3-13-*.md`。
- [x] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 5、11（复盘入口）、13（复盘入口）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) J29（窗口内复盘确认，S3 → S5）、J14（复习与复盘刷新）、A2。
- [S3 spec](../spec.md) 实现决策「复盘」「达标与序列维护」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `confirmDayReview`。


## Comments

- **Verified** · JDK 25 打包 JAR 的 `s3-review-confirmation-http.json`。首次确认与同键回放均为 201，首个时间均为 `2026-11-16T14:30:00Z`。异键重复返回 409 `DAY_REVIEW_ALREADY_CONFIRMED` 和该首次时间。确认前后执行投影一致，仍有 2 项待核对。20 分钟补录后投入为 18,000 秒，最近更新时间变为 `2026-11-16T14:40:00Z`，首次时间不变。未来日期返回 422 `DATE_NOT_OPEN`，三个月前的业务日期返回 201。
- **Verified** · J29 同一真实 HTTP 用例在当前业务日期确认并读回，SQLite 中只有一条与确认行相连的 `CONFIRM_DAY_REVIEW` Web 操作，操作时刻与确认时刻相等。快照文件生成联验由 S5 接续。
- **Verified** · 真实 HTTP 渠道矩阵。有效 MCP Bearer 写入返回 403 `CHANNEL_FORBIDDEN`，无效 Bearer 返回 401 `MCP_TOKEN_INVALID`，Web 无 CSRF 返回 403 `REQUEST_REJECTED`。合法 Web 写入成功，MCP 可以读回相同确认状态。
- **Verified** · 浏览器快照 `s3-review-confirmation-browser.json`。Esc 后焦点回到触发按钮，挂起真实请求时提交按钮禁用，再按 Enter 后只有 1 次 HTTP 请求。确认后显示首次确认于 22:25，待核对项保留。22:40 修正计时后显示确认后有更新，首次时间保留且总投入更新为 7 小时 10 分。在复盘确认与撤销计划外活动的达标后，任务详情与日计划读回同一达标时刻及撤销后的空值。四种状态两个视口横向溢出均为 0。
- **Verified** · [设计与 API 对账](../../planloom-clarify/assets/api-coverage/s3-13-day-review-confirmation.md)。
- **Verified** · `PLANLOOM_ENFORCE_FORMAL_VISUAL=1`，Chromium 1440×900 / 1366×768。确认弹窗 **3,398 / 3,399 px**，已确认操作区 **2,129 / 2,129 px**，确认后更新操作区 **3,385 / 3,385 px**，计划外活动已达标右栏 **5,921 / 6,150 px**。门槛均为 **7,000 px**。附图及计数由测试保留。11 的整页复测仍按 [11 的后续工单](../visual-follow-ups/11-day-review.md) 跟踪。
- 自主决定。正式画板 1440×900 的计划外复习已达标右栏包含「确认任务完成」，在已完成原任务的实际响应中按契约 `allowedActions` 省略这一入口。确认后的更新时间从同日的执行字段修订和达标记录读取，按操作标识辨别同一毫秒内的先后。对账通过复盘聚合及原始操作记录追溯首次确认，通用对象历史保留原契约白名单。
