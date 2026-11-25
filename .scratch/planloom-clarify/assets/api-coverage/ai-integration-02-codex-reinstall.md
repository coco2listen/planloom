# Codex 项目级重装

- [重装规格](../../../ai-integration-reinstall/spec.md)和 [ADR 0009](../../../../docs/adr/0009-skill-and-mcp-distribution.md)限定项目级写入、现行正式发行包、保留未知归属和按子项读回。沿用设置页的现有请求和返回字段，无持久化数据库表变更。
- `GET /api/integrations` 的 MCP `PARTIAL` 表示 Planloom 按安装记录可安全更新的注册。Skill 的 `expectedCount` 和 `installedCount` 对应生效发行包，`PARTIAL` 也涵盖待清理的废弃受管链接。既有字段仍区分冲突、待信任和读回异常。
- `POST /api/integrations/install` 仍只接受项目目录和客户端子项枚举，沿用两个子项回执、写后读回和重试。MCP 注册结果仅反馈对项目配置和入口的检查，新会话连接证据由安装验收记录提供。
