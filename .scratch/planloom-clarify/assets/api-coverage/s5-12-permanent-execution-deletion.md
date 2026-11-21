# S5-12 执行记录永久删除的画板与契约覆盖

- 依据为 [执行记录 Q7](../../issues/04-execution-and-review.md)、[执行契约 Q2、Q13、Q14、Q18、Q25、Q31](../../issues/48-contract-dayplan-execution.md)、[快照契约 Q5、Q6](../../issues/52-contract-setup-settings.md)、[设计缺口 G2–G5、G27](../../issues/54-design-gap-fill.md)、[删除矩阵 §4.8](../../../../docs/design/database/schema.md#48-永久删除)与 [冻结 OpenAPI](../../../../docs/contracts/openapi.yaml)。通过 OpenPencil CLI 0.16.0 读取 `planloom.fig` 的 `day-plan`、`day-review` 和 `Components`，并用项目 OpenPencil 只读脚本展开全部页面核对弹窗的正文、尺寸和组件说明。下表用展开后的画板及弹窗 ID。
- 复用 Components 的 Dialog/Confirm（`0:1493`，Compact 440 px，Default 520 px）、Alert/Inline（`0:1906`，Warning）及 Toast（`0:1707`，Success）。确认时初始焦点在「取消」，动作按钮用危险样式。快照提示按 GET 返回的实际失败原因、文件路径或读回失败状态渲染，画板示例的原因和路径为展示值。

| Operation | 已读画板／弹窗 | 实现覆盖 |
|---|---|---|
| `deleteExecutionSegment` | day-plan「永久删除执行时段确认」`0:28880`／`0:29191` | 已结束时段的「⋯」入口。确认展示归属、日期、时间和时长，按有效或已作废说明对实际耗时的影响。运行中时段后端返回 `TIMER_RUNNING`。 |
| `deleteQuickFeedback` | day-review「永久删除快捷反馈确认」`0:59364`／`0:59678` | 已作废反馈行的入口。确认展示反馈名称和已有附加信息。 |
| `deletePlanItemNote`／`deleteUnplannedActivityNote` | day-review「永久删除备注确认」`0:59051`／`0:59363` | 日计划和复盘共享执行详情。在备注「⋯」中进入确认，展示即将删除的备注。活动已作废时详情沿用只读状态。 |
| 四类删除后的 `getSnapshotStatus` | day-plan「快照残留」`0:29811`／`0:30118`、「快照状态未确认」`0:30119`／`0:30426`；day-review `0:59679`／`0:59972`、`0:59973`／`0:60284` | 成功后留在原页面，读回已清理时用 Toast。有残留时显示文件、复制、前往设置及「知道了」，读回失败时保留清理结果未确认的提示。 |

- 评审复验使用 [正式 OpenPencil 弹窗导出](../../../../docs/design/frontend/exports/)与隔离打包服务的浏览器观测。1440×900 与 1366×768 的日计划场景分别比对相应弹窗区域，复盘在 1440×900 比对。PNG 来源为上表各固定弹窗节点，使用 OpenPencil 0.16.0、PingFang SC、DPR 1 导出，未发生字体替换。
- 像素比较要求弹窗宽高均等，另以相同原点的共有区域保留差异图。确认样本对齐画板中的任务、业务日期、时段、作废状态、备注与复议日期。DOM 内容期望逐字校验确认数据和影响说明。
- 本组新增弹窗比较的阈值取 3,200 像素，`pixelmatch` 色差阈值为 0.1。两次等尺寸实际采样差为 0。对浏览器图片向前后左右各移动 1、2、4 个物理像素后再与原始 OpenPencil 导出比较，1 px 的最小差为 4,579，重复采样与位移观测之间保留足够余量。整图像素统计不承担业务文字验收。
- 严格复验中所有尺寸匹配。时段确认 440×280，差异 2,296。反馈确认和备注确认均为 440×258，差异分别为 2,188 与 2,098。状态未确认 520×232，差异 2,975。以上状态及位移校准通过。真实文件残留维持 Failed，原图和实际均为 520×330，1366×768 差异为 5,734，1440×900 差异为 5,735。实测故障为权限不足，画板示例为磁盘空间不足，隔离空间的真实路径也不同。预期仍要求通过，导出源保持原样。位移计数与初次对齐后的差异图见 `/tmp/planloom-s5/12-visual-evidence/translations-aligned.jsonl`。最终 Chromium 实测日志与证据见 `/tmp/planloom-s5/12-calibrated-final.rnTUQk/`。
