# 02: 隔离评估实例与真实 Codex 运行器

Status: resolved
Blocked by: 01

## What to build

验收人可以用一条命令在全新隔离实例上运行一个评估用例：分配独立的 `PLANLOOM_HOME`、规划空间、数据库、端口、访问令牌、日志、快照和工作目录，写入测试时钟，启动服务并核对服务身份，在独立工作目录用真实 `codex exec --json` 运行提示词，保存 JSONL 轨迹，经正式读取 API 生成确定性投影并与版本控制中的期望快照比较，结束后只清理该临时实例。本票只需空白世界（只有初始化默认数据），以 `MCP-directed-get_health` 跑通整条路径。

## 验收条件

- [x] 每个用例的路径、端口、令牌互不相同。运行器核对 PID 与规划空间后才清理，无效隔离目录明确失败，真实用户的 Planloom 实例与 Codex 配置保持原样。
- [x] Codex 临时注册测试 MCP 并传递测试 `PLANLOOM_HOME`，只为该 MCP 设置 `default_tools_approval_mode="approve"`，关闭 `codex exec` 的 stdin，按最小权限运行（只读用 `read-only`）。必要时使用测试 `HOME`/`CODEX_HOME`，认证走正常授权。实测用户级同名干扰，存在时记录缺口。
- [x] 轨迹核实实际加载的 MCP（及工作目录中的 Skill），把 `skills/<name>/` 放进测试工作目录的 `.agents/skills/`，`local/evals/` 不引用 `skills/` 内容。
- [x] 投影保留关键先后、所有写入尝试及结果、必要回答事实，按业务含义规范化 ID、时间与文本。期望快照变化需审阅，未实测项记 Unverified。
- [x] 空白世界的 `MCP-directed-get_health` 通过，快照入库。
- [x] 优先复用已验证的 Codex 原生能力，否则只写最小脚本，并在 Comments 记录选择依据。

## 验收追踪

- 用户故事 32。验收清单 J21、J22（克隆与独立凭据）、J26（临时审批、注册、隔离、认证）。
- [S4 spec](../spec.md) 实现决策「评估隔离与重置」「真实 Codex 运行」 · [评估种子与场景](../../planloom-clarify/issues/53-mcp-eval-seed-data.md) Q3、Q5、Q14 · [ADR 0013](../../../docs/adr/0013-test-business-clock.md) · [code-structure 第 6 节](../../../docs/engineering/code-structure.md)。

## Comments

### 自主决定与验收

- 复用 Codex 0.169.0 原生 `exec --json`、`exec resume --json`，通过最小 TypeScript 驱动启动 Java 25 隔离实例、按正式 Web API 初始化和读回。服务 PID 与正式规划空间路径均与本例一致。评估目录、凭据、端口和数据库按例分配，进程句柄仅属于本例，清理限定在随机创建的目录内。
- `HOME`、`CODEX_HOME`、`PLANLOOM_HOME` 均使用临时目录。认证文件以 `0600` 私有副本接入，stdin 关闭，工具审批仅为临时 Planloom MCP 覆盖。另在临时 `HOME/.codex` 写同名但无法启动的 MCP，实际调用仍命中显式 `CODEX_HOME` 的实例。
- Java 25 下运行 `node local/evals/run.ts MCP-directed-get_health` 通过。原始证据位于 `local/evals/.runs/MCP-directed-get_health-UK0bR5/`。进程 ID 投影为与正式 API 的 PID 匹配，保留工具参数、结果、模型最终回答。期望见 [健康评估快照](../../../local/evals/expected/MCP-directed-get_health.snap)。
- 工作目录只复制声明的 Skill 及其参考文件。13 号票验证从隔离目录真正读取 Skill；12 号票以原生 rollout 核对 Skill 注入与续接策略。01 号票覆盖无效隔离路径，写入全部尝试的投影见 04 和 07 号票。
