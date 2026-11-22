# 15: 项目级 AI 集成安装

Status: ready-for-agent
Blocked by: 01

## What to build

用户在设置的「AI 集成」区输入一个目录的绝对路径，服务端校验通过后，点「一键安装全部」把 Planloom 的 MCP 和 Skill 安装到这个目录。它们只在该目录生效，用户级 AI 客户端配置保持不变。产品只记录一个安装目录。换目录就重新安装，旧目录中的文件保留，并提示用户自行处理。`安装 AI 集成.command` 改为先询问目录（默认使用已记录的目录），再调用同一安装器。

规则以 [ADR 0009 的 2026-11-21 项目级安装修订](../../../docs/adr/0009-skill-and-mcp-distribution.md)为准：

- **Codex**：MCP 由安装器直接读写 `<目录>/.codex/config.toml`，只增改 `mcp_servers.planloom` 一个表，用原子替换写入（Codex 0.169.0 的 `codex mcp add` 没有项目级选项）。Skill 链接到 `<目录>/.agents/skills/<name>`。
- **Claude Code**：MCP 用 `claude mcp add --scope project` 写入 `<目录>/.mcp.json`，Skill 链接到 `<目录>/.claude/skills/<name>`。兼容性保持 `UNVERIFIED`。
- **目录信任**：产品不写用户级配置。状态区分「已写入，目录尚未受信任」与「已安装」，页面提示用户在该目录首次打开 Codex 时选择信任。
- **路径校验**：必须是绝对路径，且是已存在、可写的目录，以 `realpath` 后的实际位置为准；不能是应用目录、规划空间或系统目录。路径只经参数数组传递。
- **保持不变的约束**：S4 的冲突不覆盖、串行锁、写后重读、不输出令牌。
- **设计依据**：用户已决定不修改 `planloom.fig`，AI 集成卡在现有组件和页面布局规则内增加目录输入、校验结果和状态说明。

## 验收条件

- [ ] 实现前先更新契约 `getIntegrationStatus`、`installIntegrations`（增加目录参数及相应问题码），并在 `api-coverage` 中记录本次以 ADR 修订代替画板作为依据。
- [ ] 先在隔离的 `HOME`、`CODEX_HOME` 中实测 Codex 0.169.0：是否从 `<目录>/.agents/skills` 加载项目级 Skill，以及 Skill 加载是否依赖目录信任。需要真实 Codex 会话时，每轮一次会话、只发一条用户消息。最多三轮：得出结论就停；没得出结论就查明原因再跑下一轮；第三轮仍无结论就记为 Unverified，并在报告中写明问题所在。结果记入 Comments 和 ADR 0009 的 Unverified 列表。
- [ ] 隔离环境中，以共用安装器的结构化输出快照覆盖以下情况：路径校验的各种拒绝原因（相对路径、不存在、不可写、符号链接解析后落入禁止位置、含空格和特殊字符的合法路径）、首次安装、重复安装幂等、项目内已有其他 TOML 内容时逐字节保留、同名 `planloom` 条目或 Skill 指向别处时报告冲突且不覆盖、未受信任与已受信任两种状态、换目录后旧目录文件保留。
- [ ] 用户级 `config.toml` 和 `~/.agents/skills` 在整个测试过程中逐字节不变。
- [ ] `安装 AI 集成.command` 的目录询问和默认值有命令输出快照。
- [ ] Web：目录输入、校验失败、安装结果、未受信任提示，在 Playwright 中有页面快照，双视口溢出为 `0`。视觉基线审阅实际截图后接受。
- [ ] 删除或改写与用户级安装相关的旧测试和期望，并在 Comments 中逐项说明。S4 中用户级安装的验收结论在 S5 对账中标为已被本修订取代。

## 验收追踪

- 用户故事 24、25、27。
- [S5 spec](../spec.md)「项目级 AI 集成安装」 · [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md) · [S4 20 号票](../../planloom-s4-mcp-skills/issues/20-shared-installer-and-command.md) · [S4 21 号票](../../planloom-s4-mcp-skills/issues/21-web-ai-integration.md)。
