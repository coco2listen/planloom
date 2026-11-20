# 04: 管理周模板、作息例外和活动标签

**What to build:** 用户可以维护周模板、覆盖或恢复指定日期的作息，并查看活动标签引用情况。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 通过作息 HTTP 入口验证模板、例外和标签的读写，以及创建、幂等重放、校验失败时的状态码和响应。
- [x] 用确定性期望核对时段排序、起止时间相等时的跨日处理和可分配状态；长 VO 构造调用应能逐项核对实参。
- [x] 核对标签引用日期的去重和排序，逐项说明保留两表 Mapper XML 的理由。模板生效与目标日期的存在性判断归 03。
- [x] 手写 Controller 显式声明请求映射和参数绑定，成功方法直接返回 Result<T>；普通 Service 是接口，具体业务逻辑放在 ServiceImpl。
- [x] 本票涉及的手写生产与测试 Java 使用显式类型、显式 public 公共方法和语义匹配的 Hutool 方法；按完整参数换行，用注释解释业务判断。
- [x] 常规 CRUD 优先用 BaseMapper；单表条件查询采用 `Wrappers.<实体类型>query()` 和字符串列名，按主键直接查询。每条业务查询最多访问两张表，计入子查询、CTE 和集合分支；超限时在同一事务内拆分、批量关联并由 ServiceImpl 合并。
- [x] 复用现有 HTTP 契约测试，以确定性 Expect Test 验收；核对状态码、响应头、成功体与错误体，审阅预期输出差异。

## Comments

ScheduleController 的 15 个 operation 已核对。ScheduleContractTest 的 3 个场景覆盖保存与重放、校验失败、跨日和夏令时、标签禁用与生效版本变化。referencedDates 保留两表 XML，在例外时段筛选标签，经其所属例外取得业务日期，用 DISTINCT 与 ORDER BY 返回去重且有序的日期。模板版本分页、时段和例外改为按关联键批读。
