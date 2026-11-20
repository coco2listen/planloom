# 05: settings 与 setup 模块手写模型

**What to build:** settings 与 setup 模块的接口改用各自模块下手写的 DTO、VO 与枚举：DTO 放 `model/dto`、VO 放 `model/vo`、业务枚举与值对象放 `model/enums`，请求与响应共用的带字段嵌套对象拆成同形的 DTO 与 VO。一律用 `record`，Bean Validation 注解写在组件上，保留原生成模型的必填性、长度、范围与正则约束，类名沿用原名，JSON 序列化行为不变。接口外部行为不变。

**Blocked by:** 04

**Status:** ready-for-agent

- [ ] 两个模块（含其 Controller、Service 与跨模块调用方）不再引用生成包中属于本模块的类型
- [ ] Contract Test 的行为断言与契约校验全部通过，基线无差异
