# S5 15 项目级 AI 集成安装

[ADR 0009 的项目级安装修订](../../../../docs/adr/0009-skill-and-mcp-distribution.md#2026-11-21-修订--改为项目级安装)是本次接口的设计依据。设置页的布局与交互依据 [settings.figcraft](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/settings.figcraft) 的 AI 集成画板 A1–A10。

| 交互 | Operation | 覆盖 |
| --- | --- | --- |
| 进入 AI 集成、刷新 | `getIntegrationStatus` | 读取唯一已记录目录与实时安装状态。无目录时仍可查看客户端程序状态。 |
| 编辑目录后回车或失焦 | `getIntegrationStatus?directory=…` | 检查实际目录和已有配置，校验错误使用四个 `INTEGRATION_DIRECTORY_*` 问题码。检查成功只返回候选状态。 |
| 全部安装、按客户端安装 | `installIntegrations` | 全部安装按客户端串行提交，单次请求仍支持 1–4 项。后端在锁内重新校验并读回结果。更换目录时旧项目保留。 |
| 重试部分失败、重新检查 | `installIntegrations`、`getIntegrationStatus` | 重试仅提交明确返回 `FAILED` 的子项。冲突、待信任、状态无法确认和安装结果待核实提示读回状态。 |
| 展开客户端详情 | 两个 operation 的状态响应 | 区分 Codex 已写入待信任、已安装、冲突和检查失败，保留 Claude Code 兼容性未验证。 |
