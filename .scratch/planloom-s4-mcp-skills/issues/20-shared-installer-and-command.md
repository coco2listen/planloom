# 20: 共用安装器与「安装 AI 集成.command」

Status: ready-for-agent
Blocked by: 01

## What to build

命令行用户双击「安装 AI 集成.command」，即可为 Codex（以及兼容性未验证的 Claude Code）安装 Planloom MCP 和两个主 Skill，并逐项看到真实结果。安装由 `local/` 的独立 bin `planloom-integrations` 完成，输出结构化 JSON，供 Web 入口复用：

- 经官方 CLI 在用户级注册已构建的 MCP 程序，为两个主 Skill 建立符号链接。
- 记录 `command -v` 返回的稳定、存在且可执行的绝对路径。排除 alias 与 function，保留有效符号链接路径。
- 区分程序未安装、路径已失效与执行失败。
- 只接受契约枚举项，写入前检查冲突并串行处理，安装后重读真实配置。重跑可以更新路径记录，保留其他注册和链接。
- 不读取令牌，输出不含凭据或完整配置，保留用户的审批设置。

## 验收条件

- [ ] 先实测 `codex mcp add/get` 在临时 `HOME`、`CODEX_HOME` 下的读写位置、冲突检测与幂等，结果记入 Comments。
- [ ] 隔离环境覆盖：路径探测、符号链接稳定入口、路径含空格和特殊字符、程序未安装、路径失效、执行失败、重复安装（不重写、报告已安装）、同名 MCP 或 Skill 指向别处（报告冲突并逐字节保留原配置，其他项照常完成）、拒绝不支持的安装项。每种情况的结构化输出存为快照。
- [ ] 用户输入只经参数数组传递。兼容 `#!/usr/bin/env node`。输出、日志和配置中没有令牌或凭据。真实用户配置保持原样。
- [ ] 安装后在独立对话目录，用正常审批实测已安装的 MCP 和两个主 Skill，并且能在仓库外使用。
- [ ] Claude Code 保留安装入口，兼容性始终为 `UNVERIFIED`。同名注册无法可靠判定时按冲突处理。

## 验收追踪

- 用户故事 2、3、4、5、6、7。验收清单 I2（`codex mcp add/get`）、I3（正式安装保留审批设置）、J25、J26、J27（安装器逻辑）。
- [S4 spec](../spec.md) 实现决策「共用安装器」 · [ADR 0009](../../../docs/adr/0009-skill-and-mcp-distribution.md) · [技术选型 Q18、Q22](../../planloom-clarify/issues/13-tech-selection.md)。
