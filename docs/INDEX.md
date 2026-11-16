<!-- project-index:begin -->
<!-- 本区域由 project-index 根据实际文件生成；区域外的内容不会被改动。 -->
# 项目文档导航

> 按任务涉及的业务逐层进入目录索引，再阅读原始文档。条目描述只用于定位，不能代替原文。

## docs/ 目录

- [架构决策记录](adr/INDEX.md)：记录难以逆转且有真实取舍的业务与架构决策，如业务日期划分、任务目标归属口径、前端组件层与时间轴、后端运行时与持久化、契约工具链、本地服务、测试基线与修订历史存储。
- [Agent 技能配置](agents/INDEX.md)：工程类技能启动时读取的配置：议题存放位置、triage 标签词表，以及领域文档的阅读规则。
- [Planloom 数据库结构](design/database/schema.md)：SQLite 业务库 49 张表的正式结构：统一约束、按模块的 ER 图与字段约束、业务日固化、作息例外锚定、历史归属、计划快照、审计与幂等、永久删除矩阵、递归 CTE、数据库与 Service 分工、需求覆盖对照与验证状态。
- [代码结构与复用规范](engineering/code-structure.md)：AFK agent 新建代码前必读的工程规范：server/ 按业务模块与 Controller→Service→Mapper 分层、web/ 按 feature 组织、生成代码隔离，以及 JDK/Spring/Hutool、Lombok/record 的复用规则。
- [Planloom 完整功能详解（最终定稿）](ideas/ideas.md)：单人本地优先的目标规划、明日计划、执行记录、每日复盘、学习复习、历史统计、MCP 与 Skill 等 13 个模块的完整业务功能说明与规则边界。

## 仓库其他位置

- [效果图提示词](../design/prompts/INDEX.md)：按画板逐页编写、供用户在 ChatGPT 生成页面效果图的提示词及其状态覆盖清单。
- [Planloom 术语表](../GLOSSARY.md)：日计划、业务日期、排程冲突、执行状态、执行时段、处置意愿、计划外活动、复盘确认、复习达标，目标、阶段、里程碑、任务归属、任务状态、成果证明、可排程，作息、周模板、作息例外、活动标签、可分配预算、规则适用范围、决策、复习序列、复习可排程，重大操作、重大路线变更、历史归属更正、待确认变更，以及 HTML 只读快照、快照窗口、启动方式、连接状态、结果待核实、Web 专属操作等领域术语的规范定义与应避免的叫法。

## 临时资料

- [临时资料（.scratch/）](.project-index/scratch-INDEX.md)：`.scratch/` 中的临时需求、讨论稿与研究资料。
<!-- project-index:end -->
