# 07: 收尾生成配置、工程规范与全量验收

**What to build:** 维护者可以从干净工作区生成模型、构建并验证整个 S1 后端，依据更新后的规范继续开发。

**Blocked by:** 01、02、03、04、05、06

**Status:** ready-for-agent

- [ ] 核对全部已实现 HTTP 方法与路径，确认 Controller 已自行声明映射和参数绑定，再移除旧 API 接口生成配置。保留 DTO、VO、Problem 的生成和 OpenAPI 契约校验。
- [ ] 同步 ADR 0005、0006、0012 及工程规范，覆盖返回类型、路由、Service 分层、Java 可读性、Hutool 和 MyBatis-Plus 规则。
- [ ] 核查全部手写生产与测试 Java，补齐共享模块遗漏的显式类型、公共方法修饰符、Service 分层、Hutool、换行和业务注释要求。
- [ ] 逐项核对 S1 手写业务 SQL 与原 Lambda 查询的迁移或保留理由；展开 SQL 片段、子查询、CTE 和集合分支，检查每条业务查询最多访问两张表。
- [ ] 从干净产物完成模型生成、编译和完整后端回归，核对固定与动态成功状态码、响应头、Result 和 Problem。按 Spec 验收项记录结果和证据。
