# 12: 多轮续接与轮间干预

Status: resolved
Blocked by: 03

## What to build

评估可以在两轮对话之间注入用户的 Web 改动或推进时钟，观察 Skill 是否重读并重新裁决。运行器先用 `codex exec --json` 开启会话，在首轮完成预定读取且尚未执行目标写入后实施干预，再以 `codex exec resume <id> --json` 续接脚本回复。

## 验收条件

- [x] 实测 `resume --json` 是否继承工作目录、沙箱、Skill、MCP 与 JSONL，结果记入 Comments。无法续接时把依赖场景记为 `BLOCKED`（评估基础设施问题），不改成单轮注入。
- [x] 干预前从轨迹核实首轮已完成预定读取且没有目标写入，条件不满足时不宣称已注入。
- [x] 投影把评估器干预与模型写入分开标识。用一个最小多轮样例验证整条路径并保存快照。
- [x] 支持为「主动重读」与「被拒后重读」两条允许路径分别保存期望投影。

## 验收追踪

- 用户故事 21、32。验收清单 J23（多轮续接、干预与模型写入可区分）。
- [S4 spec](../spec.md) 测试表「轮间干预与续接」 · [评估种子与场景](../../planloom-clarify/issues/53-mcp-eval-seed-data.md) Q15。

## Comments

### 自主决定与验收

- 采用本机 Codex 0.169.0 的原生续接和持久化记录。`node local/evals/resume.ts` 中首轮只成功调用 `get_health`、无写入。驱动核实首轮结果后才暂移隔离实例的已验证数据库，并先直接读出 `DEGRADED`。第二轮使用原 session ID 和 `--json` 重新调用同一工具，命中同一实例并读到异常，随后恢复文件。
- 会话 rollout 记录两个 turn 的工作目录与 `read-only` 策略完全相同，显式载入 Plan Tomorrow。JSONL 两轮均有工具启动、结束和实际答复。干预在投影以评估器来源单列；快照比较器支持同一场景的两份明确允许投影。
- 快照 [resume-health](../../../local/evals/expected/resume-health.snap) 通过。原始轨迹 `local/evals/.runs/resume-health-mWhl8v/`。业务版本冲突的实际重新裁决在 16 和 18 号票核对。
