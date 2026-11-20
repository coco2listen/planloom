<!-- project-index:begin -->
<!-- 本区域由 project-index 根据实际文件生成；区域外的内容不会被改动。 -->
# 前端设计

> 目录：`docs/design/frontend/` · 上级：[设计](../INDEX.md)

- [效果图提示词](prompts/INDEX.md)：页面效果图的 ChatGPT 出图提示词与 OpenPencil 复现规格。
- [执行时段冲突反馈规范](execution-segment-conflict.md)：日计划与复盘中写入执行时段被重叠拒绝时的跨页反馈规则：区分与已结束时段、与运行中计时重叠的文案与「修正结束时刻」操作，以及接口要求和 Playwright 验收条件。
- [页面布局与滚动规范](page-layout.md)：全部 Web 页面的跨页滚动规则：整页自然滚动、顶部导航不固定，多栏页面非主栏吸附（短侧栏吸顶、长侧栏双向吸附），以及对应的 Playwright 验收条件。
- [状态徽标规范](status-badge.md)：列表类页面与对象详情页之间状态徽标的跨页规则：列表用 Badge Soft、详情页页头保留 Solid、色调语义一致，警告类标记仍用 Warning。
<!-- project-index:end -->
