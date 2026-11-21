# 11: 复盘读取与复盘页

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

用户打开某个业务日期的复盘页，可以看到当日的正式计划、实际时段、计划外活动和待核对事项。过去日期显示最后一个有效的正式版本，计划层冻结。没有正式计划时，计划预计时长与计划内实际投入显示缺失，计划外和总实际投入按有效事实计算。未结束的计时有明确提示。未来日期跳回该日的日计划。规划客户端经 MCP 读到相同的复盘事实。这一票新增 `day-review` 路由。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`getDayReview` 分别覆盖当天、过去日期（正式计划有多个版本）、没有正式计划、未结束计时，比较统一的可读结果。未来日期按契约返回结果。日期参数非法返回 400。
- [ ] 真实 HTTP 渠道矩阵：Web 和 MCP 均可调用，业务事实相同，`allowedActions` 只包含对应渠道可执行的动作。
- [ ] MockMvc + 真实 SQLite（J11）：同一读取使用同一个时刻和 SQLite 读快照，无 N+1，读取不写表。跨日界与 DST 时，执行时段归入开始时刻所在的业务日期（J1）。
- [ ] Playwright + 打包 JAR：复盘页覆盖过去日期、没有正式计划、未结束计时，以及从未来日期跳转到日计划。按 OpenPencil 画板比对对应状态。按页面布局与滚动规范记录两个视口的滚动坐标（J18），并各保存横向溢出为 `0` 的快照。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-11-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 1、2（提示部分）、4、6。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) J1（复盘部分）、J11（复盘）、J18（复盘页）、I1（复盘）。
- [S3 spec](../spec.md) 实现决策「复盘」 · [复盘默认页](../../planloom-clarify/issues/31-day-review-design.md) · [复盘状态与跨页交互](../../planloom-clarify/issues/42-day-review-state-variants.md) · [页面布局与滚动](../../../docs/design/frontend/page-layout.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `getDayReview`。
