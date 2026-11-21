# 02: 列出到期复习轮次与可排程状态

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

用户和规划客户端可以读取所选业务日期已到期的复习轮次。结果只包含进行中序列的当前轮次，并给出每轮能否排程及原因。可排程的条件：原任务已完成，祖先任务没有暂停或取消；有归属的任务至少有一条完整有效路径，路径上的目标和阶段为进行中或已完成，里程碑没有暂停或取消，并检查里程碑所属的阶段。独立任务也可以参与复习排程。原任务的前置依赖不再重查。逾期的轮次保留为当前轮次，暂时不可排程的轮次保留进度。草稿页可以看到这些到期轮次。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`listDueReviewRounds` 用一份数据覆盖以下情况，并比较统一的可读结果：独立任务、有效归属、祖先任务暂停、里程碑暂停或取消、里程碑所属阶段不可用、逾期轮次、已暂停序列（不出现）、原任务的前置依赖未完成（不影响）。日期参数非法返回 400。
- [ ] 真实 HTTP 渠道矩阵：Web 和 MCP 均可调用，两者返回的业务事实相同。
- [ ] Playwright + 打包 JAR：草稿页显示到期轮次及不可排程的原因，与 OpenPencil 画板对应状态一致。
- [ ] MockMvc + 真实 SQLite（J11）：读取在一个只读事务、一个业务时刻内完成，无 N+1。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-02-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 9（识别部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（`REVIEW` 排程）、J11。
- [S3 spec](../spec.md) 实现决策「复习可排程」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `listDueReviewRounds` · [复习业务规则](../../planloom-clarify/issues/06-schedule-rules-review.md)。
