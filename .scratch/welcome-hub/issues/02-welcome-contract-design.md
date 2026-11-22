# 02: 首次引导接口契约设计

**What to build:** 按 ADR 0014 先在设计稿里定下首次引导的新接口，再由后续工单手写实现：只保留读取进度和「完成首次引导」，进度只含 `aiSkipped` 与 `completedAt`。见 [spec](../spec.md)「领域与契约」。

**Blocked by:** None (can start immediately)

**Status:** resolved

- [x] `docs/contracts/openapi.yaml` 删除「完成首次引导步骤」与「重新查看首次引导」，以及只被它们使用的 schema 和 `WelcomeStep`
- [x] 新增「完成首次引导」operation：请求体只有必填布尔 `aiSkipped`；无基础模板时 422 `WELCOME_STEP_INVALID`；已完成时幂等返回现有进度；响应按 ADR 0012 使用 `Result<WelcomeProgressVO>` 与 `Problem`
- [x] `WelcomeProgressVO` 收窄为 `aiSkipped`、`completedAt`；文档中提到 `replayWelcome` 的约定同步删除
- [x] 在 `.scratch/planloom-clarify/assets/api-coverage/` 新增本次覆盖记录：对照 spec、业务规则、数据库设计与定稿设计，列出覆盖与缺口
- [x] 评审由智能体完成，不需要人工：交给一个独立子智能体按 ADR 0012、ADR 0014 与 `.scratch/planloom-clarify/issues/15-api-draft.md` 的 `## Answer` 审查，修正其发现的问题后把评审结论追加到本文件 `## Comments`
- [x] 契约文件仍不被构建、运行与测试依赖

## Comments

- 确定 `GET /api/welcome` 读取进度，`POST /api/welcome/complete` 表示状态动作，沿用 Web 专属权限，写入需 CSRF。按已保存的完成标记提供自然幂等，首次完成在同一事务内校验作息并保存 `aiSkipped` 与 `completedAt`。`CompleteWelcomeDTO` 只接受必填的 JSON 布尔 `aiSkipped`。`WelcomeProgressVO` 两字段始终出现，可为 `null`，兼容旧版仅写入 AI 选择的未完成空间。
- 已对账定稿的画板、组件和行为说明、旧版功能页画板、`planning_space` 数据设计与 V4 迁移。当前作息步骤使用 `hasTemplateSlots()`，A3 改为判断是否已保存基础模板。工单 04 统一前后端判断、补严格布尔校验和运行时回归。见 [覆盖记录](../../planloom-clarify/assets/api-coverage/welcome-hub.md)。
- 独立子智能体按 ADR 0012、ADR 0014 与 API 业务约定完成评审。评审指出首次引导的读写都会访问数据库，`GlobalExceptionHandler` 会将未识别异常及 `SQLITE_BUSY`、`SQLITE_LOCKED` 映射为 500 `INTERNAL_ERROR`。两处 operation 已补用共用 `InternalError` 与相应 `x-problem-codes`，其余条款经评审通过。见 [API 业务约定](../../planloom-clarify/issues/15-api-draft.md#answer)。
- 聚合验证原先在收集 Playwright 用例后、Web 构建与后端验证前运行契约检查。移除该阶段后，收集用例直接进入产品构建和测试。契约检查、反向夹具与注入测试通过 `npm run verify --prefix docs/contracts` 手动执行。核对产品代码、配置与脚本，未发现 OpenAPI 文件的引用。
- 手动契约验证通过。Redocly lint、反向夹具、检查脚本与变更注入快照均通过，计 165 个 operation、529 个 schema、51 个 MCP 工具。对比解析结果，本次仅修改首次引导的路径和模型。
- `npm run verify` 已通过 Web 构建、后端 59 项测试、Web 与 MCP 单元测试、打包测试时钟及冒烟。Chromium 初次回归为 159 通过、1 默认跳过、1 失败。`permanent-execution-deletion.spec.ts:207` 请求 `/api/snapshot/generate` 时报告 `TimeoutError: apiRequestContext.fetch: Timeout 10000ms exceeded.`。用同一 JAR 单 worker 重跑该用例通过。初次超时后未执行的隔离 launchd CLI、离线快照和规划空间启动恢复，用同一 JAR 分别补跑通过。
