# 21: Web「设置 → AI 集成」状态与安装

Status: ready-for-agent
Blocked by: 20

## What to build

用户在「设置 → AI 集成」可以实时看到 Codex 与 Claude Code 的 MCP 和 Skill 安装状态，一次选择安装项并按项看到结果。后端实现 `getIntegrationStatus` 与 `installIntegrations`，以子进程调用共用安装器，使用已记录的路径、显式 `PATH` 和参数数组，并设置超时：

- 读取失败时显示 `UNKNOWN` 和已知原因，不推断为未安装。
- 部分失败时按项呈现。冲突只显示当前指向和处理方法。
- 并发的第二个安装请求返回 409 `INTEGRATION_INSTALL_IN_PROGRESS`。无法产出任何项结果时返回 500 `INTEGRATION_INSTALLER_UNAVAILABLE`。
- `UNCONFIRMED` 呈现为结果待核实，刷新以实际读取为准。
- 安装数量取真实配置的 `installedCount` 与 `expectedCount`。Claude Code 显示兼容性未验证。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：两个 operation 的成功、部分失败、冲突、409 并发和 500 安装器不可用均读回，响应不含令牌或完整配置。渠道矩阵为 Web 专属，MCP 返回 403 `CHANNEL_FORBIDDEN`。初始化前即可读取状态。
- [ ] Playwright Chromium + 打包 JAR，连接隔离的真实安装器，Web 子进程继承隔离环境。同名 MCP 指向其他程序时显示冲突和处理方式，原配置逐字节保留，Skill 安装照常完成。部分成功、无法确认与执行失败各按实际结果呈现。分别核对两个客户端的 MCP 与 Skill 结果。
- [ ] 按 OpenPencil 正式设置画板比对 AI 集成的同状态界面，两个视口各保存横向溢出为 `0` 的快照。带 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 运行，在 Comments 中贴出像素差、门槛和结果。比对失败时本条不勾选，放行须经用户逐项同意。
- [ ] 设计与 API 对账记录在 `api-coverage/s4-21-*.md`。AI 集成读取符合 J11 的外部等待例外。

## 验收追踪

- 用户故事 1、4、5、7。验收清单 H1 ⑫、J11（AI 集成读取）、J17（AI 集成状态）、J25。
- [S4 spec](../spec.md) 实现决策「安装交互」、测试表「Web 安装结果与并发」 · [设置与 AI 集成契约决策](../../planloom-clarify/issues/52-contract-setup-settings.md) · [交互状态依据](../../planloom-clarify/issues/54-design-gap-fill.md) · [正式设置画板](../../planloom-figma-ia/assets/review.html#page=settings)。
