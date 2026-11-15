# 14: 数据库设计

Type: grilling
Status: open
Blocked by: 02, 03, 04, 05, 06, 07, 13

## Question

用 database-schema-designer 设计实体、关系、表结构与 ER 图，落在 docs/design/database/schema.md。必须覆盖版本号与幂等键、跨午夜计划项按开始日期归属、未记录与零的区分、历史版本不可追溯覆盖、操作来源追溯（F86）。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q3、Q5、Q8、Q10、Q12、Q13、Q16：需覆盖待确认变更（状态 `pending`/`applied`/`rejected`/`invalidated`/`superseded`、目标版本绑定、每个主目标对象最多一条 `pending`、失效原因、拒绝理由、确认渠道与方式）、随草稿及正式计划版本保存的 AI 取舍理由、初始化步骤状态。
