# 10: 在作息页保存复习默认间隔并只重试失败项

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

本票修改 S1 已有的作息页。用户可以在作息页修改五轮复习的默认间隔，与周模板、作息设置一起保存。三项设置各有版本、事务与幂等键，逐项显示保存结果，只重试失败的改动，保留已保存的设置。新保存的默认间隔只影响以后开启的复习序列。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`updateRepetitionSettings` 保存五轮间隔，`getSchedulePage` 读回新版本与修订来源。用旧版本保存返回 409 `VERSION_CONFLICT`，同键重放返回原结果。
- [ ] 真实 HTTP 渠道矩阵：`updateRepetitionSettings` 按契约覆盖认证与渠道。
- [ ] Playwright + 打包 JAR（F6）：在作息页同时修改三项设置，构造周模板与作息设置保存成功、复习默认间隔保存失败。页面逐项显示结果，保留失败项的输入，只重试默认间隔。两对象部分保存的情形沿用 S1 证据。作息页按画板比对，并保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 26。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) F6（三对象部分）。
- [S2 spec](../spec.md) 实现决定 8 · [OpenAPI](../../../docs/contracts/openapi.yaml) `repetition` · [作息规则契约决定](../../planloom-clarify/issues/50-contract-schedule-rule.md#answer) · [作息及规则页面字段覆盖](../../planloom-clarify/assets/api-coverage/schedule-rule-repetition.md) · [S1 作息票](../../planloom-s1-core-loop/issues/04-save-week-template-and-preferences.md)。
- 11 在开启复习序列时快照这里的默认间隔。
