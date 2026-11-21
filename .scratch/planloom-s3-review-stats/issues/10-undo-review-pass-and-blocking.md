# 10: 撤销达标，并在有效达标存在时阻断作废和删除

Status: ready-for-agent
Blocked by: 09

## What to build

用户确认错了达标，可以撤销最近一次有效达标，恢复该轮为待完成，并重算本轮及后续到期日。确认和撤销的记录都保留。序列已结束时撤销第五轮后回到进行中，已暂停时撤销后仍为暂停，已作废时拒绝撤销。撤销不改写其他计划项、已冻结的计划或执行事实。作废计划外活动或删除 `REVIEW` 计划项前，检查它是否承载有效达标及其他阻断条件，并向用户说明原因：先撤销达标，再作废或删除。

这项检查需要从 execution 和 dayplan 的写入读取 repetition 的达标状态。按 S2 的做法，跨模块调用经业务所属 Service 或参与者接口完成，真实 Spring Bean 依赖图保持无环。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR（F4）：在已结束、已暂停、已作废三种状态下撤销，分别读回进行中、暂停、拒绝，以及重算后的到期日。撤销非最近一轮返回 409 `LATER_ROUND_PASSED`，撤销未达标的轮次返回 409 `REVIEW_ROUND_NOT_PASSED`。失败后序列不变。撤销后达标记录保留撤销时间，计划和执行事实不变。
- [ ] 真实 HTTP + 打包 JAR：作废承载有效达标的计划外活动、删除承载有效达标的 `REVIEW` 项，均被拒绝：作废和修改返回契约中的 `ACTIVITY_HAS_REVIEW_PASS`，删除按契约拒绝，并在 `blockedActions` 中给出原因。后续轮次已达标时，不能借作废活动间接撤销更早的轮次。撤销达标后可以作废或删除。
- [ ] 真实 HTTP 渠道矩阵：`undoReviewPass` 只接受 Web。
- [ ] 真实 Spring 容器：打包服务启动时，Bean 依赖图无环。
- [ ] Playwright + 打包 JAR：在日计划撤销达标后刷新序列，作废或删除被阻断时显示原因。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-10-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 13、14。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) F4、J7、J8。
- [S3 spec](../spec.md) 实现决策「达标与序列维护」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `undoReviewPass`、`execution`、`dayplan`。
