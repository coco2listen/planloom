# 09: 预览并安排日界或业务时区变更

Status: ready-for-agent
Blocked by: 07

## What to build

用户在设置的「业务日期」查看当前与待生效配置、历史和实际业务日区间。修改日界或业务时区时，先查看安全生效日期、延后或阻断的实际原因、过渡日长短和作息例外影响，再确认提交。已有计划和执行始终保留原业务日期。

## 验收条件

- [ ] MockMvc、正式 Flyway 与真实 SQLite：分别预览只改时区、日界提前、日界推后和跨 DST 的配置切换。记录过渡日实际长度及配置衔接。使用 03 的日期口径读回当前、下一业务日期及配置历史，历史已固化日期保留实际起止且区间连续无重叠。新写入仅接受整点，时区请求使用 `zoneId`。
- [ ] MockMvc 与真实 SQLite：有周模板和未来作息例外时预览配置，比较旧值、新值、预定生效日期、过渡日起止及例外逐项结果。覆盖首末段无效、内部缺口、重叠、单时段全天锚定和 DST 本地时刻解析。预览返回 `applicable: false` 时列出实际原因且提交被拒，相关配置、修订与例外原始值保持。可用预览与确认之间的影响计算一致，生效后按新配置重新读取并解析例外，历史不重写。
- [ ] MockMvc 与真实 SQLite：先配置下一业务日期有效作息，在该日尚未固化时取得可用的变更预览。保持业务时钟同一时刻，通过 07 的 `replaceDraft` 写入该日草稿，固化该业务日。重读预览可观察到延后以及具体 `BUSINESS_DAY_FIXED` 依据。用原 `previewBasis` 确认返回 409 `PREVIEW_OUTDATED`，读取无新增配置；用当前预览可按新依据确认。对只读取未来日期的对照路径观察原预览仍可用。
- [ ] MockMvc 与真实 SQLite：已有一项尚未生效时，新的预览返回 `applicable: false` 和 `SCHEDULED_CHANGE_EXISTS`，实际提交返回 409 `BUSINESS_DAY_CHANGE_SCHEDULED`，保持已安排配置。成功提交产生不可变的新配置及待生效状态，过渡日前继续用旧配置，达到实际生效时间才切换。重复合法同键写入不追加配置。配置历史可读，该次写入不进入变更历史的来源范围。
- [ ] 真实 HTTP：Web 与有效 MCP Bearer 均可读配置和实际日期区间，MCP 响应无本地路径和 Web 专属变更动作。MCP 调用预览或更新收到 403，合法 Web 按冻结契约携带 CSRF 及适用的幂等键。
- [ ] 打包 JAR 与 Playwright Chromium：进入设置默认「业务日期」，用键盘在左侧选择分类后移焦到内容，从预览弹窗看旧值、新值、延后／阻断原因和作息例外，确认过期时可重新预览。两视口分别记录栏位、短侧栏吸顶和横向溢出 `0`，以匹配数据的定稿画板校验已交付部分。

## 验收追踪

- [S1 实现 spec](../spec.md) · [验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G6（日界设置）、H1⑤⑥、J1、J11–J12、J14、J17–J18。
- [业务日期 ADR](../../../docs/adr/0001-business-day-boundary.md) · [冻结契约](../../../docs/contracts/openapi.yaml) · [初始化与设置契约决定](../../planloom-clarify/issues/52-contract-setup-settings.md) · [页面布局与滚动](../../../docs/design/frontend/page-layout.md)。
- 作息例外能力经 07 的前置 05 提供。S3 用历史查询复核本次配置写入没有变更历史条目，并联验跨业务日读数。S5 只在配置实际生效时联验快照窗口更新。
