# 20: 契约对账与冻结

Type: grilling
Status: open
Blocked by: 15, 19

## Question

逐页核对 API 是否覆盖页面所需的全部数据、状态与操作，解决前后端冲突，按 map Notes 中的冻结标准冻结 contracts/openapi.yaml。

## Comments

- 来自 [task-list 设计](34-task-list-design.md)：任务列表的数据需求见其 Answer 第 11 条（筛选维度含派生的已开始与「不归属任何目标」、排序以任务 ID 稳定、`status` 缺省与 `all` 的区分、按当前业务日期的期限说明、每行的本身累计耗时与不可排程原因、去重总数、新建独立任务幂等）。
