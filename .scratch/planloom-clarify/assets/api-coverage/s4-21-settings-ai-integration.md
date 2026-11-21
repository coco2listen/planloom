# S4-21 设置 → AI 集成

## 依据

- [S4 spec](../../../planloom-s4-mcp-skills/spec.md) 的用户故事 1、4、5、7、实现决策 9–10 和「Web 安装结果与并发」，以及 [ticket 21](../../../planloom-s4-mcp-skills/issues/21-web-ai-integration.md) 的验收范围。
- [设置与 AI 集成契约决策](../../issues/52-contract-setup-settings.md) Q4、Q11、Q13；[业务 API 约定](../../issues/15-api-draft.md#answer) 的卡片级读取例外。
- [ADR 0008](../../../../docs/adr/0008-local-service-launchd-and-request-protection.md)、[ADR 0009](../../../../docs/adr/0009-skill-and-mcp-distribution.md)、[ADR 0012](../../../../docs/adr/0012-result-wrapper-and-api-model-naming.md)、[ADR 0014](../../../../docs/adr/0014-openapi-as-design-document.md)。[数据模型](../../../../docs/design/database/schema.md) 未为 AI 集成定义业务表。客户端配置由共用安装器通过文件和客户端程序读取，Spring 不打开规划空间数据库事务（J11）。
- [设置页设计](../../issues/39-settings-design.md)、[交互缺口 G26/G31](../../issues/54-design-gap-fill.md)、[正式设置画板](../../../planloom-figma-ia/assets/review.html#page=settings)。从 `docs/design/frontend/planloom.fig` 运行 `openpencil tree --page settings` 和 `openpencil tree --page Components` 核对画板、分组和实例。AI 集成主画板为 `0:4853` / `0:4890`，详情 `0:7109` / `0:7168`，冲突 `0:7227` / `0:7291`，安装失败 `0:7355` / `0:7420`，状态无法确认 `0:7573` / `0:7638`，安装结果待核实 `0:7703` / `0:7767`。Components 的 Badge `0:22`、Button `0:67` 用于状态与动作。折叠详情、双客户端行和安装范围直接来自主画板 `Panel/AI integrations`（`0:4872`）。

| 画板与交互 | Operation 与字段 |
| --- | --- |
| 客户端状态、兼容性、最近检查与两个安装项的详情 | `getIntegrationStatus` 响应 `clients[]`，检查时刻来自 `checkedAt`。Skill 数量取 `installedCount` 与 `expectedCount`。画板例示数值 3；S4 安装两个主 Skill（Review Scheduler 随 Plan Tomorrow 加载），所以产品显示实际计数。 |
| 客户端路径、Skill 目录及复制 | `program`、`programPath` 和 `skills.directory`，展示 `displayPath`、复制 `path`。 |
| 单个客户端的两项、全部四项 | `installIntegrations` 接受 `items[]` 的枚举组合；同一请求拒绝重复项。 |
| 安装后显示逐项结果，状态可重读 | `items[].outcome`、`failure`、`conflict` 供反馈使用，`status` 提供写后真实检查。重新检查直接请求 GET。 |
| `UNKNOWN` / `UNCONFIRMED` | 读取失败展示 `checkFailure`，写入待核实展示 `outcome`，保持两者的独立原因。 |
| 仅处理真实冲突 | `conflict.name/existingTarget` 与 `skills.conflicts[]`；只展开详情与处理方法。 |
| 409 并发、500 全部无结果 | 各自返回 `Problem`，部分失败仍返回 `200 Result<IntegrationInstallResultVO>`。 |

两个 operation 均允许未初始化的 Web 请求，并按统一渠道防护拒绝 MCP。安装使用同源 CSRF，遵循 Q4 的 Idempotency-Key 例外。

Spring 读取应用目录下的 `integration-programs.json`，用记录的 Node 启动 `local/dist/planloom-integrations.js`，另传 `status` 或 `install` 与成对枚举的参数数组。显式 PATH 从已记录的程序目录与固定系统目录构成，子进程继承隔离环境。状态超时 12 秒，安装超时 50 秒。程序路径保留探测到的稳定绝对路径，同时区分复制值和展示值。
