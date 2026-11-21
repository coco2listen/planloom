# S2 规则实现覆盖

按 S2 ticket 16、作息与规则业务规则 06 Q5、Q6、Q26、确认渠道 02、契约 50 Q5/Q9/Q10、规则页 37 Answer、设计缺口 54 和 `schema.md` §4.6、§4.7、§6 的 `rule` / `rule_goal` 对账。通过 OpenPencil CLI 读取 `docs/design/frontend/planloom.fig` 的 rules、Components、实际文本和坐标。下列 ID 为全页展开后的 ID。

| 画板 / Components | 正式入口 | 交付 |
|---|---|---|
| `0:102704` 1440×900、`0:103033` 1366×768、`0:109481` 局部状态；Nav/Item、Shell/TopBar、Badge | `listRules`、`getAppShell` | 当前业务日期派生状态、目标与日期、来源、状态计数、已停用开关、待确认数量；日期规划读取只返回实际生效规则。 |
| `0:104021` 编辑正文、`0:104364` 校验、`0:104707` 失败；Field/Input、Choice、Alert、Status/Save | `updateRuleText` | 正文可普通编辑、显示字段冲突与二选一，保留失败输入。 |
| `0:103691` 更多操作、`0:105050` 调整范围、`0:105425` 范围校验；Dialog/Parts、Field/Input、Change/Value | `previewRuleScopeChange`、`changeRuleScope`、`listGoals` | 完整替换目标集和日期区间，预览显示范围前后及增减目标；Web 直接提交、MCP 生成提议。 |
| `0:105792` 停用、`0:106123` 恢复、`0:106506` 范围清空时恢复；Dialog/Confirm、Alert | `previewRuleDisable` / `disableRule`、`previewRuleEnable` / `enableRule` | 恢复清空的范围需重新指定至少一个目标，保留原日期；普通停用和恢复只变启停状态。 |
| `0:107591` 无提议、`0:107902` 新规则提议、`0:108245` 成功、`0:108582` 失效、`0:108922` 尚无规则 | `createRule`、`listRules`、`confirmPendingChange`、`rejectPendingChange`、`revalidatePendingChange` | 临时规则直接生效，新长期规则独立放在列表上部，既有规则提议紧随规则；成功、拒绝和失效按返回的终态展示。 |
| `0:106889` 变更历史、`0:109098` 目标已永久删除 | `listEntityHistory` | 交实际正文、范围、启停审计修订；完整历史查询与浮层由 S3 承接。当前规则引用按当前名称显示，已永久删除的提议目标引用从删除记录解析。 |
| 标准画板中的决策区 | `listDecisions` | 17 从 `RulesPage` 的子内容接入。 |

参考图与两视口截图的检查由 `web/tests/rules-visual.spec.ts` 完成。画板示例的决策数据与统计导航分别归 17 和 S3。规则历史的内容版本在 S2 以 SQLite 实际 `body` / `scope` 修订验证，在 S3 通过历史接口和 `CURRENT` 标签联验。
