# 02: 隔离评估实例与真实 Codex 运行器

Status: ready-for-agent
Blocked by: 01

## What to build

验收人可以用一条命令在全新隔离实例上运行一个评估用例：分配独立的 `PLANLOOM_HOME`、规划空间、数据库、端口、访问令牌、日志、快照和工作目录，写入测试时钟，启动服务并核对服务身份，在独立工作目录用真实 `codex exec --json` 运行提示词，保存 JSONL 轨迹，经正式读取 API 生成确定性投影并与版本控制中的期望快照比较，结束后只清理该临时实例。本票只需空白世界（只有初始化默认数据），以 `MCP-directed-get_health` 跑通整条路径。

## 验收条件

- [ ] 每个用例的路径、端口、令牌互不相同。运行器核对 PID 与规划空间后才清理，无效隔离目录明确失败，真实用户的 Planloom 实例与 Codex 配置保持原样。
- [ ] Codex 临时注册测试 MCP 并传递测试 `PLANLOOM_HOME`，只为该 MCP 设置 `default_tools_approval_mode="approve"`，关闭 `codex exec` 的 stdin，按最小权限运行（只读用 `read-only`）。必要时使用测试 `HOME`/`CODEX_HOME`，认证走正常授权。实测用户级同名干扰，存在时记录缺口。
- [ ] 轨迹核实实际加载的 MCP（及工作目录中的 Skill），把 `skills/<name>/` 放进测试工作目录的 `.agents/skills/`，`local/evals/` 不引用 `skills/` 内容。
- [ ] 投影保留关键先后、所有写入尝试及结果、必要回答事实，按业务含义规范化 ID、时间与文本。期望快照变化需审阅，未实测项记 Unverified。
- [ ] 空白世界的 `MCP-directed-get_health` 通过，快照入库。
- [ ] 优先复用已验证的 Codex 原生能力，否则只写最小脚本，并在 Comments 记录选择依据。

## 验收追踪

- 用户故事 32。验收清单 J21、J22（克隆与独立凭据）、J26（临时审批、注册、隔离、认证）。
- [S4 spec](../spec.md) 实现决策「评估隔离与重置」「真实 Codex 运行」 · [评估种子与场景](../../planloom-clarify/issues/53-mcp-eval-seed-data.md) Q3、Q5、Q14 · [ADR 0013](../../../docs/adr/0013-test-business-clock.md) · [code-structure 第 6 节](../../../docs/engineering/code-structure.md)。
