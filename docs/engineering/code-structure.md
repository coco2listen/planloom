# 代码结构与复用规范

AFK agent 在 `server/`、`web/` 中新建目录、文件或类型之前，必须先读本文。决策来源与取舍见 [技术选型确认](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/13-tech-selection.md) 第二轮 Q20、Q23，第三轮 Q24–Q26 与第四轮 Q27、Q28 与第五轮 Q31；`audit`、`decision` 两个模块见 [数据库设计](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/14-database-design.md) 第三轮 Q15；统一响应包装与模型命名见 [API 草案与 MCP 工具映射](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/15-api-draft.md) 第一轮 Q3、Q11–Q16 与 [ADR 0012](../adr/0012-result-wrapper-and-api-model-naming.md)（不可降级的强制约束）。本文只规定结构与复用规则，不改变任何已定稿的功能、页面、接口契约、数据归属、权限或状态规则。

## 1. 全局约束

1. 后端按业务模块分包，前端按 feature 分模块；前后端模块名一致，跨模块依赖必须有明确的业务理由。
2. 优先使用已确认工具的现成能力：Spring、MyBatis-Plus、Hutool、Lombok、shadcn/ui、TanStack Router、TanStack Query。禁止重复造轮子。
3. 新建组件、工具、数据模型之前，先检查现有实现；不创建功能相同的新组件、新工具或新数据模型。
4. 不为目录完整而创建空模块、空目录、样板文件、虚假接口、无用抽象，也不写 Fake Model TDD。目录随实际功能逐步建立。
5. 架构随业务模块扩展，但不提前引入复杂的模块框架。
6. 按 [ADR 0014](../adr/0014-openapi-as-design-document.md) 在开发前评审接口契约，并按模块手写接口代码。Lombok、TanStack Router 路由树生成和 shadcn CLI 添加组件沿用各自的工具链。

## 2. 业务模块

模块名同时用作 OpenAPI tag、后端包名（`com.planloom.<模块>`）与前端 feature 名（`web/src/features/<模块>/`），三者保持一致。本清单是唯一正式清单，其他文档只引用，不另行维护。

| 模块 | 业务范围 |
|---|---|
| `setup` | 初始化与规划空间 |
| `dayplan` | 日计划、正式计划、计划版本 |
| `execution` | 执行记录、执行时段、计划外活动、处置意愿 |
| `dayreview` | 复盘、业务日期备注 |
| `goal` | 目标、阶段、里程碑、成果条件与成果证明 |
| `task` | 任务、子任务、任务依赖、任务归属、任务与内部阶段备注、条目集合及处理记录 |
| `schedule` | 作息、周模板、作息例外、活动标签 |
| `rule` | 规则 |
| `decision` | 决策、决策关联与决策依赖 |
| `repetition` | 复习序列与复习达标 |
| `pendingchange` | 待确认变更 |
| `audit` | 操作记录、字段修订、删除记录、幂等记录及修订历史读取 |
| `stats` | 统计 |
| `settings` | 日界、业务时区、启动方式 |
| `integration` | AI 集成（MCP 与 Skill 安装） |

1. 复盘统一用 `dayreview`，复习统一用 `repetition`；不建独立的 `review` 或 `revision` 模块。
2. 既有页面路由（如 `/day/:date/review`）、画板名称（如 `day-review`）与 Review Scheduler Skill 名称保持不变，不因内部模块命名而修改。
3. 模块目录按实际开发需要创建，不提前生成空目录。
4. 新增模块须先更新本表，并与 OpenAPI tag 同步。

## 3. 后端（`server/`）

根包为 `com.planloom`。

```text
server/
└── src/main/
    ├── java/com/planloom/
    │   ├── PlanloomApplication.java
    │   ├── common/
    │   │   ├── result/
    │   │   │   ├── Result.java
    │   │   │   └── ResultCode.java
    │   │   ├── exception/
    │   │   └── enums/
    │   ├── config/
    │   └── <业务模块>/
    │       ├── controller/
    │       ├── service/
    │       │   └── impl/
    │       ├── mapper/
    │       ├── model/
    │       │   ├── dto/
    │       │   ├── vo/
    │       │   ├── entity/
    │       │   └── enums/
    │       └── converter/
    └── resources/
        ├── application.yml
        ├── application-local.yml
        ├── application-prod.yml
        ├── mapper/
        └── db/migration/
```

1. **Controller**：负责 HTTP 入参绑定、校验与调用 Service，业务逻辑由 Service 承担。
   1. 类上用 `@RequestMapping("/api")` 声明前缀。方法依次使用 `@Operation(summary, description)`、只写路径的专用映射注解（如 `@GetMapping`、`@PatchMapping`），以及固定状态需要的 `@ResponseStatus`。动态状态取自实际写入或幂等重放结果。
   2. `@Operation` 的 `summary` 和 `description` 逐字引用对应 operation 的中文摘要和英文说明。未提供 `description` 时只写 `summary`。依赖锁定版本的 `swagger-annotations`。注解仅用于描述接口，服务端无需 springdoc、`/v3/api-docs` 或 Swagger UI。
   3. 每个参数单独一行，保留绑定与校验注解、必填性及默认值。方法签名结束后空一行再写方法体。成功方法返回具体的 `Result<XxxVO>` 或 `Result<Void>`。
   4. 方法用 `@McpTool("工具名")` 声明 MCP 调用权限，工具名取自对应 operation 的 `x-mcp-tool`。未标注的方法默认仅允许 Web 调用。仅允许 MCP 调用的接口在注解上显式声明。
2. **Service**：业务规则、事务与模块协调；普通 Service 只声明接口，公共方法显式写 public；所有实现（包括单行操作）放在 `service/impl/*ServiceImpl`。
3. **Mapper**：常规 CRUD、存在性、计数和分页使用 BaseMapper；按主键调用 `selectById`，单表条件统一使用 `Wrappers.<实体类型>query()` 与字符串列名。按 [ADR 0005](../adr/0005-backend-runtime-and-persistence.md)，`PlanVersionMapper.page` 使用注解 SQL 为正式计划版本游标分页绑定 SQLite `LIMIT` 参数。每条业务查询最多读取两张表，计入子查询、CTE 和集合分支。复杂两表查询可保留 Mapper XML 并记录原因。使用业务复合主键的 `task_note`、`day_note` 显式绑定各主键列，并用 SQLite UPSERT 原子执行按键写入。超限查询由 ServiceImpl 在同一事务内拆分，收集关联键后用 IN 批读，合并时保持缺失关联、排序、去重和分页语义。
4. **模型**：
   1. `entity/`：数据库持久化对象，类名用业务对象名，不加 `Entity` 后缀（`Goal`、`Task`）。
   2. `dto/` 存放手写的请求 DTO，`vo/` 存放手写的响应 VO。两者一律使用 Java `record`，在组件上声明 Bean Validation 注解，覆盖必填性、长度、范围与正则等约束。保留 API 的 JSON 字段名及空值输出规则。
   3. 请求与响应共用的带字段嵌套对象分别定义同形 DTO 和 VO。业务枚举与值对象放在归属模块的 `model/enums/`，其他模块按业务依赖引用。
   4. PATCH 中可以清空的字段使用 `JsonNullable<T>`。未传字段保持原值，显式传 `null` 清空，传非空值则更新。
   5. 按实际需要创建目录。例如 `goal/model/dto/CreateGoalDTO.java`、`goal/model/vo/GoalDetailVO.java` 与 `goal/model/entity/Goal.java`。
5. **Converter**：只做必要的对象转换，例如 entity 与 VO 之间的转换。
6. **`common/`**：只放真正跨模块复用的类型。`Problem` 与 `ProblemCode` 放在 `common/exception/`，业务规则由各模块维护。
7. **统一响应（强制，不可降级）**：
   1. `common/result/` 定义 `public record Result<T>(ResultCode code, String message, T data)` 与 `ResultCode`（`SUCCESS`、`PENDING_CHANGE_CREATED`）。`Result<T>` 是后端唯一的成功响应包装类：所有业务 API 的成功响应（单对象、列表、分页、页面聚合模型、待确认变更）都用它；不用 `ApiResponse<T>`、`GoalVOResult` 等独立包装类，不用 `Result<Object>`、原始类型、无约束 Map 或不安全转换。
   2. 不返回业务数据的成功操作用 `Result<Void>`（`data: null`），不用 `204` 绕过包装（HTTP 协议本身禁止响应体的情况除外）。
   3. Controller 直接返回具体的 `Result<XxxVO>`。契约中的具体响应 schema 用于描述 HTTP 响应。
   4. 错误统一由全局异常处理返回手写的 `Problem`（`application/problem+json`），覆盖业务异常、参数校验、JSON 解析与 Spring Security 拒绝；保留真实 HTTP 状态码，不暴露堆栈、令牌、数据库路径等敏感信息。不用 Spring `ProblemDetail`。
   5. `message` 是中文展示文本，不参与逻辑判断。
   6. 不通过隐式包装或解包让实际 HTTP 响应与契约不一致。
8. **类命名（强制）**：

   | 类型 | 命名 | 示例 |
   |---|---|---|
   | DTO | `DTO` 后缀 | `CreateGoalDTO` |
   | VO | `VO` 后缀 | `GoalDetailVO` |
   | Entity | 业务对象名，不加 `Entity` 后缀 | `Goal` |
   | Controller | `Controller` 后缀 | `GoalController` |
   | Service | `Service` 后缀 | `GoalService` |
   | Service 实现 | `ServiceImpl` 后缀 | `GoalServiceImpl` |
   | Mapper | `Mapper` 后缀 | `GoalMapper` |
   | Converter | `Converter` 后缀 | `GoalConverter` |

   请求顶层与嵌套模型使用 `DTO`，响应顶层与嵌套模型使用 `VO`。业务值对象、枚举、`Problem` 及其细节模型、包装响应 schema 无需使用 DTO/VO 后缀。
9. **`config/`**：跨模块的框架配置，例如规划空间数据源、MyBatis-Plus 插件、Spring Security。
10. **Java 规范**：
    1. 手写生产与测试代码遵循阿里巴巴 Java 规范，Service 接口方法保留显式的 `public`，p3c 规则集排除与此冲突的规则。
    2. Spotless 与 VS Code 共用官方 Eclipse 格式化配置，使用 4 空格缩进，单行最多 120 列。长调用按完整实参换行，长签名按完整形参换行，Service 接口方法之间留空行，导入使用显式类型。
    3. 每个类的中文 Javadoc 写明用途、`@author silas` 和创建日期。日期取文件在 Git 的首次提交日期，新建文件用创建日期。接口方法、Controller 方法和 Mapper 自定义方法写明用途、参数、返回值和可能抛出的异常，枚举和常量也写 Javadoc。保留原有术语和标识符，`@Override` 方法继承文档，私有方法的注释只解释跨日、幂等一类不直观的业务判断。
    4. 编译开启 `javac -Xlint:all`。Spotless 与 p3c 检查覆盖生产与测试源码，违规时阻断 `mvn verify`。
11. **资源**：
   1. Flyway 迁移放 `db/migration/`（编程式执行时显式使用同一位置）。
   2. `application-local.yml` 用于开发运行，`application-prod.yml` 用于安装版；端口、规划空间路径等运行参数来自应用目录的本地配置文件，不写进 yml；任何 yml 都不存放 MCP 令牌或其他凭据。
   3. 应用目录默认为 `~/Library/Application Support/Planloom/`，可由环境变量 `PLANLOOM_HOME` 改写；Spring Boot、`planloom` CLI、`planloom-mcp` 与 `planloom-integrations` 都须支持。设置后只使用指定目录，目录不存在、无权限或配置无效时明确失败，不回退到默认目录。正式安装版与正式 LaunchAgent 不设置它，它只用于测试隔离；读取应用目录的逻辑直接用 Spring 与 Node 的现成配置能力，不新增通用配置框架（决策见技术选型确认第五轮 Q31）。
   4. 未实际使用的配置文件、XML 与迁移文件不提前创建。
12. **禁止**：没有业务依据的 `BaseController`、`BaseService`、自定义 ORM、通用 CRUD 包装器与重复的工具类。
13. **跨模块业务协作**（[契约草案：goal、task、pendingchange 与 decision](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/49-contract-goal-task.md) 第二轮 Q24）：
   1. 跨模块写入只经对应业务模块提供的 Service 能力，不直接访问其他模块的 Mapper，不走内部 HTTP 请求或异步事件。
   2. 需要原子完成的跨模块操作共用既有的 SQLite `DEFERRED` 写事务、同一事务管理器与事务上下文，使用默认 `REQUIRED` 传播，不用 `REQUIRES_NEW` 等独立事务提交其中一部分。
   3. 依赖可能成环时，由触发方定义业务专属接口、由业务归属模块实现，例如 pendingchange 定义 `PendingChangeExecutor`（按变更类型做影响计算、校验与执行），goal 定义 `GoalDeletionParticipant`，task 定义 `TaskCompletionParticipant`。必要时把 Service 拆成职责明确的编排 Bean 与核心业务 Bean，例如创建待确认变更的入口不依赖执行器、确认入口调用执行器、领域核心写入不反向调用确认入口；类名只是示例，不机械创建。
   4. 实际 Spring Bean 依赖图必须无环，不能只看接口声明或包依赖；禁止用 `@Lazy`、`allow-circular-references`、从 `ApplicationContext` 动态取 Bean 等方式掩盖循环依赖。
   5. 不新增业务编排模块、通用工作流框架或事件总线；只在确有职责划分与依赖问题时拆分，不为每个 Service 机械增加接口层或执行器。
   6. 实现切片必须用真实 Spring 容器启动测试与跨模块事务回滚测试验证，重点覆盖目标永久删除、待确认变更确认、任务完成自动开启复习序列、撤销任务完成与 execution 的组合完成。
   7. 初始化、启动方式与 AI 集成的外部操作（文件、launchctl、安装器子进程）不在数据库事务中执行，都设超时；复用 JDK 进程与文件 API、Spring 与 Flyway 的现有能力，不新增任务调度、工作流或备份框架。
14. **业务当前时刻**（[ADR 0013](../adr/0013-test-business-clock.md)）：业务代码只经注入的 `java.time.Clock` bean 取当前时刻，每次请求取一次并复用；`MetaObjectHandler` 填充与依赖当前时间的后台任务同样从它采样，不直接调用 `Instant.now()`、`LocalDateTime.now()` 或依赖数据库时间默认值。测试时钟（`PLANLOOM_HOME` 下的 `test-clock.json`）只在测试 profile 中生效，不新增 HTTP 端点或通用时间框架。

## 4. 前端（`web/`）

```text
web/
├── public/
├── src/
│   ├── app/
│   │   ├── App.tsx
│   │   ├── router.tsx
│   │   └── providers.tsx
│   ├── routes/
│   │   └── __root.tsx
│   ├── routeTree.gen.ts
│   ├── layouts/
│   │   └── MainLayout.tsx
│   ├── features/
│   │   └── <业务模块>/
│   │       ├── api/
│   │       ├── components/
│   │       ├── hooks/
│   │       ├── pages/
│   │       └── types/
│   ├── components/
│   │   ├── ui/
│   │   └── common/
│   ├── hooks/
│   ├── lib/
│   │   └── http.ts
│   ├── store/
│   ├── types/
│   ├── utils/
│   ├── styles/
│   ├── assets/
│   ├── pages/
│   └── main.tsx
├── tests/
├── .env.example
├── .env.development
├── .env.production
├── eslint.config.js
├── tsconfig.json
├── vite.config.ts
├── package.json
└── index.html
```

1. **`features/<模块>/`**：模块专属的 API 封装、组件、hooks、页面与类型；模块私有内容不放到全局目录。
2. **路由**：TanStack Router 文件路由。`src/routes/` 是路由入口，`routeTree.gen.ts` 由 `@tanstack/router-plugin` 生成、不手改；`app/router.tsx` 如存在，只创建 Router 实例，不手写路由映射。业务页面放 `features/<模块>/pages/`，由 `routes/` 中的路由文件引用。
3. **`src/pages/`**：只放不属于任何 feature 的页面（例如未匹配路由页）；没有这类页面时不创建。
4. **`app/`**：应用初始化、Router 实例与全局 Providers（TanStack Query 的 `QueryClient` 等）；`layouts/` 放公共布局（顶部居中主导航，见 [sitemap.md](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/assets/sitemap.md)）。
5. **组件**：`components/ui/` 只放经 shadcn CLI 添加的基础组件；`components/common/` 只放真正跨业务复用的组件。shadcn CLI 生成的 `lib/utils.ts`（`cn`）保留原样。
6. **接口代码**：对照评审后的契约手写请求函数、TanStack Query hooks 与 Zod 校验，放在 feature 的 `api/`，相应模块类型放在 `types/`。改动接口代码时保留查询键、缓存失效、写入后回读与提交前校验行为。
7. **HTTP 层**：各 feature 复用 `lib/http.ts` 的请求函数，由它统一设置 CSRF 请求头、将 `Problem` 转换为 `ProblemError`，并返回完整的 `Result` 包装。业务代码经类型访问 `data`。
8. **全局目录**：`hooks/`、`types/`、`utils/` 只放真正跨模块复用的内容。`store/` 不预先创建：服务端状态用 TanStack Query，页面状态用路由 search params；需要全局客户端状态库时须先另行决定，不擅自引入。
9. **样式**：`styles/` 引入 Tailwind 和仓库维护的 `docs/design/frontend/tokens/theme.css`。主题值统一在该文件维护，组件通过语义令牌引用（[ADR 0003](../adr/0003-ui-component-layer-and-token-chain.md)）。
10. **命名**：页面、组件与文件名遵循 [GLOSSARY.md](../../GLOSSARY.md) 中已确认的业务术语，不引入新的产品概念。
11. **环境文件**：Web 由 Spring Boot 同源托管，开发期经 Vite proxy 访问后端；`.env*` 按实际需要维护，不存放 MCP 令牌、密码等凭据。
12. **测试**：
    1. Vitest 单元测试与组件测试放在被测源码旁边，命名为 `*.test.ts` 或 `*.test.tsx`；不为单元测试另建镜像源码目录的结构。
    2. `web/tests/` 只放 Playwright 浏览器测试（Chromium、pixelmatch、横向溢出快照）。
    3. Vitest 显式限制收集范围为 `src/**/*.test.{ts,tsx}`，不收集 `tests/` 中的 Playwright 测试。
    4. Playwright 配置 `testDir: './tests'`，不收集源码旁的 Vitest 测试。
    5. 测试原则不变：不写没有实际业务价值的 Fake Model TDD。

## 5. 通用能力与样板代码

1. 语义匹配时优先使用 Hutool（至少 `hutool-core`），替换前核对空值、时间和边界行为；其余按需使用 JDK 或 Spring 的现成能力。手写生产与测试 Java 使用显式局部类型和显式 public 公共方法。长调用按完整实参换行，注释说明跨日等业务判断的缘由。
2. 可变类（MyBatis-Plus entity 等需要可变属性与无参构造器的类）用 Lombok 的 `@Getter`、`@Setter`、`@NoArgsConstructor` 等必要注解；Spring bean 用 `final` 字段 + `@RequiredArgsConstructor` 做构造器注入。
3. 不依赖 ORM 映射、纯粹表达不可变数据的类型，优先用 Java `record`。
4. 配置类按框架的实际绑定与实例化要求选择实现方式，不强制使用 Lombok。
5. 禁止手写 Lombok 或 `record` 已经提供的样板成员。
6. Lombok 的版本、注解处理器配置与禁用功能（`val`/`var`、`@ExtensionMethod`、`@SneakyThrows`、`lombok.experimental`）见技术选型确认 Q23。
7. 生成的类不强制改为 Lombok 或 `record`。
8. Lombok 与 `record` 都不能替代必要的业务校验。

## 6. 评估资产（`local/evals/`、`skills/<name>/evals/`）

决策见 [MCP 与 Skill 评估种子数据](https://github.com/coco2listen/planloom/blob/d7a55db02ec15d233c67b2f27b854b490614c2c3/.scratch/planloom-clarify/issues/53-mcp-eval-seed-data.md)。评估只用真实 Codex 执行（技术选型确认第五轮 Q30、Q31）。

1. `local/evals/` 属于 `local/` 的 TypeScript 工程，存放：
   1. `seeds/full-world.yaml`、`seeds/blank-world.yaml`：声明式种子定义，由构建器经正式 API 按业务日推进测试时钟写入；
   2. `scenarios/`：场景目录（世界、状态叠加层、时钟设定、运行中干预、所涉规则、期望快照路径）；
   3. `mcp-questions.xml`：MCP 只读问答集；
   4. `expected/`：期望快照（确定性投影）；
   5. 最小运行脚本（读用例、执行 Codex、保存轨迹、生成投影并比对），通过手写 HTTP 客户端调用正式 API，复用已有请求代码；
   6. `.cache/`：按缓存键生成的规划空间模板，加入 `.gitignore`，不提交。
2. `skills/<name>/evals/evals.json` 只放该 Skill 的提示词、正反触发用例与多轮脚本回复，按场景编号引用 `local/evals/scenarios/`，不另写种子数据；新增场景须写入场景目录。
3. `local/evals/` 不引用 `skills/` 的内容；Skill 评估运行时由运行脚本把 `skills/<name>/` 放进测试工作目录的 `.agents/skills/`。
