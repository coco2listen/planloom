# 13: 技术选型确认

Type: grilling
Status: resolved
Blocked by: 01, 08, 09, 10, 11, 12, 23, 24, 25

## Question

基于五张检索 ticket 的结论，逐项确认后端、数据库、迁移、契约工具链、前端配套库（路由、请求、表单、日期、图表）、MCP 语言与传输、测试与本地运行方案，每项一篇 ADR。组件库、样式与主题方案、日计划时间轴方案已拆到 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md)，本 ticket 在其结论基础上确认配套库的兼容性。

## Comments

- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q14：业务日期与时间区间由服务端按 `java.time` 规则计算，前端只显示结果；前端日期库的选型与用法须与此一致，见 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md)。
- 来自 [HTML 快照与本地服务](07-snapshot-and-service.md) Q5、Q6、Q10、Q12–Q14：本地运行用 LaunchAgent，不配置 `KeepAlive`（本机 `man launchd.plist`：`KeepAlive` 隐含 `RunAtLoad`），只按 `RunAtLoad` 区分「手动启动」与「登录后自动启动」，默认手动；启动方式的真相来源是系统中的实际配置，须能识别「配置无法识别」与「非受管进程」；`planloom` CLI 在服务停止时须可独立运行，进程身份依据须能防 PID 重用；只监听 `127.0.0.1`，CLI、Spring Boot 与 MCP 共用同一份本地配置（含端口），端口被占用时报错；Host 校验、按请求类别区分的 Origin/`Sec-Fetch-Site`/CSRF 过滤、MCP 本机访问令牌（`0600`）的生成与轮换、最小化健康检查端点。Q3、Q11：快照的原子替换须核实 APFS 能力；生成须串行化或可合并，并保证旧数据不覆盖新数据；正常停止前生成快照。
- 来自 [MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md)（已完成）：主方案成立；业务分页须引入 `mybatis-plus-jsqlparser`；只读事务须经自定义事务管理器路由到读池，`LazyConnectionDataSourceProxy` 会在 BUSY 后泄漏连接，不可用；Hikari 须在 `SQLITE_BUSY` 时驱逐连接；JVM 加 `--enable-native-access=ALL-UNNAMED`；构建须显式选 JDK 25（jenv shim 的 `mvn` 会用 21）。细节与 Verified/Failed/Unverified 见该 ticket 的 `## Answer`，ADR 0005 据此定稿。
- 来自 [前端组件库与 UI 相关选型确认](24-ui-stack-selection.md)：已定 shadcn/ui（Radix）+ Tailwind v4、`lucide-react`、shadcn Calendar（`react-day-picker` 10，依赖 date-fns 4 与 `@date-fns/tz`）；全局日期库仍由本 ticket 决定，须确认路由、请求、表单、日期、图表等配套库与上述选型兼容。

## Answer

> 部分已被取代（2026-11-21）：与 `/setup`、初始化、初始化接续、接入已有规划空间或 `NOT_INITIALIZED` 有关的结论已由 [ADR 0015](../../../docs/adr/0015-planning-space-auto-provisioning.md) 与 [加减法讨论](../../planloom-trim/issues/01-trim-grilling.md) 需求 1 取代。

已完成：第一至六轮（Q1–Q36）已确认，[MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md) 主方案成立，六篇 ADR 已定稿：[0005 后端运行时与持久化](../../../docs/adr/0005-backend-runtime-and-persistence.md)、[0006 OpenAPI 契约与工具链](../../../docs/adr/0006-openapi-contract-and-toolchain.md)、[0007 前端配套库](../../../docs/adr/0007-frontend-supporting-libraries.md)、[0008 本地服务与请求防护](../../../docs/adr/0008-local-service-launchd-and-request-protection.md)、[0009 Skill 与 MCP 分发](../../../docs/adr/0009-skill-and-mcp-distribution.md)、[0010 测试基线](../../../docs/adr/0010-test-baseline.md)。各项 **Unverified** 已写入对应 ADR 的 Consequences，由实现切片负责验证。第六轮确认图结构、排程冲突与状态转换不新增技术选型，不写 ADR。

本轮新要求优先于此前与之冲突的推荐：数据访问由 `JdbcClient` 手写 SQL 改为 MyBatis-Plus；取消 Safari 与 WebKit 测试；Skill 与 MCP 改为快捷安装，不再要求用户手工注册。

### 第一轮（Q1–Q14，已确认）

本 ticket 内完成的事实核对：

- **Verified**（2026-11-15，官方 npm registry 与 Maven Central）：五张检索 ticket 记录的版本均无漂移；Spring Boot `4.2.0` 尚未 GA（仅 `4.2.0-RC2`）。补充事实：`msw` latest 为 `3.0.6`（2.x 最后一版 `2.15.0`）；`typescript` 6.x 最新为 `6.0.3`；`vitest` `5.1.0` 的 peer 接受 Vite 8；本机 `oasdiff` 为 `1.34.1`，GitHub latest 为 `v1.38.0`；本机 JDK 有 25.0.4.1（默认）、21.0.11、17 与 `brew` 的 `openjdk 27`；Node v24.22.3，npm 11.19.1，Maven 3.10.0。
- **Verified**（本机探针）：`launchctl bootstrap gui/<uid>` 可加载 `~/Library/LaunchAgents` 以外路径的 plist（`RunAtLoad=false`）；`kickstart`、`kill SIGTERM`、`bootout` 正常；`launchctl print` 报告 `last exit code = 0` 与 `last terminating signal = Killed: 9`。APFS 上 Java `Files.move(ATOMIC_MOVE, REPLACE_EXISTING)` 同目录替换成功。
- **Verified**（Maven Central 与 GitHub）：`mybatis-plus-spring-boot4-starter` 最新为 `3.5.18.1`（2026-10-27，基于 `spring-boot-dependencies` 4.1.0 与 `mybatis-spring` 4.1.0；`maven-metadata.xml` 的 `<latest>` 字段显示 `3.5.18`，是版本排序造成的，不代表 3.5.18.1 不是最新）；`cn.hutool:hutool-core` 最新为 `5.8.48`（2026-10-09）；`claude mcp` 提供 `add`、`add-json`、`get`、`list`、`remove`，`codex mcp` 提供 `add`、`get`、`list`、`remove`，其中 Codex 的 `get`、`list` 支持 `--json`，Claude Code 的 `get` 只有文本输出。

1. **仓库布局与包管理**：单仓库，`server/`（Spring Boot）、`web/`（React）、`local/`（Node：CLI 与 MCP）、`docs/contracts/`（2026-11-18 用户决定由 `contracts/` 移入）、`docs/design/frontend/`、`skills/`。Node 用 npm workspaces、精确依赖版本并提交 `package-lock.json`，仓库根 `.npmrc` 固定 `registry=https://registry.npmjs.org` 与 `save-exact=true`；Java 用 Maven Wrapper。不引入 Gradle 或 pnpm。
2. **后端版本线**：Spring Boot 4.1 稳定版本线，精确版本按已核实结果锁定（当前 `4.1.2`），不采用未 GA 的 4.2；4.2 GA 后作为单独升级评估。Boot 管理的依赖优先遵循 BOM，其他依赖独立锁定兼容版本。
3. **数据库与数据访问**：SQLite（数据存储）+ `sqlite-jdbc`（底层 JDBC 驱动，MyBatis-Plus 与 Flyway 都经它连接）+ **MyBatis-Plus**（业务数据访问框架）+ Flyway（结构迁移）。
   1. 使用 `mybatis-plus-spring-boot4-starter`，优先评估 `3.5.18.1`；须实测与 Spring Boot 4.1、Java 25、SQLite 的兼容性。
   2. 常规 CRUD 使用 `BaseMapper`、`IService`、`LambdaQueryWrapper` 等现成能力，不重复编写通用 CRUD、分页与条件构造工具。
   3. 多表统计、复杂关联或框架无法准确表达的 SQL，用 MyBatis Mapper/XML 实现必要的业务查询，但不重复实现框架已有能力。
   4. 不引入普通 MyBatis Starter、JPA、Spring Data JDBC，也不把 `JdbcClient` 作为主数据访问方式。
   5. 数据库文件固定为 `<规划空间>/planloom.db`。
   6. 保留 WAL、外键约束、`busy_timeout` 与写事务一致性要求（写事务避免读升级写导致的 `SQLITE_BUSY`）。
   7. 服务启动时可能尚未完成 `/setup`、没有数据库。`/setup` 完成后须在**不重启 Spring Boot** 的前提下完成数据库创建、Flyway 迁移以及 MyBatis-Plus 数据访问组件的可用状态切换。
   8. 须实测动态初始化能否正常创建或启用 `DataSource`、`SqlSessionFactory`、Mapper 与事务管理器，不假定 Starter 支持启动后的动态数据源注册。
   9. 遇到真实兼容性问题时，优先寻找成熟框架支持的实现方式；不退回 `JdbcClient`，不自行开发复杂的 ORM 框架。
   10. 事务、并发、状态校验与数据一致性继续遵守已定业务规则。
4. **规划空间以外的本机文件**：应用目录 `~/Library/Application Support/Planloom/` 存放本地服务配置（端口、规划空间路径）、MCP 令牌（`0600`）、手动模式 launchd plist 与安装后的程序；日志在 `~/Library/Logs/Planloom/`；`/setup` 默认建议规划空间为 `~/Planloom`，不放在 `~/Documents`、`~/Desktop` 或 iCloud Drive 下；选择云同步目录时提示数据库文件可能因同步损坏；服务运行安装目录中的程序，不直接运行仓库构建产物。**Unverified**：launchd 拉起的 JVM 访问受隐私保护目录时是否被拒绝。应用目录可由 `PLANLOOM_HOME` 改写，仅用于测试隔离（第五轮 Q31）。
5. **契约工具链**：`openapi-generator` `spring` 生成器（`interfaceOnly`、`useSpringBoot4`、`useJackson3`、`documentationProvider=none`、`annotationLibrary=none`）；`orval` 精确锁版本、一份配置两个 project（Web 用 `react-query`；MCP 用 `fetch` + `zod`，工具注册手写，并由脚本比对 `x-mcp-tool` 与注册表，不用 `client: 'mcp'`）；Redocly lint（关闭遥测，按无鉴权本机应用调整 `recommended`）；`openapi-request-validator-mockmvc` 做 provider 校验；OAS 3.1 受限子集（不用 `oneOf`/`anyOf`/`not`，可空写 `type: [T, 'null']`，每个 operation 必须有 `operationId`）。补充：
   1. `oasdiff` 采用核实后的固定版本，优先 `v1.38.0`；契约门禁脚本检查实际执行版本，不允许静默使用本机旧版 `1.34.1`。
   2. OAS 3.1 可空类型、Jackson 3、Spring Boot 4 的生成结果须经实际生成、编译与校验。
   3. 冻结后修改契约仍须 HITL，不只依赖 `oasdiff breaking`。
6. **前端配套库**：TypeScript `6.0.3`（直接用 `typescript` 包，不用 `@typescript/typescript6` 别名）；TanStack Router（文件路由，日期、筛选、统计范围放在带类型校验的 search params）；TanStack Query v5（全局 `networkMode: 'always'`，mutation 不自动重试，同一对象的自动保存用 `scope.id` 串行）；React Hook Form + Zod（复用 orval 生成的 schema）；date-fns 4 + `@date-fns/tz` + `zhCN`（只做格式化与展示，业务日期与业务日起止时刻取后端返回值，见 ADR 0001；不引入 Temporal）；Recharts 3（经 shadcn `chart`）。已定的自动保存、版本冲突、幂等重试与服务恢复规则不因前端库改变。
7. **浏览器基线**：只以 macOS Chrome / Playwright Chromium 作为开发、测试与验收基线。不安排 Safari 人工测试、WebKit 自动化测试、Safari 像素比对或其他兼容性验证；未经验证时不宣称 Safari 兼容。
8. **MCP 与 CLI 运行时**：MCP 与 CLI 用 TypeScript，位于 `local/`；MCP 用 `@modelcontextprotocol/server` v2、stdio，`serveStdio` 保持默认 `legacy: 'serve'`。Claude Code 与 Codex 均用户级注册，运行安装目录中的预构建程序，不依赖 `npx` 临时下载；不使用项目级 `.mcp.json`。**新增：MCP 快捷安装**：
   1. 提供用户可直接操作的快捷安装方式，不需要手动编辑 JSON、TOML 或复制复杂命令。
   2. 支持分别安装到 Claude Code、Codex，也支持一次安装到两者。
   3. 自动处理可执行入口路径与用户级注册。
   4. 安装前检测已有配置，不覆盖其他 MCP Server 或用户自定义配置。
   5. 重复安装幂等。
   6. 安装后读取实际配置并反馈成功、失败及原因。
   7. 不要求用户在 Planloom 仓库目录中操作。
   8. 安装配置中不写入 MCP Bearer Token，沿用运行时读取令牌文件的机制。
9. **Skill 源目录与安装**：源目录 `skills/<name>/`，用户级安装到 `~/.agents/skills/<name>`（Codex）与 `~/.claude/skills/<name>`（Claude Code）；frontmatter 只依赖 `name` 与 `description`。**新增：Skill 与 MCP 快捷安装**：
   1. `/settings` 提供统一的「AI 集成」区域，分别展示 Claude Code 与 Codex 的 MCP、Skill 安装状态。
   2. 提供「一键安装全部」与按客户端安装的入口。
   3. 安装包内同时提供可独立执行、可双击的 macOS `.command` 快捷安装脚本。
   4. `.command` 脚本与 Web 入口复用同一套安装逻辑，不维护两份实现。
   5. 自动创建 Skill 用户级符号链接并注册 MCP。
   6. 不覆盖现有同名 Skill、MCP 或其他配置，冲突时明确提示。
   7. 支持重复执行并验证安装结果。
   8. 已安装的 Skill 可在仓库以外的规划对话中使用。
   9. Skill 首次使用须检查 Planloom 服务状态，服务不可用时明确提示，不自动启动。
   10. 优先通过独立快捷安装器与 `/settings` 实现，不扩充已确认的 `planloom` 三个子命令（`start`、`stop`、`status`）。
10. **服务进程管理**：服务一律作为 launchd 作业运行。手动模式的 plist 放在应用目录（登录时不加载），`start` 执行 `bootstrap` + `kickstart`；登录后自动启动用同一 Label 的 plist 写入 `~/Library/LaunchAgents`、`RunAtLoad=true`；两种模式都不配置 `KeepAlive`。进程身份依据 launchd Label 与 `launchctl print` 的 pid，健康检查返回服务标识与自身 pid，对不上时显示「运行中（非受管进程）」；`stop` 发 `SIGTERM`，Spring 优雅停机并在停机前生成快照；退出原因取 `last exit code` / `last terminating signal`。继续遵守 [HTML 快照与本地服务](07-snapshot-and-service.md) 的进程识别、停机、快照、状态查询与启动方式切换规则。
11. **本机请求防护**：用 Spring Security 实现 Host、Origin、CSRF、MCP Bearer Token 与健康检查的分流（[HTML 快照与本地服务](07-snapshot-and-service.md) Q10、Q14），未初始化阶段的初始化接口同样受保护。MCP 令牌每次服务启动轮换，写入 `0600` 文件，MCP 进程每次请求重读；令牌不经 Web、日志或安装配置泄露。不手写 Filter 自行实现 CSRF。
12. **快照写入与串行化**：同目录临时文件 + `Files.move(ATOMIC_MOVE, REPLACE_EXISTING)`，抛 `AtomicMoveNotSupportedException` 时报失败、不退化为直接覆写；单线程执行器生成，排队请求合并；记录所依据的数据版本，旧版本结果不覆盖新版本。永久删除与隐私收紧时继续遵守旧快照残留处理规则。
13. **测试工具**：
    1. 后端：JUnit（Boot BOM）、`@TempDir` 下真实 SQLite 文件库 + 同一套 Flyway 迁移（不需要 Docker）、MockMvc 经 `openapi-request-validator-mockmvc` 校验契约。
    2. 前端：Vitest + Testing Library + MSW。MSW 优先 `3.0.6`：先用 orval 生成 mock，再做 TypeScript 类型检查与实际调用验证；orval 对 MSW 3 的正式兼容性为 **Unconfirmed**，不得宣布完全兼容；验证失败回退 `2.15.0`，不自行开发兼容层。
    3. 浏览器：`@playwright/test` 精确锁版本，仅 Chromium；只读加载 OpenPencil 导出 PNG，用 `pixelmatch` 比较；同一测试断言 `scrollWidth - clientWidth === 0`；E2E 启动打包后的 jar，规划空间用临时目录。
    4. MCP：Vitest + MCP Inspector `--cli` 冒烟。
    5. 不做 Safari / WebKit 测试。
    6. 不写 Fake Model TDD，不用虚假数据库、虚假 Repository 或无业务价值的测试替代真实功能验证；测试重点是业务约束、事务一致性、状态转换、幂等与用户可见行为。
14. **Java 版本**：Java 25 LTS。
    1. Maven 编译版本固定为 25，用 Maven Toolchains 或明确的编译器配置，避免本机多 JDK 造成构建结果不一致。
    2. 安装时用 `/usr/libexec/java_home -v 25` 定位 JDK，把解析后的真实 `java` 路径写入 launchd 配置。
    3. 启动时检查该路径是否有效，失效时明确提示，不静默切换到 21 或 27。
    4. 不因已安装 Java 27 而采用非 LTS 版本。
    5. Java 25 与 Spring Boot、MyBatis-Plus、`sqlite-jdbc`、Flyway 的组合须经实际构建与启动验证。

### 全局开发约束（第一轮新增）

1. **优先使用成熟框架，不重复造轮子**：
   1. Java 数据访问必须使用 MyBatis-Plus。
   2. 至少引入 `cn.hutool:hutool-core`（优先已核实的 `5.8.48`）；其他 Hutool 组件按实际需求分别引入，不引入 `hutool-all`，不引入没有使用场景的组件。
   3. 字符串、集合、Bean、文件、转换等通用能力，先检查 Hutool 是否已提供。
   4. 不自定义与 Hutool、MyBatis-Plus、Spring 或 Java 标准库功能重复的工具类、通用框架、包装层与辅助实现。
   5. 必要的业务逻辑、业务查询与框架集成代码照常编写，不得以「避免自定义」为由省略业务功能或正确性校验。
2. **技术变更不改变业务需求**：改用 MyBatis-Plus、引入 Hutool 与快捷安装器，不改变已定稿的功能、操作权限、事务边界、数据归属与用户确认规则。
3. **未验证内容不视为已完成**：MyBatis-Plus 动态初始化、Java 25 组合兼容性、MSW 3、快捷安装器与 launchd 行为，须明确区分 Verified、Unverified 与待实施的验收项。

### 验证状态汇总（第一轮，第二轮更新见下）

- **Verified**：版本无漂移；launchd 加载非 LaunchAgents 路径的 plist、启停与退出原因读取；APFS 原子替换；MyBatis-Plus `3.5.18.1` 与 Hutool `5.8.48` 已发布；两个客户端的 `mcp` 子命令存在。
- **Unverified**：MyBatis-Plus 3.5.18.1 + Spring Boot 4.1.2 + Java 25 + SQLite 的实际构建与启动；启动后动态启用 `DataSource`、`SqlSessionFactory`、Mapper 与事务管理器；Flyway 编程式迁移；orval mock 在 MSW 3 下的类型检查与运行；`claude mcp add --scope user` 与 `codex mcp add` 的冲突检测与幂等行为；launchd JVM 访问受隐私保护目录；openapi-generator 对 OAS 3.1 可空类型 + Jackson 3 的生成与编译。
- **待实施的验收项**：快捷安装器（Web 与 `.command` 共用逻辑）；Skill 首次使用的服务预检；Java 路径失效提示；`oasdiff` 版本校验。

### 对其他 ticket 的影响

- [数据库设计](14-database-design.md)：数据访问改为 MyBatis-Plus，表结构与乐观锁、分页、审计字段须与其约定一致（见其 Comments）。
- [API 草案与 MCP 工具映射](15-api-draft.md)：新增「AI 集成」状态读取与安装接口，属 Web 专属操作。
- [其他页面效果图](18-other-page-visuals.md)：`settings` 画板新增「AI 集成」区域。
- [Skill 草稿与评估用例](21-skill-drafts.md)：草稿路径定为 `skills/<name>/`，首步服务预检。
- [自主实现规则与交付切片](22-afk-rules-and-slices.md)：承接全局开发约束、MyBatis-Plus 动态初始化与快捷安装器的实现与验收责任。

### 第二轮（Q15–Q23，已确认）

术语澄清：MyBatis-Plus 是业务数据访问框架，`sqlite-jdbc` 是 SQLite 的 JDBC 驱动，两者不能互相替代。业务数据访问统一用 MyBatis-Plus，不额外使用 `JdbcClient`、JPA、Spring Data JDBC 等数据访问框架；保留 `sqlite-jdbc` 作为 MyBatis-Plus 与 Flyway 共用的底层驱动；不自行编写替代 MyBatis-Plus 的通用 CRUD、分页或 ORM 工具。

15. **精确版本基线**（均已核实发布，实现阶段按此安装，升级另行评估）：
    1. Java 侧：Spring Boot `4.1.2`；Java 25；`mybatis-plus-spring-boot4-starter` `3.5.18.1`；`sqlite-jdbc` 用 BOM 管理的 `3.53.4.0`；Flyway 用 BOM 管理的 `12.4.0`；`hutool-core` `5.8.48`；`openapi-generator-maven-plugin` `7.27.0`；`openapi-request-validator-mockmvc` `3.0.0`；`jackson-databind-nullable` `0.2.13`；Spring Security 用 BOM 管理的版本。`mybatis-plus-jsqlparser` 只在业务分页实际需要时引入，不为验证插件增加无用依赖。
    2. Node 侧：`engines.node` 为 `>=24.22.1 <25`；`react` `19.3.1`、`vite` `8.3.8`、`@vitejs/plugin-react` `6.3.0`、`typescript` `6.0.3`、`typescript-eslint` `8.72.2`、`eslint` `10.15.0`、`@tanstack/react-router` `1.170.46`、`@tanstack/router-plugin` `1.169.0`、`@tanstack/react-query` `5.107.1`、`orval` `8.48.0`（显式设 `override.query.version: 5`）、`react-hook-form` `7.92.0`、`@hookform/resolvers` `7.0.6`、`zod` `4.6.7`、`date-fns` `4.4.0`、`@date-fns/tz` `1.5.0`、`react-day-picker` `10.0.2`、`recharts` `3.10.1`、`shadcn` `4.23.0`、`radix-ui` `1.8.1`、`tailwindcss` 与 `@tailwindcss/vite` `4.3.5`、`lucide-react` `1.73.0`、`@modelcontextprotocol/server` `2.4.0`、`@modelcontextprotocol/inspector` `2.15.0`、`@redocly/cli` `2.78.0`、`@playwright/test` `1.65.1`、`pixelmatch` `8.0.0`、`pngjs` `7.0.0`、`msw` `3.0.6`（回退 `2.15.0`）、`vitest` `5.1.0`、`@testing-library/react` `16.3.3`、`prettier` `3.10.1`。
    3. 外部工具：`oasdiff` `v1.38.0`。
    4. 版本已核实不等于整套依赖已通过集成验证；实际兼容性以构建、启动与业务探针结果为准。
16. **动态初始化方案**：先测主方案，即 Spring `AbstractRoutingDataSource` 作为唯一 `DataSource` bean，不自行开发数据库连接管理框架。要求：
    1. 未初始化时路由数据源 bean 能正常创建，不因缺少 `targetDataSources` 导致启动失败。
    2. `SqlSessionFactory`、Mapper 与事务管理器在没有真实数据库时完成必要初始化。
    3. `/setup` 创建数据库并完成 Flyway 迁移后，才切换数据源并开放业务 API。
    4. 运行期重新配置路由目标的线程安全、可见性与连接使用时序须实测。
    5. 迁移完成前，其他请求不能提前取得业务数据库连接。
    6. 未初始化访问返回明确的 `NOT_INITIALIZED`。
    7. 分页插件显式指定 SQLite 方言（`DbType.SQLITE`）。
    8. 主方案实测失败时，再评估 `dynamic-datasource-spring-boot4-starter` `4.6.0`，不自行开发复杂的动态数据源框架。
    9. 不接受以重启 Spring Boot 作为 `/setup` 完成后的必要步骤。
17. **探针**：新建 AFK task ticket [MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md)，阻塞本 ticket 关闭。最小 Maven 工程放在 `assets/mp-probe/`，使用真实 SQLite 文件与正式 Flyway 迁移，验证清单见该 ticket（含乐观锁插件 `OptimisticLockerInnerInterceptor` 的配置与冲突验证、`IMMEDIATE` 写事务、并发写与写锁冲突、Hutool 在 Java 25 下的调用）。结果严格区分 Verified、Unverified 与 Failed。
18. **快捷安装器**：唯一实现在 `local/`，独立 bin `planloom-integrations`，输出 JSON；`.command` 直接调用，`/settings` 由 Spring Boot 以子进程调用（Node 绝对路径在安装时记录）。MCP 注册优先用 Claude Code、Codex 的官方 CLI（`claude mcp add --scope user`、`codex mcp add`），不直接改写用户的 JSON/TOML 配置。约束：
    1. 只执行明确支持的客户端（Claude Code、Codex）与集成操作（MCP、Skill）。
    2. Web 调用时不把未经校验的用户输入拼接进 shell 命令。
    3. 固定可执行文件路径，参数以进程参数数组传递，不经 shell 解析。
    4. 安装前检查已有配置；同名 MCP server 或 Skill 路径指向其他程序时拒绝覆盖。
    5. 安装后重新读取客户端配置，核验实际安装结果。
    6. Claude Code 配置查询（`claude mcp get` 文本输出）的解析不做测试（第四轮 Q29），标记 **Unverified**；实现须保守处理，无法可靠判定已有配置时按冲突处理、不覆盖。
    7. 重复执行不产生重复注册，不损坏已有配置。
    8. 不读取或输出 MCP Bearer Token。
19. **产品安装包**：构建产出 `dist/Planloom-<version>/`，含 `server.jar`、`local/` 构建产物、`skills/`、`安装 Planloom.command` 与 `安装 AI 集成.command`。Java 25 与 Node 24 由用户预先安装，不自动下载。要求：
    1. 正式安装产物与开发仓库隔离（安装到 `~/Library/Application Support/Planloom/`，`planloom` 链接到 `~/.local/bin/`）。
    2. 安装前验证 Java 与 Node 的实际版本与可执行路径。
    3. 安装脚本正确处理路径中的空格与特殊字符。
    4. 目标位置已有运行中的 Planloom 时，不直接覆盖正在使用的程序文件。
    5. 升级或替换已有安装前检查当前服务状态，避免破坏运行中的实例。
    6. 产品安装与 AI 集成安装分开，可以先装 Planloom，再按需安装 Skill 与 MCP。
    7. 不扩大 `planloom` CLI 的三个子命令。
20. **通用工具能力的优先顺序**：JDK 标准库直接提供的用 JDK；其次 Spring 的成熟实现；两者都没有、Hutool 已提供的用 Hutool；都不满足时才写必要的业务代码。至少保留 `hutool-core`，其他组件按需引入；不为框架已有能力创建重复的工具类、包装器或通用抽象，也不为使用 Hutool 而替换更简单的标准库调用。
21. **ADR 拆分**：按以下六篇撰写，保持简洁，写背景、决策、主要理由、代价与后果，不复制功能说明或依赖清单：
    - 0005 后端运行时与持久化：Spring Boot 4.1、Java 25、SQLite、MyBatis-Plus、Flyway 与运行期数据库初始化的取舍。**须等探针完成后定稿**；探针推翻 Q16 的假设时，先调整技术决策再写 ADR。
    - 0006 OpenAPI 契约与生成工具链。
    - 0007 前端配套技术的主要选择。
    - 0008 本地服务、launchd、请求防护与快照机制。
    - 0009 Skill 与 MCP 的分发与快捷安装。
    - 0010 测试基线：真实数据库、仅 Chromium、契约验证。

    全局开发约束不单独写 ADR：「必须用 MyBatis-Plus」写进 0005，其余写进 [自主实现规则与交付切片](22-afk-rules-and-slices.md) 的 AFK 规则。
22. **Web 入口如何找到 `claude`、`codex`、`node`**：终端入口探测并记录，Web 只使用记录值。不新增 ADR，归入 ADR 0009。

    事实依据（**Verified**，本机）：launchd 作业的 `PATH` 为 `/usr/bin:/bin:/usr/sbin:/sbin`，其中找不到 `claude`、`codex`、`node`。`/opt/homebrew/bin/claude` 与 `/opt/homebrew/bin/codex` 是指向 `Caskroom/<名称>/<版本>/` 的符号链接，目标路径随版本变化。`node` 位于 nvm 的版本目录 `~/.nvm/versions/node/v24.22.3/bin/node`。

    1. `安装 Planloom.command` 与 `安装 AI 集成.command` 负责探测 `claude`、`codex`、`node`，把有效路径写入应用本地配置。
    2. 保存 `command -v` 返回的稳定入口路径，不把 Homebrew 符号链接解析为带版本号的实际目标。
    3. 探测结果必须是绝对路径，且文件存在、可执行；alias、function 或无效路径不能作为探测结果。
    4. launchd 拉起的 Spring Boot 不依赖系统默认 `PATH` 查找这些程序。
    5. Web 调用安装器时使用记录的绝对路径，并显式设置 `PATH`：包含相关程序所在目录与必要的系统目录，兼容依赖 `#!/usr/bin/env node` 的客户端入口。
    6. 所有子进程调用都使用安全的参数传递方式，不拼接 shell 命令。
    7. Node 经 nvm 安装时，记录当前实际的可执行入口；Node 升级或切换版本后路径可能失效，不自动解析 nvm 配置。
    8. 路径缺失或失效时，Web 明确提示重新运行 `安装 AI 集成.command`，不猜测目录，也不静默切换到其他程序。
    9. 重新运行安装脚本可以更新路径记录，但不覆盖用户已有的其他 MCP 或 Skill 配置。
    10. 安装脚本自身也验证实际运行环境，不假设双击 `.command` 时的 `PATH` 与交互式终端相同。
    11. 安装器区分「程序未安装」「路径已失效」「执行失败」三种情况。
    12. 从 launchd 启动正式安装版 Planloom，实际验证 Web 入口为 Codex 安装 MCP 与 Skill，记录 Verified 或 Failed；Claude Code 的安装路径不做测试，标记 **Unverified**（第四轮 Q29）。
    13. 不新增常见目录自动搜索、登录 shell 解析或自定义 Node 版本管理器。
23. **样板代码使用 Lombok**：手写的 Java 类优先用 Lombok 生成样板成员，不手写 getter、setter、构造器、`equals`/`hashCode`、`toString`、builder 与日志字段。

    事实依据（**Verified**，Maven Central 与 Lombok changelog）：Spring Boot 4.1.2 BOM 管理 `lombok.version` 为 `1.18.48`（2026-09-01），即当前最新版；changelog 记录了 JDK 25 相关修复以及 JDK 26、JDK 27 支持。

    1. 版本用 BOM 管理的 `1.18.48`，`scope` 为 `provided`（或 `optional`），不进运行时产物。
    2. 在 `maven-compiler-plugin` 的 `annotationProcessorPaths` 中显式声明 Lombok，不依赖 classpath 上的隐式注解处理（JDK 23 起默认不再隐式运行 classpath 上的注解处理器；Java 25 + Maven 下的实际行为由探针验证）。
    3. 常用注解：`@Getter`、`@Setter`、`@NoArgsConstructor`、`@AllArgsConstructor`、`@RequiredArgsConstructor`、`@Builder`、`@EqualsAndHashCode`、`@ToString`、`@Slf4j`；MyBatis-Plus 实体按需组合使用，`@Version` 等框架注解照常写在字段上。
    4. Spring bean 用 `final` 字段 + `@RequiredArgsConstructor` 做构造器注入，不用字段注入。
    5. 不使用 `val`/`var`、`@ExtensionMethod`、`@SneakyThrows` 与 `lombok.experimental` 下的功能：前两者在 JDK 25 上有已知的 javac 错误提示问题，`@SneakyThrows` 会隐藏受检异常。
    6. `server/lombok.config` 设置 `config.stopBubbling = true` 与 `lombok.addLombokGeneratedAnnotation = true`，便于覆盖率统计排除生成代码。
    7. openapi-generator 生成的接口与模型属于生成代码，不手改、不要求改用 Lombok。
    8. 业务逻辑方法照常编写；Lombok 只替代样板成员，不能作为省略校验或业务行为的理由。
    9. **Lombok 与 `record` 的分工**（追问已确认，选方案 1）：
       1. MyBatis-Plus entity 等需要可变属性与无参构造器的类，用 Lombok 的 `@Getter`、`@Setter`、`@NoArgsConstructor` 等必要注解。
       2. Spring bean 优先用 `final` 字段与 `@RequiredArgsConstructor` 做构造器注入。
       3. 不依赖 ORM 映射、纯粹表达不可变数据的类型，优先用 Java `record`。
       4. 配置类按框架的实际绑定与实例化要求选择实现方式，不强制使用 Lombok。
       5. 禁止手写 Lombok 或 `record` 已经提供的样板成员。
       6. 保留第 1、2、5 条确认的版本、注解处理器配置与禁用功能清单。
       7. OpenAPI Generator 生成的类不强制改为 Lombok 或 `record`。
       8. Lombok 与 `record` 都不能替代必要的业务校验。

本轮不修改任何已确认的产品业务功能，只调整技术实现与验证要求。

### 验证状态汇总（第二轮后）

- **Verified**：同第一轮汇总。
- **Unverified，由探针负责**：MyBatis-Plus 3.5.18.1 + Boot 4.1.2 + Java 25 + SQLite 的构建与启动；未初始化启动；`/setup` 后不重启启用数据访问及其并发时序；CRUD、分页、乐观锁插件、事务回滚；WAL、外键、`busy_timeout`；`IMMEDIATE` 写事务；并发写与写锁冲突；Hutool 在 Java 25 下的调用；Lombok 在 Java 25 + Maven 下的注解处理及其与 MyBatis-Plus 实体的配合；是否需要 `mybatis-plus-jsqlparser`。
- **Unverified，由实现切片负责**（见 [自主实现规则与交付切片](22-afk-rules-and-slices.md)）：MSW 3 兼容（回退 `2.15.0`）；`codex mcp add` 的冲突检测与幂等（Claude Code 侧不测试，标记 Unverified，见第四轮 Q29）；launchd JVM 访问受隐私保护目录；openapi-generator 对 OAS 3.1 可空类型 + Jackson 3 的生成与编译；安装脚本对空格与特殊字符路径的处理；双击 `.command` 时的实际 `PATH` 与探测结果；从 launchd 启动的正式安装版经 Web 入口为 Codex 安装 MCP 与 Skill（Q22.12）。

### 第二轮对其他 ticket 的影响

- [MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md)：新建，阻塞本 ticket。
- [数据库设计](14-database-design.md)：仍经本 ticket 间接被探针阻塞；乐观锁须用 MyBatis-Plus 插件，分页依赖按业务需要引入。
- [自主实现规则与交付切片](22-afk-rules-and-slices.md)：承接 Q18 安装器安全约束、Q19 安装包要求、Q20 工具优先顺序、Q22 程序路径探测与 Web 入口验收、Q23 Lombok 使用规则、Q24–Q26 工程结构规范。
- [API 草案与 MCP 工具映射](15-api-draft.md)：「AI 集成」安装接口须按 Q18 只接受受支持的客户端与操作枚举。

### 第三轮（Q24–Q26，工程结构，已确认）

正式规范写在 [代码结构与复用规范](../../../docs/engineering/code-structure.md)，AFK agent 新建代码前必须先读；本节只记录决定与冲突核对结果，目录树与逐条规则以该文档为准。

24. **后端分包**：按业务模块分包，模块内按 Controller → Service（接口 + `impl/`）→ Mapper 分层，模块内另有 `model/{dto,vo,entity}` 与 `converter/`；`common/{result,exception,enums}` 只放真正跨模块复用的内容；`config/` 放框架配置；资源为 `application{,-local,-prod}.yml`、`mapper/`、`db/migration/`。仓库目录保留 `server/`，根包 `com.planloom`。模板中的 `user` 只是示例，不实现用户管理、登录或注册。不引入没有业务依据的 `BaseController`、`BaseService`、自定义 ORM、通用 CRUD 包装器或重复工具类。
25. **前端分包**：Feature-Based Architecture，保留 `web/`，不另建 `frontend/`。`app/`（初始化、Router 实例、Providers）、`routes/`（TanStack Router 文件路由入口）、`routeTree.gen.ts`、`layouts/`、`features/<模块>/{api,components,hooks,pages,types}`、`components/{ui,common}`、`api/generated/`（Orval 产物）、`lib/http.ts`，以及仅放跨模块内容的 `hooks/`、`store/`、`types/`、`utils/`。不为所有模块预先创建空目录或样板文件。
26. **全局架构约束**：后端按业务模块、前端按 feature 分模块，跨模块依赖须有业务理由；不改变已定稿的功能、页面、接口契约、数据归属、权限或状态规则；用已确认工具的现成能力；不为目录完整创建空模块、虚假接口、无用抽象或 Fake Model TDD；不提前引入复杂模块框架；生成代码与手写代码隔离，不靠修改生成文件维护业务功能；复用前先检查现有实现。

**现状核对**（**Verified**，2026-11-15）：仓库中尚无 `server/`、`web/`、`local/` 与任何源代码，没有不符合规范的目录，无需迁移。

**与已有选型的冲突核对**：

已按现有决定消解（写入规范文档）：

1. **`dto/`、`vo/` 与生成的 API 模型**：`openapi-generator`（Q5）已生成请求与响应模型。依 Q24 第 9 条「不得维护两套 API 契约 DTO」，HTTP 请求与响应直接用生成模型；`dto/` 只在 Service 间确需且生成模型不适用时创建，API 响应不建 VO。
2. **Controller 与生成接口**：Controller 实现 `interfaceOnly` 生成的 `*Api` 接口；生成代码输出到 `target/generated-sources/openapi/`，包名 `com.planloom.generated.api` / `com.planloom.generated.model`，与 `src/` 隔离。
3. **模块与 OpenAPI tag**：`openapi-generator` 按 tag 生成接口，因此后端模块、前端 feature 与 tag 一一对应，由 [API 草案与 MCP 工具映射](15-api-draft.md) 落实。
4. **资源位置**：`resources/mapper/` 与 MyBatis-Plus 默认 `mapper-locations` 一致；`db/migration/` 与 Flyway 默认位置一致，编程式迁移（Q16）显式使用同一位置。
5. **`application-prod.yml` 与本地配置文件**：端口、规划空间路径来自应用目录的本地配置文件（Q4），不写进 yml；yml 不放凭据。
6. **TanStack Router**：`src/routes/` 与 `src/routeTree.gen.ts` 是 `@tanstack/router-plugin` 的默认位置；`router.tsx` 只创建 Router 实例。
7. **`src/pages/` 与 `features/<模块>/pages/`**：顶层 `pages/` 只放不属于任何 feature 的页面（如未匹配路由页），没有时不创建，避免两处放页面。
8. **`lib/http.ts`**：作为 Orval fetch `mutator`，承载 CSRF Token 请求头（Q11）等统一处理，属于「确有需要」；不引入 Axios。
9. **`store/`**：已定服务端状态用 TanStack Query、页面状态用 search params（Q6），没有确认任何全局状态库，因此 `store/` 不预先创建，不擅自引入 Zustand、Redux 等。
10. **shadcn 生成的 `lib/utils.ts`**：保留 CLI 原样，不移入 `utils/`。

尚未解决（待确认或交给其他 ticket）：

1. **模块命名冲突（已由第四轮 Q27 解决）**：「复盘」在 sitemap 中的路由与画板是 `/day/:date/review`、`day-review`，而「复习」对应的 Skill 名为 Review Scheduler，`review` 不能同时作为两个模块名。
2. **Vitest 测试文件位置（已由第四轮 Q28 解决）**：规范只给出 `web/tests/`（已定为 Playwright 浏览器验收），Vitest 单元与组件测试的位置未定。
3. **`common/result/` 的内容**：公共响应结构与错误格式（例如是否采用 Spring `ProblemDetail`）由 [API 草案与 MCP 工具映射](15-api-draft.md) 决定；`common/result/` 只承载契约规定的结构，不在契约之外自建统一包装。

### 第四轮（Q27–Q29，已确认）

27. **业务模块命名**：选方案 1，共 14 个模块；复盘用 `dayreview`，复习用 `repetition`，不建独立的 `review` 或 `revision` 模块。OpenAPI tag、后端包名与前端 feature 名一致；既有页面路由、画板名称与 Review Scheduler Skill 名称不变；模块目录按实际需要创建。正式清单只维护在 [代码结构与复用规范](../../../docs/engineering/code-structure.md) 第 2 节，其他文档只引用。
28. **Vitest 测试位置**：选方案 1。Vitest 单元与组件测试放在被测源码旁（`*.test.ts(x)`），收集范围限定为 `src/**/*.test.{ts,tsx}`；`web/tests/` 只放 Playwright，配置 `testDir: './tests'`；不另建镜像源码的单元测试目录。细则见规范第 4 节第 12 条。
29. **Skill 与 MCP 只用 Codex 验收**：
    1. 实际验收统一用 Codex，覆盖安装、注册、工具发现、调用、权限校验、异常处理，以及 Skill 触发与执行。
    2. 不用 Claude Code 测试或验收，不为它编写专门的测试用例，也不要求提供 Claude Code 的验证结果。
    3. 保留 Claude Code 的 Skill 与 MCP 安装支持和快捷安装功能（Q8、Q9、Q18、Q22 不变），但其兼容性标记为 **Unverified**，不得宣称已通过验收；`/settings` 与安装器输出不得把 Claude Code 显示为「已验收」。
    4. Codex 验收须使用真实客户端和实际运行的 Planloom 服务，不能只靠 Mock 或配置文件检查判定成功。
    5. 已完成的 [MCP 传输探针验证](23-mcp-transport-probe.md) 中 Claude Code 的结果保留为历史事实，不作为验收依据，也不要求复测。
    6. 其他已确认的功能、技术选型与安装方式不变。

    受影响条目已同步修改：Q18 第 6 条、Q22 第 12 条、验证状态汇总（第二轮后）；[自主实现规则与交付切片](22-afk-rules-and-slices.md) 的安装器必测项与验收项；[Skill 草稿与评估用例](21-skill-drafts.md) 的评估要求。

    待确认：`skill-creator` 自带的触发评估与描述优化脚本（`run_eval.py`、`improve_description.py`）通过 `claude -p` 运行，`mcp-builder` Phase 4 评估脚本通过 Anthropic API 充当 MCP 客户端，两者都不是 Codex，与本条冲突，处理方式见第五轮 Q30（已确认）。

### 第五轮（Q30、Q31，已确认）

30. **Skill 与 MCP 统一用 Codex 自动评估**（选方案 1）：
    1. Skill 与 MCP 的所有实际评估、回归验证与最终验收统一用 Codex。
    2. 不运行依赖 `claude -p` 的 `skill-creator` 评估脚本（`run_eval.py`、`improve_description.py`），也不运行依赖 Anthropic API 的 `mcp-builder` 评估脚本。
    3. `skill-creator` 可继续用于编写 `SKILL.md`、设计测试用例与维护评估格式，实际执行必须用 Codex。
    4. 优先采用 OpenAI 官方基于 `codex exec --json` 的 Skill 评估方法，依据 JSONL 执行轨迹判断实际行为。
    5. 复用 `evals/evals.json` 与 MCP 问题集，不维护多套测试数据。
    6. 有已验证可用的 Codex 原生评估工具时优先复用；否则只写最小运行脚本，负责读取用例、执行 Codex、保存轨迹与检查断言。
    7. Skill 评估覆盖正向触发、负向触发、规定流程、MCP 使用与结果正确性；正向触发不得用显式 `$skill-name` 伪造自然触发。
    8. MCP 评估覆盖工具发现、真实调用、参数校验、权限拒绝、服务不可用、版本冲突与业务结果。
    9. 依据实际执行轨迹与服务端结果判定成功，不凭 Codex 最终文字宣称成功。
    10. 每个测试使用独立的临时规划空间、SQLite 数据库与必要的本机服务配置，不修改真实用户的 Planloom 数据。
    11. 优先使用最小必要权限，不为方便自动化而默认关闭 Codex 的沙箱与审批保护。
    12. 保存每个用例的结果、失败原因与必要的执行轨迹，支持修改 Skill 或 MCP 后重复评估。
    13. 不自行开发通用 Agent 评估框架，不引入没有实际需要的评估平台。
    14. Claude Code 的安装支持不变，但不参与测试，兼容性继续标记 Unverified。
    15. 原「实现阶段只做自动评估迭代」明确为：**使用真实 Codex 客户端进行自动评估与迭代，不使用 Claude Code 或 Anthropic API 作为评估执行器。**

    事实依据（**Verified**，本机 `codex exec --help`，codex-cli 0.169.0）：`codex exec` 支持 `--json`（JSONL 事件）、`-s/--sandbox`（`read-only`、`workspace-write`、`danger-full-access`）、`-C/--cd`、`--ephemeral`、`--ignore-user-config`（不加载 `$CODEX_HOME/config.toml`，认证仍用 `CODEX_HOME`）、`--output-schema`；[MCP 传输探针验证](23-mcp-transport-probe.md) 已验证 `codex exec` 在 `read-only` 沙箱、approval `never` 下经 `-c mcp_servers.<name>.*` 临时注册的 stdio MCP 能访问 `127.0.0.1`。**Unconfirmed**：OpenAI 官方 Skill 评估方法的具体步骤（由用户核实，实现时以官方文档为准）；`--ignore-user-config` 时用户级 `~/.agents/skills` 是否仍被加载。

31. **测试隔离与真实配置的边界**（选方案 1，补充约束）：本节只确定配置隔离边界，不新增通用配置框架，不修改用户真实配置；隔离方案中尚未实测的部分一律为 **Unverified**。
    1. **Planloom 配置隔离**：
       1. Spring Boot、`planloom` CLI、`planloom-mcp` 与 `planloom-integrations` 统一支持环境变量 `PLANLOOM_HOME`。
       2. 未设置时使用 Q4 的默认应用目录；设置后只使用指定目录。
       3. 指定目录不存在、无权限或配置无效时明确失败，绝不静默回退到真实应用目录。
       4. 测试使用独立的配置目录、规划空间、SQLite 数据库、端口、MCP 令牌、日志与快照文件。
       5. 正式安装版与正式 LaunchAgent 配置不设置 `PLANLOOM_HOME`。
       6. 测试启动前验证配置路径与服务身份，防止误连真实的 Planloom 服务。
       7. 测试结束后清理临时服务与相关资源，不停止或修改真实运行的实例。
    2. **Codex Skill 与 MCP 自动评估隔离**：`codex exec --json --ephemeral --ignore-user-config` 只是评估候选命令，不能仅凭这些参数宣称完全隔离。
       1. MCP 使用临时注册配置（`-c mcp_servers.planloom.*`），并明确传递测试专用的 `PLANLOOM_HOME`。
       2. Skill 放在独立测试工作目录的 `.agents/skills/`，用 `-C` 指向该目录。
       3. 评估开始前验证实际加载的 Skill 与 MCP，防止用户级配置或同名 Skill 干扰。
       4. `--ignore-user-config` 只明确跳过用户 `config.toml`，不等于禁用全部用户级 Skill、全局指令或其他配置来源。
       5. 无法确认 Skill 隔离时，改用独立的测试 `HOME` 与必要的 Codex 配置环境；存在同名 Skill 干扰时不得把结果判为通过。
       6. 独立 `CODEX_HOME` 可能没有认证信息，须实测并通过正常授权方式解决，不复制或泄露真实账户凭据。
       7. 只读场景优先 `-s read-only`；需要写文件的测试按最小权限调整，并严格限制在临时工作区。
       8. `read-only` 沙箱不能替代 MCP 服务端的数据隔离；MCP 写入测试必须连接测试专用数据库。
       9. 依据实际执行轨迹与服务端数据核验结果，不只检查 Codex 的文字回答。
       10. 不使用 Claude Code 或 Anthropic API 执行测试。
    3. **快捷安装器测试隔离**：
       1. 自动化测试使用临时 `HOME` 与 `CODEX_HOME`。
       2. 先实测 `codex mcp add/get` 在临时环境下的配置读写位置与行为，不假定它们天然无需认证或完全隔离。
       3. Skill 安装目标指向测试目录，不修改真实的 `~/.agents/skills/`。
       4. 测试同名冲突、重复安装、符号链接、路径失效与安装结果核验。
       5. 自动化测试不得修改真实用户的 Codex 配置或已安装的 Skill。
       6. Web 入口的安装器子进程须正确继承测试环境（`PLANLOOM_HOME`、`HOME`、`CODEX_HOME`），不能意外切换到真实用户目录。
    4. **真实环境安装验收**（保留 Q22 第 12 条）：
       1. 该操作会修改真实用户配置，AFK agent 执行前必须单独取得用户的明确确认。
       2. 未获确认时不得执行真实安装、覆盖、删除或修复。
       3. 未授权的真实环境验收标记为 Unverified，不得虚构通过结果。
       4. 获授权后仍遵守安装器幂等、冲突拒绝与不覆盖已有配置的规则。
       5. 验收结果须报告修改范围与最终配置状态。

    剩余阻塞不变：[MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md) 与 ADR 0005–0010。

### 第六轮（Q32–Q36，图结构与排程约束校验，已确认）

重开原因：[目标与任务模型及可改字段](05-goal-task-model.md) Q17.7 把「图结构校验与状态转换机制」交给后续技术 ticket，第一至五轮未覆盖。结论是不新增技术选型，只确定实现方式与验收要求；不涉及新依赖、不难逆转，因此不写 ADR。

事实依据：

- **Verified**（本机，2026-11-15）：`hutool-core` `5.8.48` 的 jar 中没有图结构或环检测，只有 `lang.tree.TreeUtil`；本机 `sqlite3` 3.54.0 上递归 CTE 的可达性查询返回正确结果；Maven Central 上 Spring Statemachine 最新为 `4.0.2`，依赖 Spring Framework `6.2.19`（Boot 4.1 基于 Framework 7）；JGraphT 最新 `1.5.3`；Timefold Solver 最新 `2.8.0`。
- **Verified**（[MyBatis-Plus 动态初始化与 Java 25 组合探针](25-mybatis-plus-dynamic-init-probe.md) 第 9 项）：`transactionMode=IMMEDIATE` 的连接池中，`sqlite-jdbc` 在 `setAutoCommit(false)` 时执行 `BEGIN IMMEDIATE`，即 Spring 写事务开始时已取得写锁。
- 排程由外部 AI 完成，后端只校验已排好的方案（F27「Web 不提供完整智能排程入口」、F30「后端强制校验」）；依赖满足与阶段进入条件只看直接关系（05 Q17、Q18）。

32. **图结构校验用递归 CTE，不引入图库**（选方案 1）：
    1. 任务依赖、任务父子与阶段先后的无环校验，以及「依赖不得指向自己、祖先或后代」，由服务层在写事务内用 MyBatis Mapper XML 中的递归 CTE 查询可达性，不把整张图载入内存，不引入 JGraphT、Guava `graph` 等图库，不用 JDK 自写通用图算法。
    2. 单条关系新增或修改时，检查新边两端的可达性。
    3. 批量修改时，必须校验变更后的完整关系：在同一事务内先写入全部变更，再对变更后的关系做无环校验，有环则整体回滚；不得针对变更前的图逐条检查每条边，否则会遗漏批量操作共同形成的环。
    4. 校验与写入在同一个 Spring 写事务中完成，事务由写池的 `transactionMode=IMMEDIATE` 开启；Mapper 与服务代码不得在已开启的事务内再执行 `BEGIN IMMEDIATE` 或其他手工事务语句。
    5. 依赖满足与阶段进入条件只检查直接关系，不维护传递闭包；「修改依赖后只重新检查受影响任务」也按直接关系查询。
    6. **Unverified**，由实现切片验证：递归 CTE 经 MyBatis XML 在 Spring `IMMEDIATE` 写事务中执行，校验与写入确在同一事务与同一连接，且无重复 `BEGIN`；批量变更形成的环能被检出并整体回滚。SQL 语义已有本机 `sqlite3` 依据。
33. **排程冲突校验用 `java.time` 与服务层业务代码**：七类排程冲突（时间重叠、容量超出、依赖不满足、占用固定活动、睡眠或自由时间、缺少必要休息、不可排程）不引入约束求解器（如 Timefold）、规则引擎（如 Drools、Easy Rules）或区间库（如 Guava `RangeSet`）。Web 与 MCP 共用统一校验入口与报告结构（[日计划生命周期](03-daily-plan-lifecycle.md) Q8.5）；时间重叠与业务日期判断遵守 [ADR 0001](../../../docs/adr/0001-business-day-boundary.md)，包括跨午夜与夏令时规则。
34. **状态转换用 `TEXT` 状态值、`CHECK` 约束与服务层显式转换方法**：不引入 Spring Statemachine。数据库约束负责状态值合法，服务层负责状态转换及关联业务条件；非法转换返回明确的业务错误。适用于目标、阶段、里程碑、任务，以及草稿、待确认变更、复习序列等已定状态。
35. **记录方式**：不新增 ADR；本轮结论只记录在此，并同步：[目标与任务模型及可改字段](05-goal-task-model.md) Q17.7 指向本轮；[数据库设计](14-database-design.md) 只在 Comments 追加引用（该 ticket 由其他会话认领，不改正文）；[自主实现规则与交付切片](22-afk-rules-and-slices.md) Comments 追加必测项。
36. **维持严格的任务依赖规则**：只有前置任务实际为「已完成」时，后续任务才能排程（05 Q18）。即使同一计划中 A 排在上午、B 排在下午，只要 A 尚未完成，B 仍报告「依赖不满足」，草稿不得发布。不新增「同日先后安排视为依赖满足」的例外。

一致性核对：

- 与 [数据库设计](14-database-design.md) 草稿 Q6.2「无环校验用递归 CTE，在 `IMMEDIATE` 事务中执行」、Q7.2「枚举存大写 `TEXT` 并加 `CHECK`」一致；Q32.3 的批量规则是对其补充。
- 与 ADR 0005「写事务使用 `transactionMode=IMMEDIATE`」一致；Q32.4 不改变事务配置。
- 与第一轮 Q3.3「框架无法表达的 SQL 用 Mapper/XML」、全局开发约束「不自定义与 Hutool、Spring、JDK 重复的通用工具」一致。
- Q36 与需求原文 F19（「A 任务尚未完成……不能把 B 当作前置已满足的任务安排」）、05 Q18、`GLOSSARY.md`「排程冲突」一致，术语无变化。
- 待数据库设计确认：F09「避免循环决策依赖」。现有模型中决策只有「关联对象」，未定义决策之间的依赖；若数据库设计把它建模为决策间关系，同样适用 Q32 的校验方式。
