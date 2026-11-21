# 14 任务执行历史严格视觉复测

Status: ready-for-agent
Blocked by: 14

- 对齐任务详情加载更多正式画板的历史区标题、按日分组行和页脚控件的字号、间距及坐标。正式画板的数据示例为 4 / 6 日，渲染时保留 spec 与契约要求的首屏 7 日。
- 准备具有可比业务状态和文字的浏览器夹具，补齐同状态的加载、错误和重试取证。沿用两个视口和 7,000 像素阈值，保留页面横向溢出为 0。
- 复跑 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1 npx playwright test task-execution-history.spec.ts`，将结果及附件回填 [14 工单](../issues/14-task-execution-history-paging.md) 和收口对账。
