# 09: 契约工具链检索

Type: research
Status: resolved
Blocked by: None

## Question

按一手资料检索：由 OpenAPI 生成 Spring Boot 服务端接口的工具（如 openapi-generator 的 spring 生成器）；生成 TypeScript 类型与客户端的工具（如 openapi-typescript、orval、hey-api）；OpenAPI lint 工具（如 Spectral、Redocly）；provider 端契约测试与响应校验方案。比较维护活跃度、与 Spring Boot 及 React 的适配度、引入成本，给出推荐。

## Answer

详情见分支 `research/contract-toolchain` 上的 `.scratch/planloom-clarify/research/contract-toolchain.md`（提交 `04fcc50`）。推荐（待技术选型确认 ticket 决定）：

- 服务端：`openapi-generator` 的 `spring` 生成器，`interfaceOnly=true`，Controller 手写实现生成的接口。
- TS 端：`orval` 一份配置两个 project（React 端 `react-query`，MCP 端 `fetch` + `zod`）。
- lint：Redocly（关闭遥测，`recommended` 规则集按无鉴权本机应用调整）；自定义规则拦截缺少 `x-mcp-tool` 的 operation。
- provider 校验：`openapi-request-validator-mockmvc`；冻结后用 `oasdiff breaking --fail-on ERR` 拦截破坏性变更。
- 契约用 OAS 3.1，限定在生成器稳定支持的子集：`openapi-generator` 的 3.1 支持仍为 beta，`spring` 不支持 `oneOf`、`anyOf`、`Null`。
- 实测：所有生成器都静默忽略 `x-mcp-tool`，映射需 Planloom 自己实现；`redocly bundle` 保留它；`openapi-typescript` 会自动读取根目录 `redocly.yaml`，lint 出错即中止。
- 未确认：`oasdiff` 是否默认跟踪 `x-*` 变化；Boot 4 下校验器的 Jackson 2 与应用的 Jackson 3 能否并存。
- 跨 ticket 提醒：本机 npm 默认 registry 为镜像 `registry.npmmirror.com`，数据与官方不一致，版本核对必须加 `--registry https://registry.npmjs.org`。
