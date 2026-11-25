# AI 集成 01 · 安装源版本

依据 [重装规格](../../../ai-integration-reinstall/spec.md)、[ADR 0009](../../../../docs/adr/0009-skill-and-mcp-distribution.md#2026-11-25-修订--项目级重新安装的版本基准)、[设置页方案](../../issues/39-settings-design.md)与 [S5 项目级安装覆盖](s5-15-project-ai-integration.md)。发行构建已将版本写入 `server.jar` 的 `Implementation-Version`，正式安装通过应用目录的 `current` 激活同一发行包的 JAR、安装器及 Skill。版本读取直接使用应用目录的 `server.jar`，无需数据库字段、发行目录名或工作树数据。

| 交互 | Operation | 设计覆盖 |
| --- | --- | --- |
| 打开 AI 集成、检查项目、刷新 | `getIntegrationStatus` | 返回当前生效安装源的 `releaseVersion`。未选择项目或客户端状态无法确认时仍可单独读取版本。缺少有效清单时返回 `null`，页面显示无法确认。 |
| 安装及重新安装回执 | `installIntegrations` | 共用 `IntegrationStatusVO`，返回同一应用目录的发行版本。保留项目校验、Web 渠道限制以及写后读回语义。 |

版本只标识本机生效的发行物。客户端实际会话加载、MCP 连通性和同版本号发行物的文件差异由隔离验收证据覆盖。
