# 03: 查询业务日期及调整日界

**What to build:** 用户调整日界或查看业务日期时，仍能得到准确的模板生效状态和日期引用信息。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 用周模板版本 Mapper 的单表存在性查询核对模板生效前一天和生效当日的行为。
- [x] 将五表引用检查拆为同一事务内的查询，由 ServiceImpl 合并引用标记；覆盖同一业务日期被多类记录同时引用的场景。
- [x] 通过设置 HTTP 入口核对业务日期查询、日界切换和已有错误响应，以确定性期望检查边界时刻的结果。
- [x] 手写 Controller 显式声明请求映射和参数绑定，成功方法直接返回 Result<T>；普通 Service 是接口，具体业务逻辑放在 ServiceImpl。
- [x] 本票涉及的手写生产与测试 Java 使用显式类型、显式 public 公共方法和语义匹配的 Hutool 方法；按完整参数换行，用注释解释业务判断。
- [x] 常规 CRUD 优先用 BaseMapper；单表条件查询采用 `Wrappers.<实体类型>query()` 和字符串列名，按主键直接查询。每条业务查询最多访问两张表，计入子查询、CTE 和集合分支；超限时在同一事务内拆分、批量关联并由 ServiceImpl 合并。
- [x] 复用现有 HTTP 契约测试，以确定性 Expect Test 验收；核对状态码、响应头、成功体与错误体，审阅预期输出差异。

## Comments

SettingsController 的 6 个 operation 已核对。ScheduleContractTest 在真实规划空间核对模板生效前一天与当天的 [false, true]；DayPlanContractTest 从日界预览 HTTP 响应读回同一日期的 ["DRAFT","FORMAL_PLAN"]。五个引用存在性查询由同一只读事务内的 ServiceImpl 合并；BusinessDayMapper.xml 已移除。
