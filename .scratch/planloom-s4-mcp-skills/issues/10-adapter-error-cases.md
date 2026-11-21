# 10: 适配异常定向用例

Status: ready-for-agent
Blocked by: 05, 06

## What to build

调用失败时，用户和 Skill 都能从结果判断原因与处理方式。本票在真实 Codex 定向调用中覆盖各类错误，确认适配层保留 `Problem.code` 与细节，并能区分草稿整体变化与字段级版本冲突。

## 验收条件

- [ ] `MCP-error-*` 各一例并保存快照：参数校验（含多余字段）、无效令牌（HTTP 401 `MCP_TOKEN_INVALID` → `isError`）、服务停止（`SERVICE_UNAVAILABLE`）、业务规则拒绝、草稿 `DRAFT_CHANGED`、字段级 `VERSION_CONFLICT`（含现值、拟写值与来源）。
- [ ] 每例读回服务端状态，确认失败的写入没有留下业务结果。
- [ ] 若 04 的响应丢失场景依赖特定工具，在这里补齐，否则引用 04 的证据。

## 验收追踪

- 用户故事 17、30。验收清单 A1、J23（401 映射）、J24（错误类别）。
- [S4 spec](../spec.md) 测试表「适配异常与写入结果待核实」。
