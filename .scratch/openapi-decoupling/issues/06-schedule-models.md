# 06: schedule 模块手写模型

**What to build:** schedule 模块的接口改用模块下手写的 DTO、VO 与枚举，布局与写法同 05。两个 PATCH 接口（活动标签、作息设置）中可清空的字段继续用 `JsonNullable<T>`，“未传”保持不变、“传 null”清空的语义不变。接口外部行为不变。如实施时确认 schedule 不引用 settings 的类型，可与 05 并行。

**Blocked by:** 05

**Status:** resolved

- [x] schedule 模块及其跨模块调用方不再引用生成包中属于本模块的类型
- [x] Contract Test 覆盖两个 PATCH 接口对“未传”和“传 null”的区分；行为断言与契约校验全部通过

## Comments

2026-11-20 验收通过。

- 作息与活动标签的 HTTP 模型现归属 `schedule`。当前作息页面已返回的 `RepetitionSettingsVO` 归属 `repetition`，跨模块复用的 `LocalDateTimeDTO`、`VersionedActionDTO` 和 `TimeRange` 归属 `common`。
- `jdeps` 确认 `schedule` 编译产物已无该模块的生成模型依赖，日计划与执行通过 `ScheduleService` 接收手写模型。两处生成响应还需临时转换活动标签引用及时间范围，另有 `audit` 的生成 `LastChange` 用于公共版本冲突响应。工单 07 替换相应响应及审计模型后删除这些兼容代码。
- 两个 PATCH 的契约与旧版 HTTP 实测均无可清空字段。补充的 HTTP Expect Test 记录了省略字段保留原值，显式 `null` 返回 `400 VALIDATION_FAILED` 及字段错误。周模板编辑基准、作息例外锚点等原可空入参继续保留 `JsonNullable` 三态。
- JDK 25 下 `mvn -f server/pom.xml package` 的 12 个测试全部通过，原有快照与契约校验保留。以同一个规划空间对照原版和迁移版 JAR，26 个场景的状态码、媒体类型与响应体字节一致，覆盖请求校验、读回及幂等重放。迁移版成功提交原版生成的周模板预览。
