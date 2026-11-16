# 29: day-draft 状态变体

Type: task
Status: open
Blocked by: 27

## Question

HITL：在 `docs/design/frontend/planloom.fig` 的 `day-draft` 页，按 [day-draft 设计](27-day-draft-design.md) Answer 已确认的版面、组件、差异表达与颜色分工，补齐下列状态变体（1440 宽）。每张变体导出评审图交用户确认；全部确认后 `day-draft` 才达到 map 的页面确认标准。只表达已定的业务规则，不新增产品功能；依据中没有写明的行为（例如发布前是否另弹确认）先问用户，不自行决定。构建、回查与检查方式沿用 ticket 27：扩展 [goal-detail-build](../assets/goal-detail-build/)；goal-detail、day-plan 与 day-draft 默认画板逐像素回查；`check-text`、`check-overlaps`（只对删除线设精确例外）、`lint`、`analyze`。

待搭建（依据见括号）：

1. 冲突已解决、可以发布：「发布为正式计划」可用，冲突卡片显示没有排程冲突（03 Q5、Q8）。
2. 拒绝确认：Dialog/Confirm，理由选填，说明拒绝后只读保留、不可恢复、可重新生成该日期的草稿（03 Q4）。
3. 过期草稿只读：不可编辑、发布或拒绝（03 Q6）。
4. 差异关闭；草稿从未被 AI 更新时不显示差异开关（03 Q13，ticket 27 用户决定）。
5. 「不可排程」冲突（06 Q22）。
6. 作息未配置：冲突为「容量超出」并标记「作息未配置」，不得发布，提供 `/schedule` 配置入口（06 Q31）。
7. 用户新增计划项（没有 AI 理由）与编辑表单：时段、关联任务或活动标签（05 Q6.3、02 Q5）。
8. 有持久化依据的用户裁决项标记，没有可靠记录时不推测（03 Q13.3）。
9. 发布时草稿版本已变化，拒绝发布并要求重新审核（03 Q5.3）。
10. 同字段冲突二选一（字段旁）（02 Q3）。
11. 连接状态三态，断连禁用提交并注明数据可能已过期（07 Q8）。
12. 保存失败、结果待核实与手动重试（07 Q8、Status/Save）。
13. 加载中（Skeleton，只替换正在加载的区域）。

表单弹窗、确认弹窗与侧边浮层沿用 [OpenPencil 复现核心页面并提取设计规范](17-core-page-replica.md) Answer 的组件边界与未保存内容保护规则；示例数据沿用 ticket 27 的 11-17 草稿场景，新增示例数据在 Comments 中注明。
