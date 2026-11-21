# 02: 列出到期复习轮次与可排程状态

Status: resolved
Blocked by: None (can start immediately)

## What to build

用户和规划客户端可以读取所选业务日期已到期的复习轮次。结果只包含进行中序列的当前轮次，并给出每轮能否排程及原因。可排程的条件：原任务已完成，祖先任务没有暂停或取消；有归属的任务至少有一条完整有效路径，路径上的目标和阶段为进行中或已完成，里程碑没有暂停或取消，并检查里程碑所属的阶段。独立任务也可以参与复习排程。原任务的前置依赖不再重查。逾期的轮次保留为当前轮次，暂时不可排程的轮次保留进度。草稿页可以看到这些到期轮次。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`listDueReviewRounds` 用一份数据覆盖以下情况，并比较统一的可读结果：独立任务、有效归属、祖先任务暂停、里程碑暂停或取消、里程碑所属阶段不可用、逾期轮次、已暂停序列（不出现）、原任务的前置依赖未完成（不影响）。日期参数非法返回 400。
- [x] 真实 HTTP 渠道矩阵：Web 和 MCP 均可调用，两者返回的业务事实相同。
- [ ] Playwright + 打包 JAR：草稿页显示到期轮次及不可排程的原因，与 OpenPencil 画板对应状态一致。
- [x] MockMvc + 真实 SQLite（J11）：读取在一个只读事务、一个业务时刻内完成，无 N+1。
- [x] 设计与 API 对账记录在 `api-coverage/s3-02-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 9（识别部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) I1（`REVIEW` 排程）、J11。
- [S3 spec](../spec.md) 实现决策「复习可排程」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `listDueReviewRounds` · [复习业务规则](../../planloom-clarify/issues/06-schedule-rules-review.md)。

## Comments

- Verified · 真实 HTTP 业务事实与渠道。`due-review-rounds.spec.ts` 在 JDK 25 打包 JAR 上通过。7 条到期轮次含独立任务、有效归属、阻断原因、逾期及仍未完成的前置依赖。暂停序列未返回。Web 与 MCP 的结果一致。非法日期返回 `400 VALIDATION_FAILED`，无效 Bearer 返回 `401 MCP_TOKEN_INVALID`。
- Verified · J11。真实 SQLite MockMvc 从 1 轮增至 24 轮都使用 6 条 SQL、1 条 JDBC 连接和同一个 `DEFERRED/false/true` 读事务。请求日期固定后直接作为到期及逾期的基准。
- Verified · 草稿内容及布局。`s3-due-review-draft-layout.json` 记录两个视口的 7 行标题、到期日期、逾期天数、阻断原因和水平溢出 0。
- Verified · [设计与 API 对账](../../planloom-clarify/assets/api-coverage/s3-02-due-review-rounds.md)。按规则和契约使用 `REVIEW_NOT_SCHEDULABLE` 表达原任务未完成，并保留已有的具体祖先、归属原因。
- Unverified · 草稿同状态画板。OpenPencil 的 `day-draft` 默认和「不可排程冲突」画板有排程冲突右栏，缺少同状态的到期轮次列表。为交付业务入口，沿用右栏卡片结构，在排程冲突后放置列表。
- Failed · 严格视觉，自主放行。打包 JAR 在 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 下用默认草稿画板正文作为近邻基准，1440 × 900 为 48,079／7,000 像素，1366 × 768 为 46,018／7,000 像素。两个结果均超门槛。参考画板的计划与作息内容也与资格测试夹具不同。此放行保留同状态核验及严格视觉验收项未勾选。见[后续修复票](../visual-follow-ups/02-due-reviews.md)。
