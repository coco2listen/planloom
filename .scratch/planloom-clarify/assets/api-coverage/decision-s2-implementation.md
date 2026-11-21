# S2 决策实现覆盖

实施依据为 [S2 票 17](../../../planloom-s2-goals-tasks-rules/issues/17-decisions-and-explicit-dependencies.md)、[确认渠道 Q2.4 与 Q7](../../issues/02-confirmation-channels.md#answer)、[规则页定稿](../../issues/37-rules-design.md#answer)、[数据库设计 §4.6、§4.8、§4.9](../../../../docs/design/database/schema.md)和 [OpenAPI](../../../../docs/contracts/openapi.yaml)。画板与组件来自 [正式设计](../../../../docs/design/frontend/planloom.fig)，使用 OpenPencil CLI v0.16.0 展开。

| 画板或规则 | operationId | 实现与取证 |
|---|---|---|
| `rules / 1440×900` `0:102704` 下的 `Decisions 0:102909`，`rules / 1366×768` `0:103033` 下的 `Decisions 0:103238` | `listDecisions` | 待处理、已确认、跳过依次显示并计数，组内按更新时间倒序。展示问题、结论或状态说明、关联、直接依赖和日期。规则正文完整返回，长正文在 Web 上截断。Playwright 用打包 JAR 创建画板数据，在两个视口滚动比较同宽决策区。 |
| `rules / 局部状态 0:109481` 的决策空状态、正式 rules 的只读标记与说明 | `listDecisions` | 空列表保留分区标题及提示。浏览器快照记录只读状态和导航文案，决策数量不进入待确认徽标。 |
| `Components / Section/Badge 0:20` 的 `Warning`、`Success`、`Neutral` | `listDecisions` | 决策分组分别显示相应 Badge，沿用页面中已有语义颜色、圆角和字号。 |
| 规划对话保存决策，支持关联目标、阶段、里程碑、任务、规则 | `createDecision`、`updateDecision` | 仅接受 MCP 凭据。真实 HTTP 验证状态变更、字段级版本、幂等、引用解析和拒绝。自由文本和显示名称分开，字段修订中的引用只存标识。 |
| 自环或多跳成环，决策状态独立于重大操作确认 | `createDecision`、`updateDecision` | 正式 SQLite、MockMvc 强制交错两笔实际 HTTP 请求，显式递归 CTE 与写入共用一个 `IMMEDIATE` 连接。真实 HTTP 验证 `GRAPH_INVALID` 后仍能读到原决策，以及已确认决策关联的规则仍须通过预览或待确认提议。 |

两个视口的参考 PNG 裁区为正式画板中位于首屏下方的 `Decisions` 节点，节点尺寸分别为 1376×981 与 1302×981。采用仓库自带 OpenPencil 字体预加载脚本以 `--font-policy strict` 导出，透明像素铺上正式页面背景色 `#F8F7F6`。Playwright 使用同一浏览器视口、DPR 1、S1 的 `pixelmatch` 阈值与 7,000 像素门槛。校验只比较本票的决策区，规则区已有独立的验收与证据。

打包服务实测两个视口均为 6,779 个差异像素，均通过 7,000 像素门槛，横向溢出均为 0。
