# 02: 初始化及接续规划空间

**What to build:** 用户可以查询初始化状态、创建规划空间并接续已有空间，获得与迁移前一致的状态与响应。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 通过初始化 HTTP 入口验证未初始化状态、参数错误、创建成功与接续已有空间，核对状态码、响应头、Result 和 Problem。
- [x] 覆盖上述流程所调用的初始设置、快照状态及持久化路由；通过已有初始化契约测试与数据源路由测试核对接续后的读取与写入。
- [x] 手写 Controller 显式声明请求映射和参数绑定，成功方法直接返回 Result<T>；普通 Service 是接口，具体业务逻辑放在 ServiceImpl。
- [x] 本票涉及的手写生产与测试 Java 使用显式类型、显式 public 公共方法和语义匹配的 Hutool 方法；按完整参数换行，用注释解释业务判断。
- [x] 常规 CRUD 优先用 BaseMapper；单表条件查询采用 `Wrappers.<实体类型>query()` 和字符串列名，按主键直接查询。每条业务查询最多访问两张表，计入子查询、CTE 和集合分支；超限时在同一事务内拆分、批量关联并由 ServiceImpl 合并。
- [x] 复用现有 HTTP 契约测试，以确定性 Expect Test 验收；核对状态码、响应头、成功体与错误体，审阅预期输出差异。

## Comments

SetupController 的 6 个 operation 已逐一核对。SetupContractTest 覆盖初始化、位置检查、参数错误、成功与 Problem 的媒体类型及 CSRF Cookie，PersistenceRoutingTest 覆盖真实 SQLite 读写路由。setup_http.py 的默认、--recovery、--clock 三组真实 JAR 快照分别核对接续、失败恢复和时钟隔离。WorkspaceDatabase 对尚未接入路由的候选库、Flyway 状态及连接 PRAGMA 的探测，以及 RoutingDataSource 的物理连接健康检查，继续使用目标连接直接读取；每条仅涉及一张表或连接属性。
