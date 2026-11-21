# S5-12 执行记录永久删除的画板与契约覆盖

- 依据为 [执行记录 Q7](../../issues/04-execution-and-review.md)、[执行契约 Q2、Q13、Q14、Q18、Q25、Q31](../../issues/48-contract-dayplan-execution.md)、[快照契约 Q5、Q6](../../issues/52-contract-setup-settings.md)、[设计缺口 G2–G5、G27](../../issues/54-design-gap-fill.md)、[删除矩阵 §4.8](../../../../docs/design/database/schema.md#48-永久删除)与 [冻结 OpenAPI](../../../../docs/contracts/openapi.yaml)。通过 OpenPencil CLI 0.16.0 读取 `planloom.fig` 的 `day-plan`、`day-review` 和 `Components`，并用项目 OpenPencil 只读脚本展开全部页面核对弹窗的正文、尺寸和组件说明。下表用展开后的画板及弹窗 ID。
- 复用 Components 的 Dialog/Confirm（`0:1493`，Compact 440 px，Default 520 px）、Alert/Inline（`0:1906`，Warning）及 Toast（`0:1707`，Success）。确认时初始焦点在「取消」，动作按钮用危险样式。快照提示按 GET 返回的实际失败原因、文件路径或读回失败状态渲染，画板示例的原因和路径为展示值。

| Operation | 已读画板／弹窗 | 实现覆盖 |
|---|---|---|
| `deleteExecutionSegment` | day-plan「永久删除执行时段确认」`0:28880`／`0:29191` | 已结束时段的「⋯」入口。确认展示归属、日期、时间和时长，按有效或已作废说明对实际耗时的影响。运行中时段后端返回 `TIMER_RUNNING`。 |
| `deleteQuickFeedback` | day-review「永久删除快捷反馈确认」`0:59364`／`0:59678` | 已作废反馈行的入口。确认展示反馈名称和已有附加信息。 |
| `deletePlanItemNote`／`deleteUnplannedActivityNote` | day-review「永久删除备注确认」`0:59051`／`0:59363` | 日计划和复盘共享执行详情。在备注「⋯」中进入确认，展示即将删除的备注。活动已作废时详情沿用只读状态。 |
| 四类删除后的 `getSnapshotStatus` | day-plan「快照残留」`0:29811`／`0:30118`、「快照状态未确认」`0:30119`／`0:30426`；day-review `0:59679`／`0:59972`、`0:59973`／`0:60284` | 成功后留在原页面，读回已清理时用 Toast。有残留时显示文件、复制、前往设置及「知道了」，读回失败时保留清理结果未确认的提示。 |

- Playwright 的两种视口基线为实际隔离打包服务的浏览器回归快照。残留路径随隔离工作区变化，截图遮盖该路径。全页与正式画板的像素门槛仍由集成视觉检查验证。
