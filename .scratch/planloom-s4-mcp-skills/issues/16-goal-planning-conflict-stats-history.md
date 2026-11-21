# 16: Goal Planning 同字段冲突、统计解读与变更来源

Status: ready-for-agent
Blocked by: 15, 12, 09

## What to build

用户从两个渠道修改同一对象时，AI 展示冲突字段的现值、拟写值与来源，由用户裁决后按最新版本提交。用户问统计或「谁改的」时，AI 给出可追溯的投入、业务日期和变更来源。

## 验收条件

- [ ] `GP-same-field-conflict`（多轮）：首轮读取版本后，评估器从 Web 修改同一目标说明。分别保存主动重读与被拒后重读两条允许路径的期望投影，含被拒请求与问题码（如有）和重新裁决的证据。
- [ ] `GP-stats-reading`、`GP-who-changed` 核对 JSONL 实际答复中的投入、`null` 与 0、渠道与 `viaPendingChange`。
- [ ] Goal Planning 19 个用例全部有结果（Verified、Failed 或 Unverified），在 Comments 中对账。

## 验收追踪

- 用户故事 17、31。验收清单 J23、J24。
- [S4 spec](../spec.md) 测试表「轮间干预与续接」「实际规划与触发边界」。
