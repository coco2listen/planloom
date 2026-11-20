# 前后端代码与接口契约解耦及代码规范整改

Status: ready-for-agent

## Problem Statement

后端维护者打开任何一个业务模块，都找不到它的请求与响应模型：所有 DTO、VO、枚举和 `Problem` 都由 Maven 构建时的 openapi-generator 从接口契约生成，集中在同一个生成包里，DTO 与 VO 混放，与业务模块无关。前端的请求函数、TS 类型、TanStack Query hooks 和 zod 校验也由 Orval 从同一份契约生成。改一个字段必须先改契约再重新生成，代码不能自己写。契约还被运行时和测试直接读取：后端安全过滤器启动时从契约读取 Web/MCP 调用权限，Contract Test 用契约校验请求与响应。契约本来只是开发前约定接口的设计文档，现在却成了编译、运行和测试的必需品。

Controller 方法用冗长的 `@RequestMapping(method, value, produces, consumes)` 声明，没有接口说明；后端 96 个 Java 文件只有 2 处 Javadoc，有 138 行超过 120 列，Service 接口方法挤在一起、没有换行与注释。VS Code Problems 面板显示 5K+ 条问题，混杂着生成代码的噪声、空值分析误报、真实的空指针风险和弃用 API，维护者分不清哪些需要处理。项目没有格式化与静态检查门禁，规范只能靠人工审查。

## Solution

接口契约降为纯设计文档：开发前在评审中确定，交给前端和后端分别参照实现；任何构建、运行或测试流程都不读取它，删除它不影响代码。后端各业务模块手写自己的 DTO、VO 与枚举，分目录存放；前端各 feature 手写请求函数、类型、hooks 和 zod 校验。调用方权限改由 Controller 方法上的注解声明。

Controller 统一采用 `@Operation` 加专用映射注解的简洁样式。按阿里巴巴 Java 规范补齐 Javadoc、统一格式化，并把 Spotless、p3c-pmd 与 `javac -Xlint:all` 设为常驻构建门禁。用与 VS Code 相同的 Eclipse 编译器在命令行复现 Problems 列表，按类别清理，并提交共享的编辑器配置，让命令行与编辑器看到同一结果。以现有客户端可观察到的 HTTP 行为和前端全量检查验收。

## User Stories

1. 作为后端维护者，我希望在业务模块下直接找到它的请求 DTO，以便不离开模块就能修改入参。
2. 作为后端维护者，我希望 DTO 与 VO 分目录存放、互不混放，以便一眼区分请求模型和响应模型。
3. 作为后端维护者，我希望业务枚举放在归属模块下，以便从包名看出它属于哪个业务。
4. 作为后端维护者，我希望 `Problem` 与 `ProblemCode` 放在公共异常包，以便所有模块用同一种错误模型。
5. 作为后端维护者，我希望所有 DTO 和 VO 都是手写源码，而不是 Maven 构建时生成的，以便直接阅读、修改和审查。
6. 作为后端维护者，我希望手写模型沿用原来的类名，以便迁移前后容易对照。
7. 作为接口调用方，我希望 PATCH 请求继续区分“未传字段”和“传了 null”，以便“保持不变”和“清空”仍按原语义生效。
8. 作为接口调用方，我希望所有接口的状态码、响应头和响应体在迁移后保持不变，以便现有客户端照常工作。
9. 作为接口调用方，我希望请求校验失败时仍收到同样的 `Problem` 错误和状态码，以便错误处理逻辑不需要修改。
10. 作为后端维护者，我希望 Controller 方法上写着接口的中文摘要与说明，以便不查文档就知道接口用途。
11. 作为后端维护者，我希望类上声明一次 `/api` 前缀、方法上只写路径，以便路由注解简短易读。
12. 作为后端维护者，我希望每个参数单独一行、方法签名后空一行再写方法体，以便参数校验与绑定清晰可见。
13. 作为安全维护者，我希望在 Controller 方法上用注解声明是否允许 MCP 调用，以便权限与接口实现写在同一处。
14. 作为安全维护者，我希望没有声明 MCP 注解的接口默认只允许 Web 调用，以便新增接口不会意外向 MCP 开放。
15. 作为安全维护者，我希望用 MCP 令牌调用未开放给 MCP 的接口时被拒绝，以便权限边界与迁移前一致。
16. 作为项目负责人，我希望删除接口契约文件后，后端仍能编译、启动并通过全部测试，以便契约只承担设计文档的职责。
17. 作为项目负责人，我希望删除接口契约文件后，前端仍能构建并通过全部测试，以便前端不依赖契约生成代码。
18. 作为前端开发者，我希望在 feature 模块下找到该模块手写的请求函数和类型，以便不离开模块就能修改接口调用。
19. 作为前端开发者，我希望手写的 TanStack Query hooks 保持原有的查询键与缓存行为，以便页面数据刷新方式不变。
20. 作为前端开发者，我希望表单提交前的 zod 校验规则与迁移前一致，以便用户看到的校验提示不变。
21. 作为前端开发者，我希望所有接口调用共用一个请求函数，统一处理 CSRF 请求头和 `ProblemError`，以便各 feature 不重复编写请求与错误解析逻辑。
22. 作为前端开发者，我希望成功响应仍保留完整的 `Result` 包装、业务代码经类型访问 `data`，以便类型与运行时一致。
23. 作为前端开发者，我希望 `npm run dev` 和 `npm run build` 不再先执行代码生成，以便构建只依赖源码。
24. 作为接口设计者，我希望契约仍保留在文档目录中，作为前后端共同参照的设计，以便开发前有一份确定的接口约定。
25. 作为后端维护者，我希望每个类都有 Javadoc，写明用途、作者和创建日期，以便了解类的职责与来历。
26. 作为后端维护者，我希望 Service 接口方法有 Javadoc，写清参数、返回值和异常，以便调用者不读实现就能正确使用。
27. 作为后端维护者，我希望私有方法只在含有不直观的业务判断时才有注释，以便注释集中说明缘由而不是复述代码。
28. 作为后端维护者，我希望 Service 接口方法之间空行分隔、长签名按完整实参换行，以便逐个阅读方法声明。
29. 作为审查者，我希望 Service 接口方法保留显式的 `public`，以便调用边界一目了然。
30. 作为审查者，我希望通配符导入改成显式导入，以便看出每个文件实际依赖的类型。
31. 作为后端开发者，我希望格式不符合规范时 `mvn verify` 失败，以便格式问题在提交前暴露。
32. 作为后端开发者，我希望违反阿里巴巴规范时 `mvn verify` 失败，以便规范问题不靠人工审查发现。
33. 作为后端开发者，我希望编译器警告全部开启，以便及时发现弃用 API、unchecked 转换等问题。
34. 作为 VS Code 用户，我希望编辑器使用与 Maven 相同的格式化配置，以便保存时的格式与门禁一致。
35. 作为 VS Code 用户，我希望 Problems 面板不再被方法引用的空值分析误报淹没，以便看到真正需要处理的问题。
36. 作为 VS Code 用户，我希望可能的空指针问题被逐条修复或改写为编译器能识别的写法，以便空值分析提示保持可信。
37. 作为后端维护者，我希望弃用的 `HttpStatus.UNPROCESSABLE_ENTITY` 与 `JsonNode.asText()` 换成替代 API，以便升级框架时不被弃用 API 阻断。
38. 作为后端维护者，我希望 Spring Boot 升级到最新补丁版，以便获得问题修复并消除版本提示。
39. 作为审查者，我希望修复前后都有一份命令行统计的问题数量，以便核对整改是否覆盖了 Problems 面板中的问题。
40. 作为新加入的开发者，我希望 ADR、代码结构规范和 `AGENTS.md` 都反映“契约只是设计文档、代码全部手写”的新决定，以便不会按已作废的规则工作。

## Implementation Decisions

- **接口契约的定位**：契约保留在文档目录中，作为开发前评审确定、交给前后端分别参照的设计文档。任何构建、运行或测试流程都不读取它；删除它不影响编译、启动和测试。代码与契约的一致性由开发者对照实现保证，不设自动检查。Redocly lint、`oasdiff` 和 `x-mcp-tool` 映射脚本从构建与测试门禁中移除，修改设计文档时可以手动运行 Redocly，但它不阻止构建。
- **ADR 与规范文档**：新写一份 ADR 取代 ADR 0006，记录“契约只是设计文档，前后端代码全部手写”的决定及理由，并说明放弃自动一致性检查的代价。ADR 0012 保留“成功响应统一用 `Result<T>`、错误用 `Problem`”与“DTO/VO 后缀命名”，删去与生成模型相关的内容。`code-structure.md` 改写后端模型、生成代码和前端契约客户端的条目，删除“显式媒体类型”要求，保留“公共方法显式写 public”。`AGENTS.md` 的 API contract 一节改为说明契约是设计文档。ADR 0010 中涉及契约校验的内容同步调整。
- **“不生成代码”的范围**：只针对从接口契约生成代码。Lombok、TanStack Router 的路由树生成和 shadcn CLI 添加组件保持不变。
- **后端模型布局**：每个业务模块的模型分为 `model/dto`、`model/vo`、`model/entity`、`model/enums` 四类。只为已实现的模块（setup、settings、dayplan、execution、schedule，以及 audit、snapshot 内部需要的）手写模型，类名沿用原生成模型的名字。业务枚举与值对象放归属模块的 `model/enums`，其他模块按依赖引用。`Problem` 与 `ProblemCode` 放公共异常包。请求与响应都用到的带字段嵌套对象，拆成同形的一个 DTO 和一个 VO。移除 openapi-generator 插件及其 `Result<T>` 映射配置。
- **后端模型写法**：DTO 与 VO 一律用 Java `record`，Bean Validation 注解写在 record 组件上，保留原生成模型中的必填性、长度、范围和正则约束。JSON 序列化行为（字段名、空值是否输出、`Result.data` 始终输出）保持不变。PATCH 请求中可清空的字段继续用 `JsonNullable<T>`，ServiceImpl 中“不改”与“清空”的判断保持不变。7 个 PATCH 接口分布在 execution、dayplan、schedule 三个 Controller。
- **Controller 样式**：类上声明 `/api` 前缀；方法依次为 `@Operation(summary, description)`、专用映射注解（只写路径）、需要时的 `@ResponseStatus`；每个参数单独一行，参数上的校验与绑定注解保持不变；方法签名后空一行再写方法体。`summary` 与 `description` 的文字取自契约文档中对应 operation 的同名字段，契约没有 `description` 的只写 `summary`。返回类型仍是具体的 `Result<XxxVO>` 或 `Result<Void>`。`@Operation` 只引入 `swagger-annotations` 注解包并锁定版本，不引入 springdoc，不提供 `/v3/api-docs` 或 Swagger UI。
- **调用方权限**：新增方法级注解 `@McpTool("工具名")`。带注解的接口允许 MCP 令牌调用；不带注解的默认只允许 Web 调用。如果存在只允许 MCP 的接口，在注解上增加属性表达。工具名取自契约文档中对应 operation 的 `x-mcp-tool`。安全过滤器的权限表改为启动时从 `RequestMappingHandlerMapping` 读取该注解构建，不再读取契约文件；过滤器其余行为（来源校验、CSRF、令牌校验、拒绝时的 `Problem`）保持不变。
- **前端接口代码**：停用 Orval，删除生成目录与其配置，`generate` 脚本不再出现在 `dev` 与 `build` 中。为已实现的 5 个模块手写请求函数、TS 类型、TanStack Query hooks 和 zod 校验，放在各 feature 的 `api/` 与 `types/` 下；只被一个模块使用的类型不放到全局目录。请求公共层不再是 Orval 的 mutator，改为手写接口代码共用的请求函数，继续统一处理 CSRF 请求头与 `Problem` 到 `ProblemError` 的转换，成功响应保留完整 `Result` 包装、不隐式解包。查询键、缓存失效和写入后回读的行为保持不变。
- **编码规范**：以阿里巴巴 Java 规范为准，例外是 Service 接口方法保留 `public`；p3c 中与此冲突的规则在规则集中排除。通配符导入改为显式导入。
- **Javadoc 范围**：每个类写 Javadoc，含 `@author silas` 与创建日期，日期取该文件在 git 中首次提交的日期（迁移中新建的类取新建日期）；接口方法、Controller 方法、Mapper 自定义方法、枚举和常量写 Javadoc；`@Override` 实现方法不重复写；私有方法只在含跨日、幂等等不直观的业务判断时写。注释用中文，术语、类型名和标识符保持英文原文。
- **格式化**：使用阿里巴巴官方 Eclipse 格式化配置（120 列、4 空格缩进），由 Spotless 执行，VS Code 通过同一份配置格式化。长调用与长签名按完整实参换行。
- **构建门禁**：`maven-compiler-plugin` 开启 `-Xlint:all`；Spotless check 与 p3c-pmd check 挂到 `verify` 阶段，覆盖 `src/main` 与 `src/test`。
- **VS Code 问题清理**：先用 Maven 算出的依赖路径运行同版本 ECJ，按与 VS Code 相同的警告与空值分析设置复现 Problems 列表，按文件和类别统计作为基线。弃用 API 换成替代写法（`HttpStatus.UNPROCESSABLE_CONTENT`、`JsonNode.asString()`）；“可能为 null”的警告逐条确认，真实风险修代码，确定不为 null 的改写为编译器能识别的写法；方法引用产生的 “Null type safety” 误报在项目级 JDT 设置中调低级别，只影响这一类。空值分析模式保持 `automatic`。共享的 `.vscode/settings.json` 只放格式化配置路径、JDT 检查设置与 import 排除规则，提交到仓库。
- **依赖升级**：Spring Boot 升级到 4.1.3 补丁版；4.2.0 不在本次范围。
- **交付顺序**：在新分支上按以下顺序分别提交，最后开一个 PR：文档与 ADR；格式化与检查工具及 Spring Boot 升级；后端模型手写与契约读取移除（含 `@McpTool`）；Controller 注解；Javadoc；格式化与警告修复；前端手写接口代码。

## Testing Decisions

- 好的测试只检查外部可观察行为：HTTP 状态码、响应头、响应体和页面上用户能看到的结果，不检查类的内部结构或调用顺序。所有测试写成 Expect Test，与版本控制中的预期结果比对；基线变化先人工检查再接受。禁止逐值断言与谓词断言，也不写重复覆盖同一行为的测试。
- **HTTP 层（主切入点，复用）**：现有 setup、schedule、dayplan、execution 四个 Contract Test 在真实 Spring 容器中用 MockMvc 发请求。本次删除其中的契约校验与 `openapi-request-validator-mockmvc` 依赖，其余断言保持不变，用来证明手写模型、`@McpTool` 权限与新 Controller 注解没有改变外部行为。断言如需随行为变化修改，必须先查看基线差异并说明原因。这一层覆盖：`@McpTool` 驱动的权限（MCP 令牌调用未开放接口被拒绝，调用开放接口通过）、PATCH 接口对“未传”和“传 null”的区分、请求校验失败时返回的 `Problem`。现有用例没有覆盖的，只补一条覆盖该行为的用例。
- **前端（复用）**：手写接口代码后，运行 web 类型检查、Vitest 与 Playwright，全部通过即证明前端行为不变。请求公共层沿用现有的 `http` 测试，只按新的调用方式调整入口。
- **契约无依赖（一次性验证）**：在临时移走契约文件的状态下运行后端 `mvn verify` 与前端构建和测试，全部通过即证明代码不再依赖契约；验证后恢复文件，不为此写常驻测试。
- **构建门禁与统计（不写测试）**：Spotless、p3c-pmd 与 `-Xlint:all` 由 `mvn verify` 执行，以命令输出为证据。ECJ 统计在修复前后各运行一次，修复后的结果中只允许保留逐条说明了原因的条目。Javadoc 与换行不是运行时行为，只由门禁检查。
- **参考实现**：Contract Test 的写法参考 S1 后端代码规范整改中的四个 Contract Test，数据访问次数观察参考现有的 SQL 观察工具；前端测试参考现有的 `http` 单元测试与 Playwright 用例。

## Out of Scope

- 尚未实现模块（goal、task、rule、decision、repetition、pendingchange、stats、integration 等）的模型与接口，由后续切片对照契约文档手写。
- MCP 进程本身（S4）；它届时同样对照契约文档手写。
- springdoc、`/v3/api-docs` 与 Swagger UI。
- 代码与契约文档之间的自动一致性检查。
- Lombok、TanStack Router 路由树生成和 shadcn 组件添加方式。
- Spring Boot 4.2.0 次版本升级。
- 全项目采用 JSpecify `@NullMarked` 与系统性补齐空值注解。
- 改变任何业务规则、接口路径、状态码或响应结构。

## Further Notes

- 决策来源：本轮在对话中逐题确认的 Q1–Q27。Q1、Q23–Q25 推翻了 ADR 0006 的契约优先与代码生成决定；Q4 保留了与阿里巴巴规范冲突的接口方法 `public`。早先确定的 springdoc、导出规格、导出规格快照测试和 Orval 改读导出文件（Q2、Q8、Q12、Q13、Q15–Q18）已被 Q23–Q27 取代。
- 风险：去掉自动一致性检查后，前后端各自手写的模型可能与契约文档或彼此不一致，只能在联调、Contract Test 的 HTTP 断言或 Playwright 中发现。
- VS Code 面板中的 5K+ 条问题，推测大部分来自生成代码目录，生成模型删除后会消失；该推测以 ECJ 基线统计验证。
- 完成后运行 `/project-index` 同步文档索引。
