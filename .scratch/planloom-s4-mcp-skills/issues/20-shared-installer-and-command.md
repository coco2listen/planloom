# 20: 共用安装器与「安装 AI 集成.command」

Status: resolved
Blocked by: 01

## What to build

命令行用户双击「安装 AI 集成.command」，即可为 Codex（以及兼容性未验证的 Claude Code）安装 Planloom MCP 和两个主 Skill，并逐项看到真实结果。安装由 `local/` 的独立 bin `planloom-integrations` 完成，输出结构化 JSON，供 Web 入口复用：

- 经官方 CLI 在用户级注册已构建的 MCP 程序，为两个主 Skill 建立符号链接。
- 记录 `command -v` 返回的稳定、存在且可执行的绝对路径。排除 alias 与 function，保留有效符号链接路径。
- 区分程序未安装、路径已失效与执行失败。
- 只接受契约枚举项，写入前检查冲突并串行处理，安装后重读真实配置。重跑可以更新路径记录，保留其他注册和链接。
- 不读取令牌，输出不含凭据或完整配置，保留用户的审批设置。

## 验收条件

- [x] 先实测 `codex mcp add/get` 在临时 `HOME`、`CODEX_HOME` 下的读写位置、冲突检测与幂等，结果记入 Comments。
- [x] 隔离环境覆盖：路径探测、符号链接稳定入口、路径含空格和特殊字符、程序未安装、路径失效、执行失败、重复安装（不重写、报告已安装）、同名 MCP 或 Skill 指向别处（报告冲突并逐字节保留原配置，其他项照常完成）、拒绝不支持的安装项。每种情况的结构化输出存为快照。
- [x] 用户输入只经参数数组传递。兼容 `#!/usr/bin/env node`。输出、日志和配置中没有令牌或凭据。真实用户配置保持原样。
- [x] 安装后在独立对话目录，用正常审批实测已安装的 MCP 和两个主 Skill，并且能在仓库外使用。
- [x] Claude Code 保留安装入口，兼容性始终为 `UNVERIFIED`。同名注册无法可靠判定时按冲突处理。

## 验收追踪

- 用户故事 2、3、4、5、6、7。验收清单 I2（`codex mcp add/get`）、I3（正式安装保留审批设置）、J25、J26、J27（安装器逻辑）。
- [S4 spec](../spec.md) 实现决策「共用安装器」 · [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md) · [技术选型 Q18、Q22](../../planloom-clarify/issues/13-tech-selection.md)。


## Comments

### 2026-11-21 实现与验收

- 先用 Codex CLI 0.169.0 在相互独立的临时 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 验证官方 CLI。显式设置 `CODEX_HOME` 时，首次 `get --json planloom` 在 stderr 返回 `Error: No MCP server named 'planloom' found.`，退出码为 1。注册写入 `$CODEX_HOME/config.toml`，临时 `$HOME/.codex` 未产生配置。包含空格、分号和美元符号的路径参数能原样读回。重复执行同参数 `add` 的文件字节相同，但 `add` 对已有同名项且参数不同时会覆盖配置。安装器据此先读后写，并在相同配置时跳过 `add`。
- 终端入口只保存 `command -v` 返回且通过可执行文件检查的绝对路径。用 zsh 验证 alias 的返回为定义文本，function 的返回为函数名，均不符合绝对路径检查。记录写入 `integration-programs.json`，发现新的有效入口时原子更新。Web 调用 `planloom-integrations status` 或 `install <client> <kind> …`，只接收契约枚举。Node 目录置于子进程显式 `PATH` 的第一项，用于 `#!/usr/bin/env node`。安装使用独立 SQLite 写锁串行处理命令和 Web 发起的写入，安装器进程退出即自动释放锁。
- `npm run test --workspace @planloom/local` 通过 7 个测试，其中安装器 6 个。安装、幂等与两类冲突使用真实 Codex CLI，测试配置中的原有审批与沙箱设置、冲突配置字节及重跑时的文件修改时间均有快照。Skill 冲突同时核对既有链接仍指向原目录，另一 Skill 和 MCP 正常安装。执行失败使用只在隔离目录生成的 Node 客户端替身，stdout、stderr 和结果快照均无合成凭据。未记录、路径失效、含空格及特殊字符的稳定符号链接入口、不支持及重复请求也有快照。
- 在仓库外的独立目录实际调用 `安装 AI 集成.command`，从隔离应用目录注册构建产物和两个 Skill。启动打包的 Planloom JAR 后，使用同一隔离注册并分别运行两次 `codex --ask-for-approval on-request exec --json --sandbox read-only`。认证文件副本限临时 Codex 目录，权限为 `0600`。未设置 MCP 自动批准覆盖。两份原生会话 JSONL 各有对应 Skill 的 `<skill>` 注入。公开 JSONL 均记录首个 Planloom 调用 `planloom/get_health` 完成，返回 `UP`、`initialized: false`，PID 与直接读取 JAR 的结果相同。两次会话均以 `turn.completed` 结束，引导到 `/setup`，没有业务写入。两次使用前后的临时 Codex 配置逐字节一致。
- 所有安装、配置变更及 Codex 对话都使用临时目录。会话验收使用的 PATH 也发现了实际 Claude Code，安装器只在隔离目录查询和处理其条目，验收没有使用 Claude Code 会话。Claude Code 始终报告 `UNVERIFIED`，同名记录的文本输出无法证明参数边界或用户范围时保守报告冲突。Finder 双击后的实际 PATH 和 launchd 运行的正式安装版留在 S5 联验。

- 自主决定采用官方客户端可重复读回的配置判定和进程级安装锁。安装入口和 Web 共用同一上游配置语义，Claude Code 的兼容性仅作未验证标记。

### 2026-11-21 · 复审修复

- Codex 0.169.0 的 `mcp add` 会沿现有 `config.toml` 符号链接写入。共用安装器保留应用目录锁以保护路径记录，并按客户端实际配置文件路径加跨进程 SQLite 锁，覆盖读、写和读回。用两个隔离的 `PLANLOOM_HOME` 和 `HOME` 通过目录及文件符号链接共享配置。首个请求在官方 CLI 写入前受控暂停，第二个返回 `INSTALLER_BUSY`，首个成功。重跑第二个报告冲突，配置逐字节一致，官方 `mcp get` 读回首个应用的入口和隔离目录。
- 安装继续完全由官方 CLI 注册。此锁协调使用新版共用安装器的进程。独立运行的官方 CLI 和其他配置编辑器不参与锁，官方 `mcp add` 也没有按预期旧值写入的接口，因而这些外部写入仍可发生在安装器检查与写入之间。
- 真实 Codex 读回 `enabled: false` 时，状态为 `UNKNOWN`，安装返回 `FAILED / VERIFICATION_FAILED` 并指引用户在 Codex 中启用后检查。原配置保留。已注册时删除 Node 链接或 MCP 入口分别得到 `PATH_INVALID`，状态均不再显示已安装。
- 在隔离配置使用 Claude Code 2.1.323，官方 CLI 成功添加一个含空格路径的注册，但文本 `Args` 无法证实参数边界。本次安装返回 `UNCONFIRMED`。重跑按已有同名条目报告冲突，原注册及 `UNVERIFIED` 保留。这里只验证安装器的安全结果与保留行为。
- 正常审批安装主链的入口例外已写入 [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md)。原安装联验证据仍见 [22 号票](22-verify-s4-and-reconcile.md)，常规评估仍用 `codex exec --json`。
- `npm run -w @planloom/local test` 通过全部 14 项。新增四项通过正式安装器命令及隔离真实 CLI 验证，测试快照记录可观察的安装结果和配置保留情况。
