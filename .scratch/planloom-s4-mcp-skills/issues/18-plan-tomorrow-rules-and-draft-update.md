# 18: Plan Tomorrow 规则裁决与草稿更新冲突

Status: ready-for-agent
Blocked by: 17, 12

## What to build

规则冲突时，AI 展示各项约束对安排的影响，交用户裁决。待确认的新规则不参与排程。更新已有草稿时，按稳定计划项 ID 列出新增、删除、移动、修改，指出可能覆盖的用户 Web 改动并取得裁决，再提交完整草稿及草稿 ID 与版本。遇到 `DRAFT_CHANGED`、日期变化或排程冲突后，重新读取并重新裁决。

## 验收条件

- [ ] 真实 Codex 运行 `PT-overwrite-arbitration`（多轮）、`PT-rule-conflict`、`PT-pending-rule-create`、`PT-scheduling-conflict-reject`（运行中改作息时段）、`PT-version-conflict`（运行中改同一计划项）。
- [ ] 覆盖用户改动之前，回答中列出差异并取得裁决。待确认规则没有影响安排。冲突场景分别保存主动重读与被拒后重读的期望投影，含被拒请求和问题码。
- [ ] 本票涉及的负向用例全部运行。

## 验收追踪

- 用户故事 21、26。验收清单 D9（真实 Codex 只使用已生效规则）、J23、J24。
- [S4 spec](../spec.md) 实现决策「Plan Tomorrow」、测试表「轮间干预与续接」。
