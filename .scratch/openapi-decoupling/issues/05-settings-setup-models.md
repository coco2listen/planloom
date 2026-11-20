# 05: settings 与 setup 模块手写模型

**What to build:** settings 与 setup 模块的接口改用各自模块下手写的 DTO、VO 与枚举：DTO 放 `model/dto`、VO 放 `model/vo`、业务枚举与值对象放 `model/enums`，请求与响应共用的带字段嵌套对象拆成同形的 DTO 与 VO。一律用 `record`，Bean Validation 注解写在组件上，保留原生成模型的必填性、长度、范围与正则约束，类名沿用原名，JSON 序列化行为不变。接口外部行为不变。

**Blocked by:** 04

**Status:** resolved

- [x] 两个模块（含其 Controller、Service 与跨模块调用方）不再引用生成包中属于本模块的类型
- [x] Contract Test 的行为断言与契约校验全部通过，基线无差异

## Comments

2026-11-20 验收通过。

- `setup` 和 `settings` 的运行时代码已改用各自模块的手写模型，公共 `Problem` 与 `schedule` 预览亦改用这些类型。使用 `jdeps` 核对两个模块的编译产物，未发现对生成模型的引用。已实现接口没有共用的带字段请求和响应模型。`LocalDateTimeDTO` 只出现在作息、日计划与执行接口的请求中，日界解析 Service 直接接收本地时刻和偏移。日计划原生成响应仍需临时转换 `BusinessDayVO`，由工单 07 迁移该响应时移除 `DayPlanServiceImpl.generatedBusinessDay`。
- 使用 Lombok 的 Jackson 3 builder 绑定请求 record，以保留省略字段后的 Bean Validation 及显式 `null` 的拒绝路径。必输但可为 `null` 的响应字段使用 `@JsonInclude(ALWAYS)`。request DTO 及参与预览指纹计算的响应 record 按原 JSON 属性顺序声明组件，以保留已有幂等请求和待应用的预览。
- JDK 25 下 `mvn -f server/pom.xml package` 通过，11 个测试全部通过，保留原契约校验和快照。对照原版和迁移版可执行 JAR，34 个 HTTP 场景的状态码、媒体类型和 JSON 响应一致，独立规划空间的路径、PID 与预览指纹按动态值归一化。使用同一个规划空间另核对两种日界预览的原始响应及 `previewBasis`，升级后仍能提交升级前生成的预览，并能重放升级前写入的幂等请求。
