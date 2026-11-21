# 18: 变更历史中的规则生效版本与待确认来源

Status: resolved
Blocked by: 17

## What to build

用户查看规则历史时，即使有较新的提议，也能找到当前生效的内容版本。只有实际生效的规则正文或适用范围变更才标为 `CURRENT`，提议不改变生效版本；恢复规则并重新指定范围后，`CURRENT` 随之移动。历史条目显示待确认变更的来源，用户可以分清哪些操作实际改变了对象，哪些只是提议，以及提议的确认、失效结果。目标归属更正和规则恢复按真实来源呈现。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：规则历史中最新条目为提议时，`CURRENT` 仍指向生效版本。确认提议后 `CURRENT` 移动。恢复规则并重新指定范围后 `CURRENT` 变化。覆盖 S2 准备的 `GOAL_SCOPE_EMPTIED` 恢复路径的历史标签。
- [x] 真实 HTTP + 打包 JAR：目标和规则的待确认变更在 `PENDING`、`APPLIED`、`INVALIDATED` 下的历史来源，以及确认操作与提议合并为同一条目时的去重。
- [x] Playwright + 打包 JAR：规则页的历史中可以找到当前生效版本并看到来源。按 OpenPencil 画板比对。
- [x] 设计与 API 对账记录在 `api-coverage/s3-18-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 22（待确认来源）、23。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G1 第 5 项（规则历史，S2、S3 → S5）、G2（恢复规则后 `CURRENT` 变化、最新提议不改变 `CURRENT`）。
- [S3 spec](../spec.md) 实现决策「变更历史」「跨片交付」 · [S2 验收对账](../../planloom-s2-goals-tasks-rules/verification.md) G1、G2。


## Comments

- **Verified** · 在票 17 的打包 JAR 上运行新增回归用例，缺少 `CURRENT` 和 `SUPERSEDED`，与预期不符。票 18 使用 JDK 25 构建 Web，再执行后端 `clean verify` 和 `package`。后端 33/33 通过，Spotless 和 p3c 通过。在打包 JAR 上普通 Playwright 16/16 通过。
- **Verified** · 真实 HTTP 覆盖最新的提议在首屏和生效版本在下一页，确认后范围版本变成 `CURRENT`，原正文成为 `SUPERSEDED`，停用和直接恢复不移动版本。另用 S2 的隔离 SQLite 夹具准备 `GOAL_SCOPE_EMPTIED`，经业务 HTTP 补齐范围并恢复，范围修订成为 `CURRENT`，页面显示「目标范围已清空」。实际永久删除触发清空的流程交 S5。见 `rule-history-content.json`、`rule-history-sources.json`。
- **Verified** · 真实 HTTP 读取规则、目标的 `PENDING`、`APPLIED`、`INVALIDATED`。提议保留 MCP 来源，确认执行保留 Web 来源及 `viaPendingChange`。确认 operation 的字段修订、操作日志和来自提议的关联聚合为一个条目。规则和目标的 Web、MCP 返回匹配，目标近期记录与分页前两条匹配。见 `rule-history-content.json`、`rule-history-sources.json`。
- **Verified** · Chromium 在规则页显示当前生效范围和更晚的已拒绝提议，关闭后修改正文并重开时显示最新生效版本。1440×900、1366×768 下页面与浮层横向溢出均为 0。参照 OpenPencil 画板 0:8757、0:9087、0:10966、0:11348 调整了右侧面板的位置、裁切与状态层次。见 `rule-history-browser.json` 和 [设计与契约对账](../../planloom-clarify/assets/api-coverage/s3-18-rule-history.md)。
- **自主决定** · 依据 S3 裁定 Q18 和 OpenAPI，只有前后值不同的真实正文或范围修订参与版本排序，创建实际规则时产生正文和范围修订，参与版本排序。原始创建提议、其他提议和纯状态写入均无内容版本标签。按完整历史的时间和 operation ID 判断 `CURRENT`，分页不影响结果。依据 Q12 与契约，原提议和实际执行各保留其 operation 和渠道，执行关联并入该 operation 的唯一条目。提议缺少类型化字段修订块时呈现其实际来源与状态，MCP 缺少客户端名称时使用通用渠道标签。范围因 S2 清空时以持久化的规则禁用原因为准，显示「目标范围已清空」。契约与画板均未修改。
- **Failed，视觉放行** · Chromium 严格开关下 2 个 HTTP 用例通过，1 个正式视觉用例超过 7,000 像素门槛。1440×900 差异 **44,879** 像素，1366×768 差异 **45,078** 像素。已按画板调整宽度、对齐、当前版本高亮以及日期和状态层次。持续差异来自画板底页和面板首屏的样式与留白，画板还展示契约未提供的提议字段块和客户端名称。按本轮授权自主放行，严格验收保持未勾选，后续由 [18 视觉修复票](../visual-follow-ups/18-rule-history.md) 处理。
- **Verified（19 复核）** · 票 51 Q18 要求已执行的规则创建参与内容版本。复核 `rule-history-content.json`，实际创建为 `CURRENT`，原始创建提议无内容标签。本次修正文案，行为和快照保持原验证结果。
