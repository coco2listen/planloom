# S3 07 · 计划外活动的复习关联

OpenPencil 检查 `planloom.fig` 的 `day-plan`「记录计划外活动 标记为复习」（`0:25096`）和 `day-review`「计划外活动详情 复习待确认」（`0:53021`），并读取右栏和表单组件的数据。表单及右栏与 [06 Q24、Q27–Q29](../../issues/06-schedule-rules-review.md) 和 [42 用户决定 2](../../issues/42-day-review-state-variants.md) 对账。数据库采用既有的 `unplanned_activity` 三字段 `is_review`、`review_sequence_id`、`review_round` 及复合外键。

| 画板位置 | 所需数据或动作 | Operation / DTO / VO | 验收 |
| --- | --- | --- | --- |
| 新增或编辑活动 | 明确选择原任务，再开启复习标记，选择具体序列和轮次 | `createUnplannedActivity` / `updateUnplannedActivity`，`ReviewRefDTO`；选项使用 `getTaskDetail` 的 `review.sequences` | 创建和编辑经打包 JAR 回读，Web 编辑表单联测 |
| 关联解除或改换 | `review: null` 清除。更换或移除原任务时，须同时改换或清除复习关联 | `UpdateUnplannedActivityDTO` 承载 `baseVersion`、`taskId` 和 `review` | 真实 HTTP 检查成功、版本冲突和失败后读回 |
| 共用详情右栏 | 原任务名称、轮次、到期日、锁定范围、完成标准及有效达标时间 | `getDayPlan` 的 `UnplannedActivityVO.review`，使用 `ReviewRoundVO`。同轮计划项按该业务日期有效计划版本批读 | Web 和 MCP 回读一致。浏览器以复盘复习待确认画板的右栏区域比对 |
| 渠道与后续动作 | 写入仅 Web。达标确认与关联写入分别处理 | 既有 Web 路径沿用 CSRF 和幂等键；确认和撤销由 09、10 交付 | MCP 写入 403，读取得到关联事实 |

关联系统只接收任务自身、有已知到期日的轮次。允许关联尚未到期的已知轮次、已暂停序列的已知轮次及已结束序列的历史轮次。达标动作另行检查序列状态和日期顺序。作废序列只保留已有关联，拒绝新关联。已有后续轮次关联的到期依据被撤销时，详情从旧达标事实显示原到期日期，达标动作按当前有效状态重新校验。OpenAPI 契约及设计原稿沿用当前版本。
