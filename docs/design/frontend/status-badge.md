# 状态徽标规范

适用于全部 Web 页面中表示对象状态的徽标。决定见 [task-list 设计](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/34-task-list-design.md) Comments（2026-11-17 用户决定 3）。

## 规则

1. 列表类页面（如 `task-list`、`goal-list`）中的对象状态徽标优先用 `Style=Soft`，`Size=Sm`，让对象名称保持为视觉焦点。
2. 对象详情页页头的状态徽标保留现有的 `Style=Solid`（如 `goal-detail`、`task-detail` 的「进行中」「待办」「已暂停」「已完成」），`Size=Md`。已取消在详情页本来就是 `Neutral` `Soft`。
3. 状态的色调语义在列表与详情页之间保持一致，只改变样式：进行态（进行中、待办）为 `Info`，暂停为 `Warning`，完成或达成为 `Success`，取消、未开始与归档为 `Neutral`。
4. 警告类标记（如「不可排程」「有待确认变更」）继续使用既有的 `Warning` `Soft`，不随本规范改变。
5. 只复用 `Badge` 已有的变体与颜色令牌，不为列表另建徽标组件。

## 适用范围

本规范从 `task-list` 开始执行；已确认的画板不追溯修改。`Badge` 组件说明在[跨页一致性收口](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/19-full-replica.md)时同步更新。
