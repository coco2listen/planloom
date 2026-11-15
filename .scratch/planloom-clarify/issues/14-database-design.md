# 14: 数据库设计

Type: grilling
Status: open
Blocked by: 02, 03, 04, 05, 06, 07, 13

## Question

用 database-schema-designer 设计实体、关系、表结构与 ER 图，落在 docs/design/database/schema.md。必须覆盖版本号与幂等键、跨午夜计划项按开始日期归属、未记录与零的区分、历史版本不可追溯覆盖、操作来源追溯（F86）。

## Comments

- 来自 [用户确认渠道与 MCP 确认依据](02-confirmation-channels.md) Q3、Q5、Q8、Q10、Q12、Q13、Q16：需覆盖待确认变更（状态 `pending`/`applied`/`rejected`/`invalidated`/`superseded`、目标版本绑定、每个主目标对象最多一条 `pending`、失效原因、拒绝理由、确认渠道与方式）、随草稿及正式计划版本保存的 AI 取舍理由、初始化步骤状态。
- 来自 [日计划生命周期](03-daily-plan-lifecycle.md) Q1、Q2、Q4–Q7、Q9–Q11：显式保存业务日期、IANA 时区与必要的时间信息；草稿状态（活动、`published`、`rejected`，过期为派生）与每日期最多一份活动草稿；草稿修订历史与稳定计划项标识；草稿与首个正式计划版本的关联；计划层逐次保存的版本（变更字段、前后值、时间、来源）与执行层分离；日界与业务时区的配置生效历史。
