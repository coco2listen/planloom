# 01: 复现版本差异并在设置页显示安装源

**What to build:** 用户在设置页查看 AI 集成时，能看到安装和重新安装实际使用的本机正式发行包版本。用两份可区分的发行物重现「看到新文件但仍在使用旧版本」的情形，判断差异从哪个环节出现。见[规格](../spec.md)中的版本来源和诊断顺序。

**Blocked by:** None

**Status:** resolved

- [ ] 在隔离环境选取内容可区分的两个发行物，从构建输入、发行包、本机生效内容、项目链接和 MCP 注册，到客户端新会话的实际文件来源逐段比对。记录发行版本、客户端版本、关键文件或参考文件的摘要及首次偏离预期的位置。
- [x] 在设置页查看到将用于安装的发行版本，切换本机已安装发行包后再次检查，页面版本随实际安装源更新。工作树存在更新内容时，页面仍准确展示本机生效的发行版本。
- [x] 以版本控制中的 Expect Test 快照核对设置页显示及可重复的版本差异，记录原现场是否复现。只在证据足够时认定原现场根因。

## Answer

**已交付**。设置页 AI 集成显示「安装来源」，版本由 `GET /api/integrations` 及安装回执从应用目录当前生效的 `server.jar` 清单读取。正式安装器通过同一个 `current` 链接切换 JAR、共用安装器与 Skill。没有有效的发行版清单时，页面显示「无法确认」并可重新检查。项目状态检查独立于版本读取。

**版本差异实测**。在隔离 `HOME`、`CODEX_HOME`、`CLAUDE_CONFIG_DIR` 和两个实际发行包下，使用正式应用安装器切换版本，以各发行包的 Web 接口安装及重装同一个空项目。下表为 SHA-256 前 16 位。旧版构建输入由 `git show 3b9d1cca:<path>` 核对，新版由 I01 修改后的 `6bbef8af` 工作树打包。阶段行为由用户另行验收。

| 核对位置 | `0.0.1-local.3b9d1cca` | `0.0.1-local.i01` |
| --- | --- | --- |
| `goal-planning/SKILL.md` | `62dff2bdf3e7a122` | `489688aa931182af` |
| `goal-planning/references/planloom.md` | `712823d3581956f3` | `069870017ccb54e3` |
| 构建输入、发行包、生效目录、两个项目链接 | 各处都与旧版摘要一致 | 各处都与新版摘要一致 |
| MCP 注册 | 两个客户端注册到隔离应用的稳定 `local/dist/planloom-mcp.js` 路径 | 同一注册路径解析到新 `current`。入口摘要两版都为 `1d3da327675ac8f9` |
| 设置页 | 原发行包没有安装来源行 | Chromium 显示 `Planloom 0.0.1-local.i01`，读取和安装回执均返回 `0.0.1-local.i01` |

新版工作树和新版发行物均已存在时，应用仍激活旧发行包。重装返回 `ALREADY_INSTALLED`，项目链接和真实 Codex 的发现仍指向旧版。这次观察中，首次差异发生在预期的新文件与实际生效发行包之间。切换应用发行包后，项目链接通过稳定路径解析到新文件，两个客户端重装返回 `ALREADY_INSTALLED`，回读摘要为新版。原现场的新会话、客户端实际加载来源和点击重装时的版本未能取得，因此原报告的根因未认定。

**客户端证据部分通过**。Codex CLI `0.172.0` 的独立 `app-server` 进程经 `skills/list` 分别发现旧、新 `.program-*` 下的入口，读回摘要与发布物一致。`codex mcp list --json` 读取受信任项目的启用注册。Claude Code `2.1.325` 经 `claude mcp get planloom` 报告对应 `.mcp.json` 注册和 `Pending approval`。用 MCP SDK 沿这两个注册指向的同一 stdio 入口执行 `get_health`，返回 `service=planloom`、`status=UP` 及匹配的隔离服务 PID。Codex 未绑定会话的 `mcpServerStatus/list` 未返回服务。Claude Code 的 Skill 实际发现、真实客户端内的 MCP 调用及两个客户端在会话中实际读取 reference 仍待核实。探针未发起模型回合。

**回归**。版本控制中的 [Expect Test](../../../web/tests/integrations.spec.ts) 与[快照](../../../web/tests/expected/integration-release-source.json) 对比无发行源、重试后旧发行源、工作树更新、激活新发行源四个状态，并核对项目 reference 与安装回执。修复前只缺少显示与版本字段，参考文件已经随应用目录切换。原始探针、两版观测与截图位于本机 `/private/tmp/planloom-delivery.mbK2C6ep/i01-evidence/`，以 `release-probe.mjs`、`release-{old,old-reinstall,new}.json`、`codex-{old,old-reinstall,new}.jsonl` 和 `release-new-settings-1440.png` 复查。
