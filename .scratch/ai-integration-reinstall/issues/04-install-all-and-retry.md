# 04: 验证全部安装、部分失败恢复与重复执行

**What to build:** 用户点击「全部安装」后，能看到 Codex、Claude Code 各自的 Skill 与 MCP 结果。某个子项失败时，可以保留已成功的配置，按实际状态恢复；重复执行可稳定得到当前正式发行包对应的集成。见[规格](../spec.md)中的全部安装与部分失败验收。

**Blocked by:** [02 Codex 单独安装与重装](02-reinstall-codex.md)、[03 Claude Code 单独安装与重装](03-reinstall-claude-code.md)

**Status:** resolved

- [x] 在干净隔离项目以及已安装旧发行物的项目分别点击「全部安装」。逐项读回两个客户端、两种安装子项，核对设置页反馈、实际项目文件、发行版本和注册入口。
- [x] 布置一个明确失败的子项。页面定位失败对象并区分冲突。修复失败条件后只重试明确失败项，保留已成功项、冲突对象与其他配置，恢复结果与读回一致。待核实分支由既有用例覆盖。
- [x] 同一版本重复「全部安装」，核实两个客户端的有效 Skill 和 MCP 注册均无重复、配置可解析、无已废弃受管项和无关文件损失。用 Expect Test 快照比对稳定结果。
- [x] 从全部安装首装及版本更替后的目标项目分别开启真实 Codex 新会话，核对 Skill 正文、参考文件实际来源和版本，并以只读 `get_health` 验证项目级 MCP 入口。
- [ ] Claude Code 的真实新会话发现、文件读取与会话内 `get_health` 待验证。已读回首装和换版的实际项目级注册，并从其入口直连 stdio。规划对话行为由用户人工验收。

## 验收记录 · 2026-11-25

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| 干净项目全部安装、从旧版切换到新版 | 通过 | 在同一个隔离应用目录用正式安装器安装 `0.0.1-local.i01` 和 `0.0.1-local.i04`。设置页分别显示当前发行版本，两次「全部安装」均先提交 Codex 的 MCP 与 Skill，再提交 Claude Code 的 MCP 与 Skill。真实 HTTP 回执与项目读回一致。 |
| 同版本重复安装与清理 | 通过 | 在新版项目再次点击「全部安装」，四项均返回 `ALREADY_INSTALLED`。两份配置均可解析，字节保持稳定，每个客户端只有一个 Planloom MCP 注册及两个发行版 Skill。独立浏览器 Expect Test 使用带废弃 Skill 和旧引用文件的发行目录，记录两侧受管废弃项移除、项目文件及隔离用户配置保留。 |
| 一个明确失败、按子项重试 | 通过 | 在第二个隔离项目预置 Codex 同名第三方 MCP 注册，并让隔离 Claude Code 入口的首次注册命令退出码为 2。两个 Skill 子项成功，设置页分别给出 Codex 冲突和「Claude Code 的 MCP 写入失败」，失败对象为 `.mcp.json`。恢复入口后仅发送 Claude Code MCP 请求，由真实 CLI 写入。读回同时保留原冲突、成功的 Skill、其他 Claude Code 注册及原配置字段。 |
| Codex 真实新会话 | 通过 | Codex CLI `0.172.0`。旧版首装后显示「待信任目录」，此时 CLI 未发现 Planloom 项目注册。用客户端原生提示授信。首装和换版各开独立 `app-server` 会话，从项目的 `.agents/skills/` 发现 `goal-planning` 和 `plan-tomorrow`，通过 `fs/readFile` 读回各入口及发行包中的全部参考文件。通过项目级注册调用 `get_health`，返回 `planloom`、`UP` 及各自的隔离服务 PID。 |
| Claude Code 项目注册及注册入口 | 通过 | Claude Code `2.1.325` 的 `claude mcp get planloom` 两次均报告 `Scope: Project config (shared via .mcp.json)` 与 `Pending approval`。项目 `.claude/skills/` 正文和引用文件与各自发行包逐文件匹配。从同一项目注册的 stdio 命令直连执行只读 `get_health`，返回 `planloom`、`UP` 及各自的隔离服务 PID。 |
| Claude Code 真实新会话 | 未验证 | 原生交互客户端在隔离配置停于 `Select login method:`。待使用已完成登录的隔离客户端执行正常项目授信与 MCP 审批，再核实会话发现的 Skill、引用文件读取与会话内调用。设置页继续显示兼容性「未验证」。 |

| 文件 | 旧版 SHA-256 前缀 | 新版 SHA-256 前缀 |
| --- | --- | --- |
| `goal-planning/SKILL.md` | `489688aa931182af` | `daca7974c1210bce` |
| `goal-planning/references/planloom.md` | `069870017ccb54e3` | `64ae35f1f10ca687` |
| `goal-planning/references/01-requirements.md` | 未随旧版发行 | `2a3d8b542257dc2a` |
| `local/dist/planloom-mcp.js` | `1d3da327675ac8f9` | `1d3da327675ac8f9` |

两套注册均使用隔离应用目录下同一稳定入口，实际路径分别解析到相应发行目录。文件和安装记录仅写入隔离目录，原生验证只调用 `get_health`。浏览器回归经打包 JAR、真实 HTTP 和安装器执行，Claude Code CLI 替身提供可重复的注册成功和故障注入。正式包验收用真实客户端验证两套注册，故障注入解除后由真实 Claude Code CLI 恢复注册。

正式包 `0.0.1-local.i04` 基于 `eaf08237` 构建。设置页浏览器回归 11 项通过，本地安装器和发行安装测试 17 项通过。

隔离证据位于 `/tmp/planloom-delivery.mbK2C6ep/i04-evidence/`。正式包的实际项目、完整路径、摘要、回执和服务身份见 `old.json`、`new.json` 与 `failure-retry.json`。原生客户端轨迹见 `codex-old.jsonl`、`codex-new.jsonl`、`codex-native-trust.log` 与 `claude-isolated-onboarding.log`。浏览器快照及日志在同一目录。
