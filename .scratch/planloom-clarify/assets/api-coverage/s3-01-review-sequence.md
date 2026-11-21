# S3-01 任务详情复习序列对账

- 已定业务规则：[06 Q11、Q25、Q29、Q30](../../issues/06-schedule-rules-review.md)、[复习 API 定稿](../../issues/50-contract-schedule-rule.md)。
- 数据：[数据库设计](../../../../docs/design/database/schema.md) 的 `review_sequence` 与 `review_pass`。基准业务日期和五轮间隔存于序列。后续轮次以来自承载记录的达标业务日期推导，到期前一轮未达标时返回 `null`。只采纳 `revoked_at IS NULL` 的达标记录。计划与执行事实不随序列维护改写。
- 页面规范：[任务详情设计定稿](../../issues/33-task-detail-design.md) 的复习卡片与局部状态。
- 正式画板：[planloom.fig](../../../../docs/design/frontend/planloom.fig)，通过 OpenPencil CLI 实查 `task-detail / 变体 / 复习间隔展开`（复习卡 `0:71946`）、`task-detail / 变体 / 已完成 复习序列进行中`（复习卡 `0:72369`），以及局部状态中的已暂停、已结束、再次完成和编辑浮层。Components 页的 `Popover/Panel` 提供编辑浮层，`Badge` 表达序列状态及轮次结果。

| 画板信息或交互 | 契约 | 实现与证据 |
|---|---|---|
| 需要复习、锁定的完成标准和学习范围 | `getTaskDetail` 的 `review.needsReview`、`review.locked`、`task.completionCriteria`、`task.executionScope` | 复用原任务的锁定字段。复习卡显示锁定提示。 |
| 查看复习间隔 | `getSchedulePage` 的 `repetitionSettings` | 展开后读取当前默认间隔。序列已开启时显示开启时的间隔快照和之后单独保存的修改。 |
| 序列及五轮列表 | `ReviewSequenceVO`、`ReviewRoundStateVO` | 任务详情与写入响应共用轮次计算。进行中或暂停的序列在前，之后显示已结束和已作废的历史。 |
| 暂停、恢复 | `pauseReviewSequence`、`resumeReviewSequence`（`VersionedActionDTO`） | 复用 Web 渠道鉴别、幂等、版本校验及审计。恢复沿用原轮次。 |
| 调整剩余间隔 | `updateReviewSequenceIntervals`（`UpdateReviewIntervalsDTO`） | 只提交有变化的未达标轮次。并发修改以序列版本拒绝，重合字段附审计来源。已达标间隔返回 `FIELD_LOCKED`。 |
| 按渠道控制操作 | `ReviewSequenceVO.allowedActions` | MCP 与 Web 读取相同的业务事实，MCP 的动作集合为空。全部写入为 Web 专属。 |

接口沿用[契约](../../../../docs/contracts/openapi.yaml)，调整间隔的字段修订用 `round1Days` 至 `round5Days`，与 `HistoryField.ROUND_n_DAYS` 对应。复习达标的执行事实由 09 号票写入。01 的浏览器夹具用真实 SQLite 约束建立首轮达标，页面通过打包 JAR 读取。已完成画板备注中的「第 2 轮的复习计划项已于 11月16日 完成」针对特定计划事实。该事实尚未在本切片的任务执行历史中建立，页面展示通用的确认入口说明。
