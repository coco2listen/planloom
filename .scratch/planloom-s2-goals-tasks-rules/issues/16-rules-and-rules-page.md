# 16: 经 MCP 建立规则并在规则页维护

Status: ready-for-agent
Blocked by: 05

## What to build

规划客户端经 MCP 创建规则：带业务日期区间的临时规则直接生效；无区间的长期规则只创建 `RULE_CREATE` 待确认变更，用户在 Web 确认后才建立。按日期规划时，只读取当日实际生效的规则：按含首尾的业务日期区间与目标交集匹配，同一规则只返回一次。用户和规划客户端可以普通修改规则正文；适用范围变化、停用与恢复走预览与重大操作。目标范围清空的规则保持停用，恢复时必须重新选择至少一个目标。规则页把新规则的待确认变更显示在列表上方，并分组显示长期、临时与暂不适用的规则。规则的有效性与显示计数由后端计算。

## 验收条件

- [x] 真实 HTTP + 打包 JAR（D9）：MCP `createRule` 不带区间时返回 202，确认前 `listRules?date=` 不返回该规则，但 `pendingRuleChangeCount` 计入；Web 确认后读回新规则及真实目标 ID。带区间时返回 201。Web 凭据调用 `createRule` 返回 403 `CHANNEL_FORBIDDEN`。
- [x] 真实 HTTP + 打包 JAR：`listRules` 覆盖区间首尾日期、目标交集、多目标匹配只返回一次，以及已过期与已停用规则的排除。`updateRuleText` 读回新正文与修订。`previewRuleScopeChange` 和 `changeRuleScope`、`previewRuleDisable` 和 `disableRule`、`previewRuleEnable` 和 `enableRule` 在 Web 直接执行，在 MCP 生成待确认变更。范围清空后规则为 `DISABLED`，原因为 `GOAL_SCOPE_EMPTIED`；不重新选择目标就恢复返回 422 `RULE_SCOPE_INVALID`。
- [x] 真实 HTTP + 打包 JAR（G2 的 S2 部分）：恢复规则并重新指定范围后，`CURRENT` 指向新的生效版本；最新条目为提议时，`CURRENT` 仍指向生效版本。跨片历史读回交 S3。
- [x] 真实 HTTP 渠道矩阵：本票新增的各 operation 按契约覆盖认证与渠道。
- [ ] Playwright + 打包 JAR：规则页在列表上方显示待确认的新规则，确认后归入相应分组；导航计数随之变化。编辑正文、预览范围变化、停用与恢复时重新选择目标。规则页按画板比对，两个视口各保存横向溢出 `0` 的快照。

## 验收追踪

- 用户故事 30、31、32、34（规则计数）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) D9（真实 Codex 只用已生效规则交 S4）、G2（规则 `CURRENT` 两项）。
- [S2 spec](../spec.md) 实现决定 9 · [OpenAPI](../../../docs/contracts/openapi.yaml) `rule` · [作息规则契约决定](../../planloom-clarify/issues/50-contract-schedule-rule.md#answer) · [作息及规则页面字段覆盖](../../planloom-clarify/assets/api-coverage/schedule-rule-repetition.md)。
- 17 在规则页加入决策分组。

## Comments

- 目标永久删除触发的 `GOAL_SCOPE_EMPTIED` 属于 S5。规则范围表单可明确选择全局适用。恢复验收在打包 JAR 的隔离 SQLite 库中准备合法的已清空规则后，从正式 HTTP 与 Web 恢复，未选择目标返回 `422 RULE_SCOPE_INVALID`。
- 预览属于 Web 专属。正式范围、停用和恢复操作在 Web 预览后执行，在 MCP 返回 202 提议。无日期列表展示供审核的提议，带日期规划响应只返回实际生效规则。
- S2 通过 SQLite 实际 `body` / `scope` 修订与规划当前版本验证 G2 的写入前提。重新指定目标的恢复产生新的 `scope` 修订，随后的提议不会产生生效内容修订。历史接口的 `CURRENT` 标签与历史浮层按契约归 S3。
- [画板与 API 实施覆盖](../../planloom-clarify/assets/api-coverage/rule-s2-implementation.md)。
- 打包 JAR 的 Playwright 验证新长期规则就地确认、导航计数、正文编辑与 Esc 焦点、表单预览调整范围、停用、重选目标恢复及失效确认。默认双视口横向溢出快照均为 `0`。严格画板比较采用 S1 相同的正文区域和 7,000 像素门槛，1440×900 为 9,092，1366×768 为 8,224，均未通过。卡片位置与画板对齐，剩余差异主要落在字体栅格和局部文本；保留严格预期和验收项。
- 规则与决策合并后复核了画板中的行高、按钮圆角与适用范围分隔线，并对齐规则区样式。打包 JAR 的规则 HTTP、浏览器交互和决策回归通过，规则区的严格像素计数仍为 9,092 和 8,224。OpenPencil 参考 PNG 在 2 倍画布绘制后缩小到目标尺寸。用同一打包页面额外采集 DPR 2 截图并缩回原尺寸，在原比较区域测得 1,714 和 1,682，表明残余差异主要来自渲染采样。此诊断沿用相同画板与数据，正式 Playwright 验收继续按约定以 DPR 1 执行。
