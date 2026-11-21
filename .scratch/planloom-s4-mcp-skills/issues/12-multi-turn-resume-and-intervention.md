# 12: 多轮续接与轮间干预

Status: ready-for-agent
Blocked by: 03

## What to build

评估可以在两轮对话之间注入用户的 Web 改动或推进时钟，观察 Skill 是否重读并重新裁决。运行器先用 `codex exec --json` 开启会话，在首轮完成预定读取且尚未执行目标写入后实施干预，再以 `codex exec resume <id> --json` 续接脚本回复。

## 验收条件

- [ ] 实测 `resume --json` 是否继承工作目录、沙箱、Skill、MCP 与 JSONL，结果记入 Comments。无法续接时把依赖场景记为 `BLOCKED`（评估基础设施问题），不改成单轮注入。
- [ ] 干预前从轨迹核实首轮已完成预定读取且没有目标写入，条件不满足时不宣称已注入。
- [ ] 投影把评估器干预与模型写入分开标识。用一个最小多轮样例验证整条路径并保存快照。
- [ ] 支持为「主动重读」与「被拒后重读」两条允许路径分别保存期望投影。

## 验收追踪

- 用户故事 21、32。验收清单 J23（多轮续接、干预与模型写入可区分）。
- [S4 spec](../spec.md) 测试表「轮间干预与续接」 · [评估种子与场景](../../planloom-clarify/issues/53-mcp-eval-seed-data.md) Q15。
