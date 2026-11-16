# 代码结构与复用规范

AFK agent 在 `server/`、`web/` 中新建目录、文件或类型之前，必须先读本文。决策来源与取舍见 [技术选型确认](../../.scratch/planloom-clarify/issues/13-tech-selection.md) 第二轮 Q20、Q23，第三轮 Q24–Q26 与第四轮 Q27、Q28 与第五轮 Q31；`audit`、`decision` 两个模块见 [数据库设计](../../.scratch/planloom-clarify/issues/14-database-design.md) 第三轮 Q15。本文只规定结构与复用规则，不改变任何已定稿的功能、页面、接口契约、数据归属、权限或状态规则。

## 1. 全局约束

1. 后端按业务模块分包，前端按 feature 分模块；前后端模块名一致，跨模块依赖必须有明确的业务理由。
2. 优先使用已确认工具的现成能力：Spring、MyBatis-Plus、Hutool、Lombok、shadcn/ui、TanStack Router、TanStack Query、Orval。禁止重复造轮子。
3. 新建组件、工具、数据模型之前，先检查现有实现；不创建功能相同的新组件、新工具或新数据模型。
4. 不为目录完整而创建空模块、空目录、样板文件、虚假接口、无用抽象，也不写 Fake Model TDD。目录随实际功能逐步建立。
5. 架构随业务模块扩展，但不提前引入复杂的模块框架。
6. 生成代码与手写代码明确隔离；不修改生成文件来长期维护业务功能，需要改变生成结果时改契约或生成配置。

## 2. 业务模块

模块名同时用作 OpenAPI tag、后端包名（`com.planloom.<模块>`）与前端 feature 名（`web/src/features/<模块>/`），三者保持一致。本清单是唯一正式清单，其他文档只引用，不另行维护。

| 模块 | 业务范围 |
|---|---|
| `setup` | 初始化与规划空间 |
| `dayplan` | 日计划、草稿、正式计划、计划版本 |
| `execution` | 执行记录、执行时段、计划外活动、处置意愿 |
| `dayreview` | 复盘 |
| `goal` | 目标、阶段、里程碑、成果条件与成果证明 |
| `task` | 任务、子任务、任务依赖、任务归属 |
| `schedule` | 作息、周模板、作息例外、活动标签 |
| `rule` | 规则 |
| `decision` | 决策、决策关联与决策依赖 |
| `repetition` | 复习序列与复习达标 |
| `pendingchange` | 待确认变更 |
| `audit` | 操作记录、字段修订、删除记录、幂等记录及修订历史读取 |
| `stats` | 统计 |
| `snapshot` | HTML 快照 |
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
    │       │   └── entity/
    │       └── converter/
    └── resources/
        ├── application.yml
        ├── application-local.yml
        ├── application-prod.yml
        ├── mapper/
        └── db/migration/
```

1. **Controller**：HTTP 入口、参数校验、调用 Service，不放核心业务逻辑。Controller 实现 `openapi-generator` 生成的 `*Api` 接口（`interfaceOnly`），不另写一套路由与签名。
2. **Service**：业务规则、事务与模块协调；接口放 `service/`，实现放 `service/impl/`。
3. **Mapper**：继承 MyBatis-Plus `BaseMapper`，普通 CRUD、分页、条件构造不自行实现；只有多表统计、复杂关联等框架无法准确表达的查询才写 `resources/mapper/<模块>/*.xml`（MyBatis-Plus 默认 `mapper-locations` 为 `classpath*:/mapper/**/*.xml`）。
4. **模型**：
   1. `entity/`：数据库持久化对象。
   2. HTTP 请求与响应直接使用生成的 API 模型，不在 `dto/`、`vo/` 中再写一套相同形状的契约类型。
   3. `dto/`：只在 Service 之间或 Service 入参确实需要、且生成模型不适用时创建。
   4. `vo/`：只在需要生成模型以外的输出视图时创建（例如快照渲染所用的视图数据）；API 响应不建 VO。
   5. 三者都按实际需要创建，不为形式增加重复模型。
5. **Converter**：只做必要的对象转换（如 entity 与生成模型之间），不开发通用映射框架。
6. **`common/`**：只放真正跨模块复用的异常、公共错误码与枚举。`common/result/` 只承载契约规定的公共响应结构，不在契约之外自建统一包装；错误响应若采用 Spring 的 `ProblemDetail`，则不建 `result/`（由 API 草案决定）。禁止把业务逻辑堆在 `common/`。
7. **`config/`**：跨模块的框架配置，例如路由数据源、MyBatis-Plus 插件、Spring Security。
8. **生成代码**：`openapi-generator` 输出到 `target/generated-sources/openapi/`，包名 `com.planloom.generated.api` 与 `com.planloom.generated.model`，不进 `src/`、不手改。
9. **资源**：
   1. Flyway 迁移放 `db/migration/`（编程式执行时显式使用同一位置）。
   2. `application-local.yml` 用于开发运行，`application-prod.yml` 用于安装版；端口、规划空间路径等运行参数来自应用目录的本地配置文件，不写进 yml；任何 yml 都不存放 MCP 令牌或其他凭据。
   3. 应用目录默认为 `~/Library/Application Support/Planloom/`，可由环境变量 `PLANLOOM_HOME` 改写；Spring Boot、`planloom` CLI、`planloom-mcp` 与 `planloom-integrations` 都须支持。设置后只使用指定目录，目录不存在、无权限或配置无效时明确失败，不回退到默认目录。正式安装版与正式 LaunchAgent 不设置它，它只用于测试隔离；读取应用目录的逻辑直接用 Spring 与 Node 的现成配置能力，不新增通用配置框架（决策见技术选型确认第五轮 Q31）。
   4. 未实际使用的配置文件、XML 与迁移文件不提前创建。
10. **禁止**：没有业务依据的 `BaseController`、`BaseService`、自定义 ORM、通用 CRUD 包装器与重复的工具类。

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
│   ├── api/
│   │   └── generated/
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
4. **`app/`**：应用初始化、Router 实例与全局 Providers（TanStack Query 的 `QueryClient` 等）；`layouts/` 放公共布局（顶部居中主导航，见 [sitemap.md](../../.scratch/planloom-clarify/assets/sitemap.md)）。
5. **组件**：`components/ui/` 只放经 shadcn CLI 添加的基础组件；`components/common/` 只放真正跨业务复用的组件。shadcn CLI 生成的 `lib/utils.ts`（`cn`）保留原样。
6. **契约客户端**：Orval 产物统一放 `src/api/generated/`（`client: 'react-query'`，`httpClient: 'fetch'`），不手改。业务模块可以封装调用，但不重复手写相同的接口与类型。
7. **HTTP 层**：不引入 Axios，不写重复的请求层。`lib/http.ts` 只作为 Orval 的 fetch `mutator`，承载确有需要的统一处理，例如 CSRF Token 请求头与错误转换。
8. **全局目录**：`hooks/`、`types/`、`utils/` 只放真正跨模块复用的内容。`store/` 不预先创建：服务端状态用 TanStack Query，页面状态用路由 search params；需要全局客户端状态库时须先另行决定，不擅自引入。
9. **样式**：`styles/` 引入 Tailwind 与 OpenPencil 导出的 `docs/design/frontend/tokens/theme.css`，设计值只以 OpenPencil token 为来源，不手写第二套主题值（[ADR 0003](../adr/0003-ui-component-layer-and-token-chain.md)）。
10. **命名**：页面、组件与文件名遵循 [GLOSSARY.md](../../GLOSSARY.md) 中已确认的业务术语，不引入新的产品概念。
11. **环境文件**：Web 由 Spring Boot 同源托管，开发期经 Vite proxy 访问后端；`.env*` 按实际需要维护，不存放 MCP 令牌、密码等凭据。
12. **测试**：
    1. Vitest 单元测试与组件测试放在被测源码旁边，命名为 `*.test.ts` 或 `*.test.tsx`；不为单元测试另建镜像源码目录的结构。
    2. `web/tests/` 只放 Playwright 浏览器测试（Chromium、pixelmatch、横向溢出断言）。
    3. Vitest 显式限制收集范围为 `src/**/*.test.{ts,tsx}`，不收集 `tests/` 中的 Playwright 测试。
    4. Playwright 配置 `testDir: './tests'`，不收集源码旁的 Vitest 测试。
    5. 测试原则不变：不写没有实际业务价值的 Fake Model TDD。

## 5. 通用能力与样板代码

1. 工具能力的优先顺序：JDK 标准库 → Spring → Hutool（至少 `hutool-core`，其他组件按需引入，不用 `hutool-all`）→ 必要的业务代码；不为使用 Hutool 而替换更简单的标准库调用。
2. 可变类（MyBatis-Plus entity 等需要可变属性与无参构造器的类）用 Lombok 的 `@Getter`、`@Setter`、`@NoArgsConstructor` 等必要注解；Spring bean 用 `final` 字段 + `@RequiredArgsConstructor` 做构造器注入。
3. 不依赖 ORM 映射、纯粹表达不可变数据的类型，优先用 Java `record`。
4. 配置类按框架的实际绑定与实例化要求选择实现方式，不强制使用 Lombok。
5. 禁止手写 Lombok 或 `record` 已经提供的样板成员。
6. Lombok 的版本、注解处理器配置与禁用功能（`val`/`var`、`@ExtensionMethod`、`@SneakyThrows`、`lombok.experimental`）见技术选型确认 Q23。
7. 生成的类不强制改为 Lombok 或 `record`。
8. Lombok 与 `record` 都不能替代必要的业务校验。
