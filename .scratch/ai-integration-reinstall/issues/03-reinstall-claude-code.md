# 03: 从设置页单独安装与重新安装 Claude Code 集成

**What to build:** 选择 Claude Code 后，用户能在干净项目安装集成，并在本机正式发行物更替后更新项目内的受管内容。新的真实 Claude Code 会话能加载正确版本的 Skill 和参考文件，并通过项目级注册连接 MCP。见[规格](../spec.md)中的安装范围、冲突处理与验证边界。

**Blocked by:** [01 显示安装源](01-show-release-source.md)

**Status:** resolved

- [x] 从设置页单独安装到干净隔离项目，再在旧版安装上切换本机发行物并重装。读回项目级 MCP 注册、Skill 正文及新增或变更的参考文件；对同一版本再次重装后有效注册唯一，文件与发行包一致。
- [x] 清理当前项目中可识别的 Claude Code 废弃受管项。遇到非受管同名目录或第三方注册时保留并报告冲突。其他 MCP 注册、用户级配置、旧项目和 Codex 项目配置保持原状。
- [ ] 在首次安装和版本更替后各用新的真实 Claude Code 会话，核对所发现和读取的 Skill 的来源、入口及可区分版本的参考文件，并通过实际项目级注册执行只读 `get_health`。记录发行版本、客户端版本、正常审批及实际服务身份。
- [x] 用 Expect Test 验证可重复的安装结果和设置页状态。无法运行真实客户端时记录未验证项与原因；兼容性结论以本次真实加载及调用证据为准。规划对话行为留给用户人工验收。

## 验收记录 · 2026-11-25

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| 发行包首次安装、切换与重复重装 | 通过 | 使用安装器把 `0.0.1-local.3b9d1cca` 和 `0.0.1-local.i03-final` 依次安装到同一隔离应用目录。三次在设置页仅提交 Claude Code 的 MCP 与 Skill。项目注册始终只有一个 Planloom 条目，MCP 入口及 Skill 文件与各自发行包一致。Codex 项目配置未被创建。 |
| 清理与保护 | 通过 | 浏览器 Expect Test 验证有安装记录的废弃 Skill 链接及旧版引用文件消失。安装器 Expect Test 验证仅修复有记录的过期 MCP 注册，并保留普通同名 Skill、第三方注册、无关 JSON 原字节、用户配置及先前安装的项目。 |
| 真实客户端读回注册与服务身份 | 通过 | Claude Code `2.1.325` 的 `claude mcp get planloom` 读到 `Scope: Project config (shared via .mcp.json)` 和 ``Status: ⏸ Pending approval (run `claude` to approve)``。另用注册的同一条 stdio 命令执行只读 `get_health`，返回 `planloom`、`UP` 及隔离服务进程的对应 PID。 |
| 真实新会话发现、读取和调用 | 未验证 | 隔离配置在原生终端停在 `Select login method:`。常用配置的 `claude auth status` 已登录，但交互客户端仍停在全局首次设置的主题页，尚未出现项目授信或 MCP 审批。此次未完成全局设置，未发送消息。启动仅更新 `changelogLastFetched`，已从客户端自动备份逐字节恢复。界面仍标记兼容性未验证。 |
| 浏览器与文件回归 | 通过 | Expect Test 从设置页验证两次重装、注册唯一、清理受管项和会话审批提示。复用紧凑导航后，桌面与 390px 整页横向溢出均为 0。 |

| 项目文件 | 旧发行包 SHA-256 前缀 | 新发行包 SHA-256 前缀 |
| --- | --- | --- |
| `goal-planning/SKILL.md` | `62dff2bdf3e7a122` | `daca7974c1210bce` |
| `goal-planning/references/planloom.md` | `712823d3581956f3` | `64ae35f1f10ca687` |
| `goal-planning/references/01-requirements.md` | 未随旧版发行 | `2a3d8b542257dc2a` |

真实客户端读回项目注册与 stdio 直连证据已留存。后者核实发行包入口和服务身份。新会话中的 Skill 发现、引用文件读取及通过 Claude Code 调用 `get_health`，需在完成首次设置并用正常方式授信与审批后核实。规划对话行为由用户人工验收。[Claude Code 的项目审批与目录信任](https://code.claude.com/docs/en/mcp#project-server-approvals-and-workspace-trust)

隔离证据位于 `/tmp/planloom-delivery.mbK2C6ep/i03-evidence/`。发行版、实际路径、文件摘要、注册和健康检查见 `old-claude-package.json`、`new-claude-package.json`、`repeat-new-claude-package.json`。浏览器日志为 `browser-verified.log`，设置页截图位于同目录。
