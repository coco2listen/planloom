# 01: 文档与 ADR 改为“契约只是设计文档”

**What to build:** 新加入的开发者或 AFK agent 按项目文档工作时，得到的规则是：接口契约只是开发前评审确定的设计文档，前后端代码全部手写，任何构建、运行或测试流程都不读取契约。新写一份 ADR 取代 ADR 0006，记录决定、理由与放弃自动一致性检查的代价；ADR 0012 保留 `Result<T>`、`Problem` 与 DTO/VO 后缀命名，删去生成模型相关内容；ADR 0010 删去契约校验相关内容；`code-structure.md` 改写后端模型（`dto`/`vo`/`entity`/`enums` 分目录、共享类型位置、`record` 与 `JsonNullable` 写法）、生成代码与前端契约客户端条目，删除“显式媒体类型”要求，保留“公共方法显式写 public”，补充 Controller 注解样式、`@McpTool` 与阿里巴巴规范（含 `public` 例外）；`AGENTS.md` 的 API contract 一节改为说明契约是设计文档。依据见 spec 的 Implementation Decisions。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] 新 ADR 写明决定、理由、代价与被取代的 ADR 0006，ADR 0006 标注已被取代
- [x] ADR 0010、ADR 0012、`code-structure.md`、`AGENTS.md` 中不再出现“生成模型”“契约校验”“从契约生成前端代码”等已作废规则
- [x] `code-structure.md` 写明模型布局、共享类型位置、Controller 注解样式、`@McpTool`、Javadoc 范围与格式化规则
- [x] 运行 `/project-index` 同步索引，无 `PROBLEM:` 输出

## Comments

2026-11-20 验收通过。

- [ADR 0014](../../../docs/adr/0014-openapi-as-design-document.md) 记录决定、理由与放弃自动一致性检查的代价。[ADR 0006](../../../docs/adr/0006-openapi-contract-and-toolchain.md) 标记为已被取代，原文供追溯。
- 核对 ADR 0010、ADR 0012、`code-structure.md` 和 `AGENTS.md` 中的现行规则，确认已移除对契约生成与校验的依赖。ADR 0007 的表单和请求层规则、OpenAPI 的 `info.summary` 与 `info.description` 也同步更新，避免同一规范出现冲突。通过 Ruby YAML 解析比较，确认 OpenAPI 除这两个元数据字段外完全一致。
- 逐项比对 spec 的 Implementation Decisions，核对模型目录与共享类型、record 校验、`JsonNullable`、Controller 样式、`@McpTool`、`public` 例外、Javadoc 和格式化门禁。
- `project-index` 的 scan、apply、check 和 `git diff --check` 通过，无 `PROBLEM:` 输出。构建、运行和测试的解耦验证由 08 与 15 验收。
