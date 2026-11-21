# 21: Web「设置 → AI 集成」状态与安装

Status: resolved
Blocked by: 20

## What to build

用户在「设置 → AI 集成」可以实时看到 Codex 与 Claude Code 的 MCP 和 Skill 安装状态，一次选择安装项并按项看到结果。后端实现 `getIntegrationStatus` 与 `installIntegrations`，以子进程调用共用安装器，使用已记录的路径、显式 `PATH` 和参数数组，并设置超时：

- 读取失败时显示 `UNKNOWN` 和已知原因，不推断为未安装。
- 部分失败时按项呈现。冲突只显示当前指向和处理方法。
- 并发的第二个安装请求返回 409 `INTEGRATION_INSTALL_IN_PROGRESS`。无法产出任何项结果时返回 500 `INTEGRATION_INSTALLER_UNAVAILABLE`。
- `UNCONFIRMED` 呈现为结果待核实，刷新以实际读取为准。
- 安装数量取真实配置的 `installedCount` 与 `expectedCount`。Claude Code 显示兼容性未验证。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：两个 operation 的成功、部分失败、冲突、409 并发和 500 安装器不可用均读回，响应不含令牌或完整配置。渠道矩阵为 Web 专属，MCP 返回 403 `CHANNEL_FORBIDDEN`。初始化前即可读取状态。
- [x] Playwright Chromium + 打包 JAR，连接隔离的真实安装器，Web 子进程继承隔离环境。同名 MCP 指向其他程序时显示冲突和处理方式，原配置逐字节保留，Skill 安装照常完成。部分成功、无法确认与执行失败各按实际结果呈现。分别核对两个客户端的 MCP 与 Skill 结果。
- [x] 按 OpenPencil 正式设置画板比对 AI 集成的同状态界面，两个视口各保存横向溢出为 `0` 的快照。带 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 运行，在 Comments 中贴出像素差、门槛和结果。比对失败时本条不勾选，放行须经用户逐项同意。
- [x] 设计与 API 对账记录在 `api-coverage/s4-21-*.md`。AI 集成读取符合 J11 的外部等待例外。

## 验收追踪

- 用户故事 1、4、5、7。验收清单 H1 ⑫、J11（AI 集成读取）、J17（AI 集成状态）、J25。
- [S4 spec](../spec.md) 实现决策「安装交互」、测试表「Web 安装结果与并发」 · [设置与 AI 集成契约决策](../../planloom-clarify/issues/52-contract-setup-settings.md) · [交互状态依据](../../planloom-clarify/issues/54-design-gap-fill.md) · [正式设置画板](../../planloom-figma-ia/assets/review.html#page=settings)。

## Comments

### 自主决定与验收（2026-11-21）

- Spring 在数据库事务外读取程序路径记录，通过固定绝对 Node 路径、显式 PATH 与参数数组执行共用安装器。状态读取超时为 12 秒，安装超时为 50 秒。读取失败回报 `UNKNOWN` 和原因，逐项结果来自安装器的实际执行与读回。第二个安装请求立即返回 409。设置分类沿用正式画板的单客户端和全部安装范围。
- 打包 JAR 的真实 HTTP 快照覆盖初始化前的状态读取、成功安装、部分失败、冲突、非法枚举及重复项、409 `INTEGRATION_INSTALL_IN_PROGRESS`、500 `INTEGRATION_INSTALLER_UNAVAILABLE`，以及两条 operation 对 MCP 返回 403 `CHANNEL_FORBIDDEN`。HTTP 状态读取与安装验收均在规划空间初始化前执行。
- Chromium 与打包 JAR 经真实共用安装器联验。以临时 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 运行官方 Codex CLI。同名 MCP 保留原配置字节，两个客户端的 Skill 符号链接正常安装，逐项响应和页面不含临时配置内的凭据探针。Claude CLI 边界使用确定性故障注入，覆盖 MCP 执行成功后读回待核实、失败、读取失败，以及 Skill 成功和已安装，兼容性始终显示未验证。刷新后的实际读回展示两项主 Skill 均已安装。
- Chromium 在 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 下对比 OpenPencil 同为 Codex 已安装、Claude Code 未安装的正式画板。比较区域是 AI 集成标题与完整面板，两个视口各 218,000 像素。首轮均为 3,484 像素差，修正标题字号、间距及 Disclosure 图标后均通过。保留 3,000 像素门槛和正式参考图。重复截图差为 0，向右偏移 4 像素的对照差为 8,328。

| 视口 | 像素差 | 门槛 | 横向溢出 | 结果 |
| --- | ---: | ---: | ---: | --- |
| 1440 × 900 | 2,758 | 3,000 | 0 | 通过 |
| 1366 × 768 | 2,758 | 3,000 | 0 | 通过 |

验证命令包括 `npm run -w web build`、`npm run -w web test`、JDK 25 的 `mvn -f server/pom.xml verify`、使用打包 JAR 的 `npm run -w web test:e2e -- integrations.spec.ts settings-visual.spec.ts --workers=2`（7 项通过）。[设计与 API 对账](../../planloom-clarify/assets/api-coverage/s4-21-settings-ai-integration.md)保留了 S4 实际安装两个主 Skill 与画板示例数量的差异，未改动契约、正式画板或验收门槛。正式运行环境中由 launchd 启动的联验归 S5。

### 2026-11-21 · 复审修复

- 按模块边界将 AI 集成的 API、类型、组件及样式迁入 `web/src/features/integration`，由 `SettingsPage` 接入原设置分类。安装显示优先呈现这次无法核实的逐项结果，刷新后按实际发现的同名冲突显示。Codex 无法确认可用状态时提示在客户端检查启用状态。
- 用 JDK 25 将迁移后的 Web 构建产物重新打入 JAR。Playwright Chromium 在 `PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 下运行 `integrations.spec.ts settings-visual.spec.ts --workers=2`，7 项通过。AI 集成两个视口各为 2,758 像素差，门槛均为 3,000，横向溢出均为 0，重复截图差为 0，偏移 4 像素的对照差为 8,328。正式画板、门槛及既有 Web 快照沿用。
