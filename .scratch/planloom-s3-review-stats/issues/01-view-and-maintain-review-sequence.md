# 01: 在任务详情查看并维护复习序列

Status: resolved
Blocked by: None (can start immediately)

## What to build

用户在原任务的详情页看到复习序列：当前轮次、各轮到期日、已完成记录、锁定的学习范围与完成标准，以及序列状态。用户可以在 Web 暂停进行中的序列，恢复已暂停的序列，或调整尚未达标轮次的剩余间隔。恢复后继续当前轮次，不补齐逾期轮次。调整间隔后重算后续到期日，已完成轮次保持不变。作废的序列只读，不能恢复。MCP 只能读取序列，不能修改。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`pauseReviewSequence`、`resumeReviewSequence`、`updateReviewSequenceIntervals` 成功后，读回状态、版本、各轮到期日和已完成轮次。对已暂停的序列再暂停、对进行中的序列恢复、对已作废或已结束的序列执行修改、修改已达标轮次的间隔，均按契约拒绝（候选错误码为 `INVALID_STATUS_TRANSITION` 和 `FIELD_LOCKED`，以实现时核对的契约为准）。版本过期返回 409 `VERSION_CONFLICT`。失败后读回状态不变。S2 撤销任务完成后的 `VOIDED` 序列可读回，修改被拒。
- [x] 真实 HTTP 渠道矩阵：三个写入只接受 Web 凭据，MCP 返回 403 `CHANNEL_FORBIDDEN`。MCP 读取任务详情时，序列信息与 Web 相同，且不含修改动作。
- [x] Playwright + 打包 JAR：任务详情页显示序列信息。暂停、恢复与调整间隔后，页面读回结果，提交过程中不能重复提交。复习卡片补上画板中的「查看复习间隔」展开。按 OpenPencil 画板比对相同状态的任务详情复习区，两个视口各保存横向溢出为 `0` 的快照。
- [x] 设计与 API 对账记录在 `api-coverage/s3-01-*.md`。
- [x] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 7、8。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) E3（序列读回）、J7（复习序列状态）、J8（复习状态防绕过）、J13（复习）。
- [S3 spec](../spec.md) 实现决策「达标与序列维护」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `repetition` · [复习业务规则](../../planloom-clarify/issues/06-schedule-rules-review.md) · [复习接口](../../planloom-clarify/issues/50-contract-schedule-rule.md)。


## Comments

- **Verified** · HTTP 状态、到期日与回滚。JDK 25 的打包 JAR 上，`review-sequence-http.json` 核对暂停、幂等重放、继续原轮次、修改间隔、过期版本及作废后的写入拒绝。版本顺序为 0 → 1 → 2 → 3 → 4。过期间隔提交附 `round1Days` 现值 8、拟写 9 和 Web 来源。带有效达标的独立夹具由 `review-sequence-locked-http.json` 核对 `FIELD_LOCKED` 和整笔回滚，保留首轮达标日期 11 月 21 日。第 2 轮间隔从 3 调成 4 天，到期从 11 月 24 日改为 11 月 25 日。已结束序列的三个操作均返回 `INVALID_STATUS_TRANSITION`。
- **Verified** · 渠道。相同序列的 MCP 与 Web 日期、轮次、版本相同，MCP 无可写动作，三个写入分别请求后均为 403 `CHANNEL_FORBIDDEN`。见 `review-sequence-http.json`。
- **Verified** · 浏览器。默认复习间隔展开、暂停、剩余轮次编辑和恢复经打包 JAR 写入及读回。延迟真实暂停请求期间，暂停与编辑按钮均禁用。首轮达标不变，第 2 轮到期从 11 月 16 日改为 11 月 17 日。两个视口在两种状态的横向溢出均为 0。见 `review-sequence-browser.json` 和 `review-sequence-overflow.json`。
- **Verified** · [画板和 API 对账](../../planloom-clarify/assets/api-coverage/s3-01-review-sequence.md)。
- **Verified** · 严格视觉。用仓库的 OpenPencil 包装脚本按需预载 PingFang SC，以正式画板的 440 px 宽复习卡为比对区域。开启 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1`，1440 × 900 / 1366 × 768 下，间隔展开差 6,399 / 6,399 px，进行中差 4,669 / 4,670 px，均低于 7,000 px 门槛。`review-sequence-formal.json` 的四项期望均为 `true`。
- **Failed** · 额外运行的 S2 默认任务详情整页严视觉，基线 20,579 / 13,653 px，本票后 19,933 / 13,714 px，门槛仍为 7,000 px。普通数据与布局快照通过。沿用 [S2 已登记的整页残余差异](../../planloom-s2-goals-tasks-rules/verification.md)，本票按要求比对复习区。整页与后续 14、17 的执行历史及变更历史卡一起复核。
- 自主决定。契约用数组表达剩余间隔且未定义重复轮次的写入顺序。按一次提交每轮一个值处理，重复轮次返回 400 `VALIDATION_FAILED`，避免顺序覆盖。提交现值保持序列版本，沿用默认间隔的处理。命中版本冲突整体拒绝，重合字段保留来源。页面上的画板样例包含第 2 轮复习计划项已完成的说明，01 只能读取已记录的轮次事实，因此显示通用确认说明，待 09 建立确认事实。
- 工具链。JDK 25 下先执行 `web npm run build`，再执行 `server ./mvnw package`，29 个后端测试通过。`./mvnw spotless:check pmd:check` 通过。以 `PLANLOOM_TEST_JAR` 指向该产物运行 `review-sequence.spec.ts` 和 S2 `task-completion.spec.ts`，共 5 项通过。
