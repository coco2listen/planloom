# S3 17 对象变更历史对账

- 已定业务规则来自 [ticket 51 Q10–Q14、Q19–Q22](../../issues/51-contract-stats-audit.md)。操作按发生时间和真实渠道显示，目标覆盖自身和下级结构，父任务只覆盖当时的移入、移出和子任务创建。操作记录与字段修订合并后按发生时间、操作 ID 倒序。配置外的排程与执行记录通过原有入口读取。
- [ADR 0011](../../../../docs/adr/0011-operation-record-and-field-revision.md) 与 [数据库设计](../../../../docs/design/database/schema.md) 提供操作、修订、提议和删除来源。父任务旧值、新值沿用部分索引。已执行提议按操作 ID 批量反查。候选部分索引经实测后留待 S5 的规划空间升级流程，S3 沿用 V1 并验证既有空间接入。
- [OpenAPI 的 `listEntityHistory`](../../../../docs/contracts/openapi.yaml) 落在审计模块，Web 与 MCP 共用 `Result<HistoryPageVO>`。目标和任务详情共用同一读取服务的前两条。已部署数据中的归档时间转换为布尔值。归属路径按契约的引用列表，按原顺序逐条展开目标、阶段和里程碑。
- [交互细则](../../issues/33-task-detail-design.md) 和 [正式画板](../../../../docs/design/frontend/planloom.fig) 的入口在目标变更历史、任务详情侧栏与规则卡。OpenPencil CLI 核对 `goal-detail` 历史浮层 `0:5843` / `0:5978`、`task-detail` 历史卡状态 `0:10102`、`rules` 历史浮层 `0:8757` 和 `Components` 的 `Popover/Panel` `0:1715`。目标和规则浮层用正式 PNG 比对。任务画板只有历史卡，没有独立分页浮层。任务复用目标浮层，浏览器实测分页和溢出。
- 18 继续提供规则生效版本标记及提议状态联验。19 补充达标、归属更正及作息例外和永久删除专项联验。
- G5 由真实业务 HTTP 的 `entity-history-values.json`（47 项）与 `history-business-sources.json`（达标与历史归属更正 2 项）共同对账，覆盖契约全部 49 项和 14 种类型化值块。开启复习序列的基准业务日期修订沿用任务完成 operation，与序列插入共用一个写入事务。
