# 日计划缩略时间轴自研，不引入日历库

`day-plan` 的主体是按开始时刻排序的计划项列表，旁边是只读的比例缩略时间轴，展示作息色带、固定占用、计划项分布和当前时刻，点击定位到列表条目；不支持拖拽或拉伸，时段在计划项编辑表单中修改。缩略轴的比例必须等于业务日实际经过的时长（[ADR 0001](0001-business-day-boundary.md)：过渡日可为 22h、26h，夏令时日为 23h、25h），而 FullCalendar 按墙上时钟画网格，因此决定自研：后端返回业务日实际起止时刻，前端按「(时刻 − 业务日开始) ÷ 业务日实际时长」定位，样式复用仓库中的主题令牌。决策细节见 [前端组件库与 UI 相关选型确认](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/24-ui-stack-selection.md) 第一轮 Q4、Q5 与第二轮 Q11。

## Consequences

- 前端不推导业务日界；夏令时重复和跳过的本地时刻须在刻度上明确标识，不产生含糊的时间标签。
- 跨午夜计划项在列表中保持一个完整条目；跨过当前业务日边界的计划项，缩略轴只绘制落在当前业务日范围内的部分，不改变其日期归属或完整记录。
- 缩略轴不提供拖拽、拉伸、直接编辑或自动排程；以后若要拖拽排程，需要重新评估本决定。

## Considered Options

- FullCalendar v7.1.5 timegrid（MIT，位于 `@fullcalendar/react/timegrid`）：源码显示 `slotMaxTime: '28:00:00'` 可设，跨午夜事件在单列中不拆分（未实际渲染验证）；但时间按墙上时钟计算，夏令时日仍画 24 个墙上小时，22h、26h 只能逐日切换 `slotMaxTime` 且重绘未验证；需引入 peer 依赖 `temporal-polyfill`，官方示例依赖的 `skeleton.css` 含 158 处 `!important` 且 z-index 固定，与逐像素对齐 OpenPencil 设计相冲突。缩略轴只需展示与定位，引入完整日历网格得不偿失。
