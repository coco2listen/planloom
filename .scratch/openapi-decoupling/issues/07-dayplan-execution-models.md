# 07: dayplan 与 execution 模块手写模型

**What to build:** dayplan 与 execution 模块的接口改用各自模块下手写的 DTO、VO 与枚举，布局与写法同 05。两个模块的模型互相引用（如日计划视图包含计划项执行视图），因此在同一工单中完成。5 个 PATCH 接口（草稿条目、计划项、计划外活动、计划项执行、执行时段）中可清空的字段继续用 `JsonNullable<T>`，ServiceImpl 中“不改”与“清空”的判断不变。接口外部行为不变。

**Blocked by:** 06

**Status:** ready-for-agent

- [ ] 后端不再引用生成包中的任何类型（生成器仍在，但已无调用方）
- [ ] Contract Test 覆盖 5 个 PATCH 接口对“未传”和“传 null”的区分；行为断言与契约校验全部通过
