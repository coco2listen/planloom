# 契约冻结覆盖验收总表

[契约对账与冻结](../../issues/20-contract-freeze.md) 第二轮 Q11 的冻结总表，对象为 `docs/contracts/openapi.yaml` 冻结版本（`info.version: 1.0.0`，tag `contract-v1.0.0`）。字段级与交互级对账在五张模块表中完成，本表只汇总，不重复各行内容。[初步覆盖对照](initial-coverage.md) 已被取代。

**覆盖状态的含义**：只表示 API 契约覆盖。「已覆盖；设计缺口 Gn」表示契约已提供对应 operation 与 DTO/VO，但画板缺少入口或画错；画板的修正、补画与用户验收由 [设计缺口补画](../../issues/54-design-gap-fill.md) 跟踪，不表示画板已验收。

## 画板与模块表

`planloom.fig` 共 246 张页面画板，另有 Components 页 1 张（2026-11-19 用 OpenPencil 读取）。各页张数与模块表标题一致。

| 页面 | 画板数 | 模块表 |
|---|---|---|
| day-plan | 34 | [dayplan-execution-dayreview.md](dayplan-execution-dayreview.md) |
| day-draft | 23 | 同上 |
| day-review | 23 | 同上 |
| day-versions | 8 | 同上 |
| goal-detail | 22 | [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md)；变更历史见 [stats-audit.md](stats-audit.md)；永久删除结果见 [setup-settings-snapshot-integration.md](setup-settings-snapshot-integration.md) |
| task-detail | 21 | 同上；复习序列见 [schedule-rule-repetition.md](schedule-rule-repetition.md) |
| task-list | 22 | [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md) |
| goal-list | 18 | 同上 |
| schedule | 19 | [schedule-rule-repetition.md](schedule-rule-repetition.md) |
| rules | 16 | 规则区见 [schedule-rule-repetition.md](schedule-rule-repetition.md)，决策区见 [goal-task-pendingchange-decision.md](goal-task-pendingchange-decision.md)，变更历史见 [stats-audit.md](stats-audit.md) |
| stats | 12 | [stats-audit.md](stats-audit.md) |
| settings | 15 | [setup-settings-snapshot-integration.md](setup-settings-snapshot-integration.md) |
| setup | 9 | 同上 |
| snapshot | 4 | 同上 |
| Components | 1 | 带数据的组件已逐个导出文字核对：`Shell/TopBar`、`Nav/Item` 的徽标口径为设计缺口 G11、G36；`Status/Connection` 缺「尚未初始化」为 G26；`Status/Save`、`Toast/Action`、`History/Item`、`Timer/Button`、`Change/Value` 由已有 operation 或前端状态覆盖 |

各模块表的覆盖状态计数（表行粒度为 UI 元素或交互，不是画板）：

| 模块表 | 已覆盖 | 已覆盖；设计缺口 | 不需要接口 | 其他 |
|---|---|---|---|---|
| dayplan、execution、dayreview | 66 | 3 | 4 | 0 |
| goal、task、pendingchange、decision | 36 | 9 | 1 | 0 |
| schedule、rule、repetition | 27 | 2 | 2 | 0 |
| stats、audit | 16 | 5 | 2 | 0 |
| setup、settings、snapshot、integration | 32 | 8 | 1 | 0 |

设计缺口共 36 项（G1–G36），全部在 [设计缺口补画](../../issues/54-design-gap-fill.md) 中逐项追溯与验收；其中 G34–G36 来自本 ticket 第二轮（快捷反馈附加信息、目标取消归档、规则徽标口径）。

## operation 覆盖

契约共 167 个 operation、51 个 MCP 工具。按 tag：goal 39、execution 31、task 22、schedule 15、dayplan 13、rule 9、settings 8、repetition 7、setup 6、pendingchange 5、decision 3、snapshot 3、dayreview 2、integration 2、stats 1、audit 1。

1. 151 个在模块表中按名称出现。
2. 其余 16 个不对应画板，依据是 MCP 工具清单（[API 草案与 MCP 工具映射](../../issues/15-api-draft.md) Q23 及 ticket 49、50 的修订）：
   - MCP 专属写入：`createGoal`、`createPhase`、`updatePhase`、`changeGoalRoute`、`createMilestone`、`updateMilestone`、`createTask`、`updateTask`、`updateTaskAttributions`、`createDecision`、`updateDecision`、`createRule`、`updatePlanItemDisposition`、`updateUnplannedActivityDisposition`；
   - MCP 读取：`listPendingChanges`、`getPendingChange`（Web 与 MCP 共用，Web 在各页聚合读取中取得提议）。
3. 没有重复接口；`updatePhase`/`updatePhaseInfo` 等按渠道拆分的成对 operation 由 ticket 48 Q19、ticket 49 Q30 决定。
4. 第二轮复核了 `updateQuickFeedback` 与 `unarchiveGoal`：业务依据成立，保留，补画入口为 G34、G35。

## 权限、错误码与幂等

1. `x-mcp-tool` 与 `mcpBearer` 一一对应。`security` 只有契约头部列出的五种组合：Web 写入 104、共用读取 19、共用写入 16、MCP 专属 16、Web 读取 12。MCP 专属的 16 个与 ticket 48 Q19、ticket 49、ticket 50 Q9 一致。
2. 167 个 operation 都声明 401 与 403；`x-problem-codes` 的键与错误响应一一对应。共用 operation 不声明 `CHANNEL_FORBIDDEN`，单渠道 operation 必须声明（第二轮 Q9，由 `contract-checks.py` 检查）；所有 operation 的 403 都保留可达的 `REQUEST_REJECTED`。
3. 不带 `Idempotency-Key` 的 POST：6 个非数据库写入（`startSetup`、`resumeSetup`、`useExistingPlanningSpace`、`updateLaunchMode`、`installIntegrations`、`generateSnapshot`），加上无副作用查询 `checkSetupLocation` 与各 `preview*`。`contract-checks.py` 的封闭清单 `NON_DB_WRITE_NO_IDEMPOTENCY` 共 7 项，即前 6 项加 `checkSetupLocation`。
4. `HistoryOperationType`：66 个类型都有对应写入。不写变更历史的写入为封闭清单（第二轮 Q10），写在该枚举的描述中。
5. 快照刷新：7 个永久删除 operation 都在 `schema.md` `snapshot_state` 的对照表中。

## 静态门禁

在 `docs/contracts/` 下执行 `npm ci --registry https://registry.npmjs.org`、`python3 -m pip install -r requirements.txt`，然后运行 `npm run verify`，依次为 Redocly lint、反向夹具快照、`contract-checks.py`、注入缺陷快照。冻结时的执行结果记录在 ticket 20 Answer 中。
