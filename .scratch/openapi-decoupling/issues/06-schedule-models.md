# 06: schedule 模块手写模型

**What to build:** schedule 模块的接口改用模块下手写的 DTO、VO 与枚举，布局与写法同 05。两个 PATCH 接口（活动标签、作息设置）中可清空的字段继续用 `JsonNullable<T>`，“未传”保持不变、“传 null”清空的语义不变。接口外部行为不变。如实施时确认 schedule 不引用 settings 的类型，可与 05 并行。

**Blocked by:** 05

**Status:** ready-for-agent

- [ ] schedule 模块及其跨模块调用方不再引用生成包中属于本模块的类型
- [ ] Contract Test 覆盖两个 PATCH 接口对“未传”和“传 null”的区分；行为断言与契约校验全部通过
