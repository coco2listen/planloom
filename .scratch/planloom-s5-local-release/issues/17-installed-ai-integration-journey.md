# 17: 正式安装版 AI 联验

Status: ready-for-agent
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

- [ ] 联验前后各保存一份 `~/.codex/config.toml` 的摘要，与已加信任项后的状态逐字节一致，`~/.agents/skills` 也不变。
- [ ] 从 launchd 启动的正式安装版，在 Web 输入目标目录并安装，逐项结果有页面快照和服务端响应。
- [ ] 在目标目录用真实 Codex（`app-server`，正常审批）运行联验，每轮一次会话、只发一条用户消息。每轮都要核实 MCP 注册、一次审批、一次工具调用、一个 Skill 加载，以及安装后的配置状态，保留原生轨迹。
- [ ] 最多三轮，达到目标即停止：
  1. 第一轮核实全部通过，就记为 Verified，不再测试。
  2. 第一轮未通过时，先查明原因，在本票范围内修复，再跑第二轮。
  3. 第二轮仍未通过时，同样修复后跑第三轮，这是最后一轮。第三轮仍未通过，就记为 Failed，不再继续，并在最终报告里写明问题所在：现象、已确认的原因或仍待验证的假设、三轮的轨迹位置，以及需要用户决定什么。
  每轮的结果、轨迹和修复内容都记入 Comments。
- [ ] 复用 S4 的隔离结果和用例验收证据。Claude Code 保留安装支持，兼容性记为 Unverified。

## 验收追踪

- 用户故事 24、25、27。
- [S5 spec](../spec.md)「正式版 AI 联验」「项目级 AI 集成安装」 · [S4 验收对账](../../planloom-s4-mcp-skills/verification.md#s5-联验) · [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md)。
