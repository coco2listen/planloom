# S5 15 项目级 AI 集成安装

[ADR 0009 的项目级安装修订](../../../../docs/adr/0009-skill-and-mcp-distribution.md#2026-11-21-修订--改为项目级安装)是本次接口的设计依据。按已确认决定，沿用设置页的 AI 集成卡、组件与页面布局规则。此区域的视觉基线以审阅后的 Chromium 实际截图为准，`planloom.fig` 保持原状。

| 交互 | Operation | 覆盖 |
| --- | --- | --- |
| 进入 AI 集成、刷新 | `getIntegrationStatus` | 读取唯一已记录目录与实时安装状态。无目录时仍可查看客户端程序状态。 |
| 输入目录、检查 | `getIntegrationStatus?directory=…` | 检查实际目录和已有配置，校验错误使用四个 `INTEGRATION_DIRECTORY_*` 问题码。检查成功只返回候选状态。 |
| 一键安装全部、按客户端安装 | `installIntegrations` | 传入目录和枚举安装项，在锁内重新校验并读回结果。更换目录时旧项目保留。 |
| 展开客户端详情 | 两个 operation 的状态响应 | 区分 Codex 已写入待信任、已安装、冲突和检查失败，保留 Claude Code 兼容性未验证。 |
