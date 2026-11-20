<!-- project-index:begin -->
<!-- 本区域由 project-index 根据实际文件生成；区域外的内容不会被改动。 -->
# 项目文档导航

> 按任务涉及的业务逐层进入目录索引，再阅读原始文档。条目描述只用于定位，不能代替原文。

## docs/ 目录

- [架构决策记录](adr/INDEX.md)：记录难以逆转且有真实取舍的业务与架构决策，如业务日期划分、任务目标归属口径、前端组件层与时间轴、后端运行时与持久化、契约工具链与响应包装、本地服务、测试基线、修订历史存储与测试业务时钟。
- [Agent 技能配置](agents/INDEX.md)：工程类技能启动时读取的配置：议题存放位置、triage 标签词表，以及领域文档的阅读规则。
- [API 契约](contracts/INDEX.md)：唯一权威的 OpenAPI 契约及其 Redocly lint 配置、自定义规则、契约检查脚本、反向夹具与输出快照。
- [设计](design/INDEX.md)：数据库结构设计、前端页面视觉设计资料与页面布局规范。
- [代码结构与复用规范](engineering/code-structure.md)：AFK agent 新建代码前必读的工程规范：server/ 按业务模块与 Controller→Service→Mapper 分层、web/ 按 feature 组织、生成代码隔离、统一 Result<T> 响应与 DTO/VO 类命名、跨模块 Service 协作与无环 Bean 依赖、业务当前时刻取自注入 Clock、local/evals/ 与 skills/*/evals/ 评估资产分工，以及 显式 MVC 路由、两表查询上限、Hutool 优先与 Lombok/record 的复用规则。
- [Planloom 完整功能详解（最终定稿）](ideas/ideas.md)：单人本地优先的目标规划、明日计划、执行记录、每日复盘、学习复习、历史统计、MCP 与 Skill 等 13 个模块的完整业务功能说明与规则边界。

## 仓库其他位置

- [规划 Skill](../skills/INDEX.md)：Goal Planning 与 Plan Tomorrow 的工作流草稿及其内部流程。
- [Planloom 术语表](../GLOSSARY.md)：日计划、计划版本、业务日期、排程冲突、执行状态、执行时段、处置意愿、计划外活动、复盘确认、复习达标，目标、阶段、里程碑、任务归属、任务状态、成果证明、可排程，作息、周模板、作息例外、活动标签、可分配预算、规则适用范围、决策、复习序列、复习可排程，规划空间、初始化、初始化接续，重大操作、重大路线变更、历史归属更正、待确认变更，统计周期、不完整周期、计划预计时长、计划内 / 计划外实际投入、总实际投入、未归属，变更历史、修订历史、版本历史、执行历史、配置历史，以及 HTML 只读快照、日期索引、快照窗口、启动方式、启动配置、非受管进程、连接状态、结果待核实、Web 专属操作等领域术语的规范定义与应避免的叫法。

## 临时资料

- [临时资料（.scratch/）](.project-index/scratch-INDEX.md)：`.scratch/` 中的临时需求、讨论稿与研究资料。
<!-- project-index:end -->
