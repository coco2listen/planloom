# 17: 正式安装版 AI 联验

Status: resolved
Blocked by: 05, 06, 15

## What to build

接入 Codex 的用户，在由 launchd 启动的正式安装版 Web 页面中，向选定目录安装 MCP 和 Skill，逐项看到真实结果，之后在该目录中与 Codex 对话时可以使用。安装器使用记录的客户端和 Node 稳定绝对路径，子进程带显式 `PATH`，逐项报告结果并重读配置，冲突时保持原配置。产品不改动用户的审批配置。

## 授权（用户已确认，执行时无需再询问）

- **目标目录**：`/Users/silas/work-space/planloom`（2026-11-21 确认时为空目录）。
- **允许的操作**：经正式安装版 Web 入口安装到该目录的 `.codex/config.toml`、`.agents/skills/`。用真实 Codex、正常审批，在该目录发起联验对话。
- **前提条件**：执行时如果该目录已有同名 `planloom` 条目或 Skill 指向别处，就不覆盖，按冲突记录为 Unverified。
- **结束后**：保留安装，作为用户的正式集成目录。
- **目录信任**：Codex 只在用户级 `~/.codex/config.toml` 把该目录标为 trusted 时，才读取项目级配置。经用户确认，已于 2026-11-21 在该文件末尾追加 `[projects."/Users/silas/work-space/planloom"]` 与 `trust_level = "trusted"`，其余内容不变，写入后 Codex 能正常解析配置。联验不再改动用户级配置。

## 验收条件

- [x] 联验前后各保存一份 `~/.codex/config.toml` 的摘要，与已加信任项后的状态逐字节一致，`~/.agents/skills` 也不变。
- [x] 从 launchd 启动的正式安装版，在 Web 输入目标目录并安装，逐项结果有页面快照和服务端响应。
- [x] 在目标目录用真实 Codex（`app-server`，正常审批）运行联验，每轮一次会话、只发一条用户消息。每轮都要核实 MCP 注册、一次审批、一次工具调用、一个 Skill 加载，以及安装后的配置状态，保留原生轨迹。
- [x] 最多三轮，达到目标即停止：
  1. 第一轮核实全部通过，就记为 Verified，不再测试。
  2. 第一轮未通过时，先查明原因，在本票范围内修复，再跑第二轮。
  3. 第二轮仍未通过时，同样修复后跑第三轮，这是最后一轮。第三轮仍未通过，就记为 Failed，不再继续，并在最终报告里写明问题所在：现象、已确认的原因或仍待验证的假设、三轮的轨迹位置，以及需要用户决定什么。
  每轮的结果、轨迹和修复内容都记入 Comments。
- [x] 复用 S4 的隔离结果和用例验收证据。Claude Code 保留安装支持，兼容性记为 Unverified。

## 验收追踪

- 用户故事 24、25、27。
- [S5 spec](../spec.md)「正式版 AI 联验」「项目级 AI 集成安装」 · [S4 验收对账](../../planloom-s4-mcp-skills/verification.md#s5-联验) · [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md)。

## Comments

- 2026-11-21 · 实现决定：现场使用本机稳定入口 /opt/homebrew/bin/codex（0.171.0）。本票只批准一次 Goal Planning 连接步骤的只读 get_health，不读取规划内容、不写业务数据。使用 app-server 的当前会话 on-request 审批，并为该次会话请求提示。项目和用户配置中的审批设置保持原样。
- Verified · 正式发行物实际由 com.planloom.local 启动，服务身份 PID 与健康响应匹配。通过 Web 在授权项目目录检查并点击「安装 Codex 集成」。HTTP 200，Codex MCP 与 Skill 两项均 INSTALLED，项目受信任。保留项目内 .codex/config.toml 及两个指向正式安装源的 .agents/skills 链接。未在真实项目安装 Claude Code。证据 /tmp/planloom-s5/evidence/17/web-install.json 及 settings-ai-1440.png、settings-ai-1366.png。
- Verified · 第一轮即达标。用目标目录发现项目级 Goal Planning 并以 Skill 输入选中。线程内发现 Planloom MCP；恰好一条用户消息、一次原生工具审批、一次完成的 get_health，返回 UP 且已初始化。轮后再读取项目注册确认存在。原生协议 round-1.jsonl、投影 round-1.json、客户端原生会话路径 native-observation.log 都在 /tmp/planloom-s5/evidence/17/。第二、三轮无需执行。
- Verified · 用户级 ~/.codex/config.toml 和 ~/.agents/skills 树的前后摘要分别逐字节一致。启动实际令牌轮换且文件权限 0600，端口只在 127.0.0.1 监听。证据 user-before.sha256、user-after.sha256、runtime-boundary.log、token-mode.txt、address.log。
- 2026-11-21 · 自主决定：联验后用正式 CLI 停止服务，从系统中卸载本次手动加载的作业，保留应用和项目集成。正常启停触发现有规划空间的受管 HTML 快照与状态更新，生成文件权限 0600。Claude Code 兼容性仍为 Unverified；S4 审批与 Skill 证据复用，未重跑 S4 模型评估。
