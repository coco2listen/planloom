# 06 日计划、草稿和复盘的日期与位置

实现提交为 `8e03bcfc`、`f1b72f87`、`1d8dc582`、`c80c4627`、`99eb21d6`、`d4076bd0` 与 `2d264453`。分支 `coco8talk/site-experience-06` 最终实现点 `2d264453b5a381009bf569221493d1fbafb36c94`，集成提交 `26c63212`。05 的业务时段冲突文案与编辑器空间绑定来自集成 `a9b304d6`。

隔离 Chromium 使用实际打包的 [JAR](/tmp/planloom06-final.jar)，SHA-256 为 `9fc481f57b77b191922d36ad35d6d9e2fe75ee35002ea3088aca151bbdc6b89a`。JAR 包含 05 和 06 的全部生产代码，构建后同步的 `9e6e22f6` 只涉及目标归档焦点。Android 或 iOS 真机、VoiceOver 和全站性能由后续工单覆盖。此处桌面图像用例只计默认 Chromium 断言，未启用 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1`。

| ID | 结果 | 证据 |
| --- | --- | --- |
| DY01 | 通过。历史、当日、未来、无正式计划等入口按业务日期。桌面面包屑与窄屏浏览器历史返程恢复日期、选中项、非零滚动和任务链接焦点。 | `day-view-return.spec.ts` 的返程用例；`dayplan-visual.spec.ts` 的日计划状态；04 的 `shell-narrow-layout.spec.ts` 无效日期、触点日期选择和回退；`day-review.spec.ts` 的未来复盘保留日期。 |
| DY02 | 通过。正式计划的新增、修改、移除分别核实原写入。只用同值不能证明原请求提交。较新版本移除后可认领已提交的原修改，并选择当前相邻行。新增占用空时段后回到等价轴块，移除后恢复该空时段。同字段冲突保留本地输入并显示业务时段的两个值。 | `day-plan-slot-conflict.spec.ts` 四项。两窗口 PATCH 200、409、显式选择后 200，另端写入相同值时原键读回空，原键重试得 409；新增与移除各只读回一次；晚于调整的外端移除仍能核实调整身份，第 5 版保持该项已移除。根水平溢出 0。接口覆盖写入 `.scratch/planloom-clarify/assets/api-coverage/s2-08-formal-task-items.md`。 |
| DY03 | 通过。当日新建和移除例外、移除继承模板、断线留稿与原请求、DST 重复时刻选择。 | `dayplan-schedule.spec.ts`、`schedule-dst.spec.ts` 和 `DayPlanContractTest`。 |
| DY04 | 通过。草稿无待审、有待审，长名称/理由、差异与修订历史在窄屏可读。外端产生较新版本使旧确认获得 `409 DRAFT_CHANGED`，只能重新审核，显示 08:00–09:10 的新时段，之后方可再次确认。 | `day-view-return.spec.ts` 长草稿根溢出从 2964 px 到 0；`draft-history.spec.ts`；`draft-versions-visual.spec.ts` 的外端修订与历史重读用例。 |
| DY06 | 通过。版本历史查看、旧版完整计划展开、读失败后重试、关闭返原触发器。B10 默认和 reduce 下两次退出导致两次 GET 取消，晚到结果无面板且焦点留在设置链接，第三次主动打开只出现一个面板。 | `draft-versions-visual.spec.ts` 双视口、503 重读、新版本用例；原未追踪 `.scratch/site-experience-motion/assets/spec-chromium/interaction.spec.ts` 按已有 `version-history-interruption.json` 锁定重放 1/1。 |
| DY07 | 通过。当日与历史计划，未来回跳，待核对、无正式计划仅计划外、长内容的时间轴及右详情可达。390 px 运行中的计划外活动仍不计入投入，刷新前后两项投入皆为 0 分钟。 | `day-review.spec.ts` 的正式画板、计划外、窄屏长名称、复盘后更新以及修正计时读回用例。长名称根溢出 755 px → 0。[窄屏待核对截图](/tmp/planloom06-narrow-review.png)。 |
| EX06 | 通过。到期卡直达第 1 轮、正式计划与复盘直达第 2 轮，390 px/reduce 回到原日期、同一入口焦点和非零滚动。复习执行与达标按不同操作，序列已结束/已作废的权限与终态由服务端读回。 | `day-review.spec.ts` 跨入口测试；`due-review-rounds.spec.ts`、`review-sequence.spec.ts`、`draft-task.spec.ts` 的不具排程资格、达标/撤销与冻结事实。 |

关联验收中，DY05 和 DY08 的发布/拒绝、原请求核实、复盘确认与计时由 `day-command-recovery.spec.ts`、`draft-versions-visual.spec.ts` 和 `day-review.spec.ts` 覆盖。EX04 关联复习与计划外活动由 `unplanned-review-link.spec.ts` 和 05 覆盖，SC01 继承与保存生效由 `dayplan-schedule.spec.ts` 覆盖。ST02 在 06 核对复盘的计划内外、未结束排除和业务日期；统计图表与完整周期由 09 验收。

重点 Chromium 16 项以相同 JAR 全部通过。首次批跑通过 15 项，最后一项的首个选择器漏掉带时长子节点的文本定位，改用时段文本节点后单独通过。[重新审核与历史重试日志](/tmp/planloom06-version-retry.log)。B10 1/1，`DayPlanContractTest` 14/14，Spotless、TypeScript 与 `git diff --check` 通过。[服务端测试摘要](/tmp/planloom06-dayplan-contract.txt)。

前态证据位于 `/tmp/planloom06-red-output`（原请求未获核实）、`/tmp/planloom06-early`（焦点落回 BODY）、`/tmp/planloom06-round-red`（三入口均未定位轮次）、`/tmp/planloom06-later-red`（外端移除后回执可核实但无邻项焦点）及 `/tmp/planloom06-long-red`（755 px 根溢出）。相邻回归记录见 [Chromium 日志](/tmp/planloom06-adjacent.log)。

相邻 Chromium 回归 43/43，同一隔离 JAR 全部通过，耗时 3.4 分钟。其中任务完成到复盘、统计与追溯闭环也通过。版本读取失败用 Chromium 路由注入 503，恢复后仍读取真实 JAR。OpenAPI YAML 解析通过，三条只读 operation 均存在。
