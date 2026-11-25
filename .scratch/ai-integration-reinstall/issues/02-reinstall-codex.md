# 02: 从设置页单独安装与重新安装 Codex 集成

**What to build:** 选择 Codex 后，用户能在干净项目首次安装，并在本机发行物更替后重装到当前版本。项目受信任时，新的真实 Codex 会话能从该项目加载发行包中的 Skill 和参考文件并连接 MCP。见[规格](../spec.md)中的安装范围、清理边界与新会话验收。

**Blocked by:** [01 显示安装源](01-show-release-source.md)

**Status:** resolved

- [x] 从设置页在干净隔离项目单独安装 Codex，再从旧版切换到新版正式发行物后单独重装。核对项目内 MCP 注册、各受管 Skill 正文和参考文件的实际来源及内容。再次重装相同版本后注册唯一，结果稳定。
- [x] 新增及变更的受管文件与当前发行包一致，可识别的废弃受管项已清理。普通同名目录、第三方链接、无关 MCP 配置、用户级配置、旧项目和 Claude Code 项目配置保持原状。遇同名冲突时保留对象并报告所属子项。
- [x] 用项目未受信任与正常受信任两种状态核实设置页和读回结果。受信任时在首次安装和版本更替后各用新的真实 Codex 会话观察 Skill 来源，读取入口及可区分版本的参考文件，并通过注册入口执行只读 `get_health`。记录实际客户端和服务身份。
- [x] 可重复的安装和页面状态用 Expect Test 检验。真实加载或 MCP 无法核实时，注明失败或缺失的证据与恢复条件。规划对话行为留给用户人工验收。

## 验收记录 · 2026-11-25

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| 设置页单独安装、切换发行包后重装、同版本再重装 | 通过 | 使用正式安装器，在同一隔离应用目录从 `0.0.1-local.i01` 切换到 `0.0.1-local.i02-verified`。从设置页仅发送 Codex 的 MCP 和 Skill 两项。首次写入两项成功，换版后稳定 MCP 注册已核验、Skill 重装成功，再按同一版本重装两项均返回 `ALREADY_INSTALLED`，TOML 字节稳定且真实 Codex 仅发现一个 Planloom 项目注册。 |
| 文件更新、清理和保留边界 | 通过 | 安装器 Expect Test 覆盖新增 Skill、正文和引用文件变更、清理有安装记录的废弃链接、保留相同目标结构但无记录的链接、第三方链接、其他 MCP 表和用户级配置。另用正式包复验普通同名目录冲突、另外一个 Skill 安装成功、旧项目和 Codex 用户配置字节不变。真实换版时 Claude Code 的项目注册原字节不变。 |
| 待信任与新会话 | 通过 | Codex CLI `0.172.0`。项目待信任时设置页显示「待信任目录」，`codex mcp list --json` 无 Planloom 条目。用原生 TUI 「Trust and continue」授权后，分别为新旧发行版开启独立 `app-server` 会话。两次均发现 `goal-planning` 和 `plan-tomorrow`，通过客户端 `fs/readFile` 读回入口及发行包包含的全部引用文件。 |
| MCP 入口与服务身份 | 通过 | 真实 Codex 读取项目级注册并用 `mcpServer/tool/call` 执行 `get_health`。两次返回 `planloom`、`UP` 和各自隔离 Java 进程的 PID。该只读操作未触发额外授权。 |
| 回归和布局 | 通过 | 正式发行包构建通过，Local Expect Test 22 项、设置页浏览器 Expect Test 8 项通过。AI 集成面板 1280px 和 390px 实测横向溢出均为 0。390px 整页的既有全局顶栏仍有 152px 溢出，检查定位到顶栏的主导航和操作区。 |

| 客户端读取文件 | 旧版 SHA-256 前缀 | 新版 SHA-256 前缀 |
| --- | --- | --- |
| `goal-planning/SKILL.md` | `489688aa931182af` | `daca7974c1210bce` |
| `goal-planning/references/planloom.md` | `069870017ccb54e3` | `64ae35f1f10ca687` |
| `goal-planning/references/multiple-goals.md` | 未随旧版发行 | `2af71b96923fa5aa` |

本次验收校验了安装、读取及只读连接。规划对话行为由用户人工验收。此前没有安装记录的废弃链接归属无法核实，安装器保留原项；普通目录和第三方链接保留原内容并报告冲突。

隔离证据保存在 `/tmp/planloom-delivery.mbK2C6ep/i02-evidence/`。两次发行版的源路径、完整摘要、注册入口与服务身份见 `initial.json`、`reinstall.json`。客户端原生 RPC、信任提示和普通目录冲突见 `codex-initial.jsonl`、`codex-reinstall.jsonl`、`codex-native-trust.log`、`ordinary-directory-conflict.json`。设置页截图和回归日志在同一目录。
