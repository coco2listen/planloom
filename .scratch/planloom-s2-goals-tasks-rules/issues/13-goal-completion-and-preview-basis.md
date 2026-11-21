# 13: 预览后确认目标完成，并拒绝过期预览

Status: ready-for-agent
Blocked by: 06, 12

## What to build

用户在 Web 预览目标完成的影响，确认后目标完成，也可以撤销完成。目标进度按有效归属的任务去重计算，排除已取消的对象；已有有效进度包含已归档的已完成任务。确认时复用 06 的 `previewBasis`：与预览无关的事实变化不阻断确认；相关事实变化、影响范围变化或直接写入对象版本变化时，拒绝过期预览。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR（D1）：取得 `previewGoalCompletion` 后，只修改列出的某个待办任务的预计耗时，`completeGoal` 确认成功。
- [ ] 真实 HTTP + 打包 JAR（D2–D4）：取得预览后，分别把列出的任务改为已完成或已取消、新增或删除一个受影响的关联、修改目标本身，`completeGoal` 均返回 409 `PREVIEW_OUTDATED`，后续读取证明目标未完成。只读预览不产生业务写入或修订。
- [ ] 真实 HTTP + 打包 JAR：`undoGoalCompletion` 读回目标恢复进行中。目标进度在任务共享、取消与归档的组合下按去重规则计算。
- [ ] 真实 HTTP 渠道矩阵：目标完成相关的 operation 只接受 Web 凭据。
- [ ] Playwright + 打包 JAR：在目标详情预览并确认完成；预览过期时提示重新预览，不提示完成成功。按画板比对。

## 验收追踪

- 用户故事 3（进度）、9（完成部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) D1–D4（涉及七类永久删除才能构造的情形交 S5）。
- [S2 spec](../spec.md) 实现决定 2、7、10 · [OpenAPI](../../../docs/contracts/openapi.yaml) `goal` · [目标任务契约决定](../../planloom-clarify/issues/49-contract-goal-task.md#answer)。
