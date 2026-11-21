# 10: 撤销达标，并在有效达标存在时阻断作废和删除

Status: resolved
Blocked by: 09

## What to build

用户确认错了达标，可以撤销最近一次有效达标，恢复该轮为待完成，并重算本轮及后续到期日。确认和撤销的记录都保留。序列已结束时撤销第五轮后回到进行中，已暂停时撤销后仍为暂停，已作废时拒绝撤销。撤销不改写其他计划项、已冻结的计划或执行事实。作废计划外活动或删除 `REVIEW` 计划项前，检查它是否承载有效达标及其他阻断条件，并向用户说明原因：先撤销达标，再作废或删除。

这项检查需要从 execution 和 dayplan 的写入读取 repetition 的达标状态。按 S2 的做法，跨模块调用经业务所属 Service 或参与者接口完成，真实 Spring Bean 依赖图保持无环。

## 验收条件

- [x] 真实 HTTP + 打包 JAR（F4）：在已结束、已暂停、已作废三种状态下撤销，分别读回进行中、暂停、拒绝，以及重算后的到期日。撤销非最近一轮返回 409 `LATER_ROUND_PASSED`，撤销未达标的轮次返回 409 `REVIEW_ROUND_NOT_PASSED`。失败后序列不变。撤销后达标记录保留撤销时间，计划和执行事实不变。
- [x] 真实 HTTP + 打包 JAR：作废承载有效达标的计划外活动、删除承载有效达标的 `REVIEW` 项，均被拒绝：作废和修改返回契约中的 `ACTIVITY_HAS_REVIEW_PASS`，删除按契约拒绝，并在 `blockedActions` 中给出原因。后续轮次已达标时，不能借作废活动间接撤销更早的轮次。撤销达标后可以作废或删除。
- [x] 真实 HTTP 渠道矩阵：`undoReviewPass` 只接受 Web。
- [x] 真实 Spring 容器：打包服务启动时，Bean 依赖图无环。
- [x] Playwright + 打包 JAR：在日计划撤销达标后刷新序列，作废或删除被阻断时显示原因。
- [x] 设计与 API 对账记录在 `api-coverage/s3-10-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 13、14。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) F4、J7、J8。
- [S3 spec](../spec.md) 实现决策「达标与序列维护」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `undoReviewPass`、`execution`、`dayplan`。

## Comments

- Verified · F4 及渠道。`s3-undo-review-pass.json` 对照暂停后的撤销保持 `PAUSED`，第五轮撤销从 `ENDED` 返回 `ACTIVE`，第 5 轮到期日仍为 2027-01-10。后续已达标、轮次未达标、序列作废分别返回 `LATER_ROUND_PASSED`、`REVIEW_ROUND_NOT_PASSED`、`REVIEW_SEQUENCE_NOT_ACTIVE`。MCP 返回 403。隔离 SQLite 保留 5 条原达标，其中 1 条带合法撤销时间和操作。
- Verified · 承载阻断。活动作废及移除复习标记被 409 `ACTIVITY_HAS_REVIEW_PASS` 拒绝，读回 `CARRIES_REVIEW_PASS`。有后续达标时较早活动仍受保护。计划项删除被 409 `PLAN_ITEM_HAS_EXECUTION_FACTS` 拒绝。撤销后能作废或删除。撤销前后的计划层版本与执行状态保持一致。
- Verified · 真实 JDK 25 打包服务 Spring Bean 启动。达标写服务经 `ExecutionService` 和计划项 Lookup 读取承载。执行与日计划只依赖独立的 `ReviewPassLookupService`，后者仅依赖 repetition Mapper。普通相关 Playwright 16/16，打包后端 34/34，Spotless 与 p3c 通过。日计划详情可撤销并显示阻断原因，两个视口溢出为 0。
- Verified · [设计与 API 对账](../../planloom-clarify/assets/api-coverage/s3-10-undo-review-pass.md)。自主裁定：契约 `ExecutionFact` 没有复习达标类型，保持已有阻断码和动作原因，仅返回已定义事实。作废序列的有效达标保持历史保护，不提供撤销入口。
- Failed · 严格视觉，自主放行。按对应画板比较右栏复习区，调整文字、布局和时段夹具后，1440 × 900、1366 × 768 的差异均为 9,200／7,000 像素。剩余差异包括第一轮与画板第二轮的数据、范围卡和达标行相对位置。严格用例仍使用原门槛，验收不勾选，见[后续修复票](../visual-follow-ups/10-review-undo.md)。
