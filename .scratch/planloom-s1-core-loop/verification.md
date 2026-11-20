# S1 核心闭环验收记录

实现以 `092652bd5c6d698951b0dc67ce649ac168d7f04a` 为起点，评审以第 14 票指定的 `14da5dd` 为基线。冻结的 OpenAPI 为 `1.2.0`。各项状态的含义如下。

- **Verified** 表示列出的观察已从指定的真实入口获得，并有版本控制中的期望或可复跑的命令。
- **Failed** 表示已运行，但实际观察未满足该验收条件。
- **Unverified** 表示该条件缺实测，或现有证据的入口和覆盖范围不足。

## 逐票对账

| 票 | 主入口与观察 | 仍待对账 |
|---|---|---|
| 01 初始化并读写 | **Verified** `SetupContractTest` 由真实 Spring、Flyway V1、SQLite 与 MockMvc validator 验证目录检查无落地、四步初始化、配置和日期读回，以及非法 JSON、未知字段和显式 null 的响应。**Verified** `ExecutionContractTest` 验证无时段活动的创建与读回。 | 打包浏览器结果、视觉对照与全矩阵见下。 |
| 02 中断接续与同版本接入 | **Verified** 真实子集 JAR 验证初始化前后同进程、配置目录重启激活、另一配置接入同版本空间、目录检查字节不变及令牌轮换。 | **Unverified** 所有规定的中断注入点、并发和提交后未切换数据源接续。有 WAL/SHM 及忙锁覆盖需单列。 |
| 03 业务日期与空间状态 | **Verified** `SetupContractTest` 从测试时钟 `FIXED` 与首日界读回业务日期。 | **Unverified** `RUNNING` 锚点、非法文件和回拨的全套场景，`DEGRADED`、断连及已打开页面的未初始化状态。 |
| 04 周模板和规划偏好 | 作息业务入口与浏览器表单已实现，按下方实际运行结果登记。 | **Unverified** 四种保存竞态与两对象部分成功全部用例。 |
| 05 作息例外 | 作息例外创建、修改、删除及业务日期入口已实现，按下方实际运行结果登记。 | **Unverified** Gap、Overlap、短／长过渡日锚定等全部边界。 |
| 06 活动标签 | 活动标签维护、引用阻断和恢复入口已实现，按下方实际运行结果登记。 | **Unverified** 历史引用和所有冲突分支的完整组合。 |
| 07 创建与修改生活草稿 | **Verified** `DayPlanContractTest` 经真实 SQLite 和 validator 创建首份草稿，读回首份草稿版本及生活项。 | **Unverified** 大量修订下完整响应体量和延迟、全部来源归并和还原边界。 |
| 08 发布与拒绝 | **Verified** `DayPlanContractTest` 验证拒绝 A、建立 B、拒绝针对 A 的过期发布、成功发布及同键重放，读回第 1 版。 | **Unverified** 并发发布、所有发布重校验失败与回滚分支。 |
| 09 日界和业务时区变更 | 预览与提交、过渡日及作息例外影响已实现，按下方实际运行结果登记。 | **Unverified** 所有 DST 与旧预览竞争场景。 |
| 10 正式计划版本 | **Verified** `DayPlanContractTest` 验证正式项修改、无实质改动、冲突字段来源、业务日冻结与历史读回。 | **Unverified** 新增／移除的全部状态、标题固化及各变体版本差异。 |
| 11 计时生命周期 | **Verified** `ExecutionContractTest` 验证同键重放、带错旧时段 ID 和新对象不可用时旧计时保留、精确切换及并发开始。 | **Unverified** 所有跨日提醒与实际浏览器的动作可用性组合。 |
| 12 执行补录、修正与备注 | **Verified** `ExecutionContractTest` 验证带时段活动、跨日补录与修正、错误归属日期拒绝、备注字段版本和写入。 | **Unverified** 结果待核实读回和所有重叠表单变体。 |
| 13 执行作废与恢复 | **Verified** `ExecutionContractTest` 验证独立作废与随活动作废、重叠恢复回滚、仅恢复随活动作废时段，以及备注作废、恢复、清除。 | **Unverified** 全部 Web 可达状态下的交互与视觉证据。 |
| 14 核心闭环与全片门禁 | 真实产品 JAR、HTTP 与 Chromium 的结果见下。 | 视觉和渠道验收按条目分别判定。 |

## 静态门禁

- **Verified** 契约 lint、反向夹具、契约约束检查和八类注入快照。命令为 `cd docs/contracts && npm ci && npm run verify`，Python 环境安装 `requirements.txt`。
- **Verified** `OASDIFF_BIN=<oasdiff 1.38.0> bash docs/contracts/check-breaking.sh` 报告 `No changes detected`。
- **Verified** OpenPencil `0.16.0` 用 `openpencil tokens docs/design/frontend/planloom.fig --format tailwind` 重导出，`cmp` 和版本控制的 `theme.css` 逐字节一致。
- **Verified** `npm run build -w web` 生成 Orval React Query、Zod 和 MSW、Vite 生产包并执行类型检查。独立 `npm run test -w web` 用 Orval 生成的 handler 与客户端真实调用 MSW `3.0.6`，通过 1 项。

## 跨片归属

验收场景按[实现阶段验收清单](../planloom-clarify/assets/implementation-acceptance.md)和[第 14 票验收追踪](issues/14-verify-core-loop.md#验收追踪)登记。S2 接续 `TASK`、任务执行反馈和三对象作息写入。S3 接续 `REVIEW`、复盘、统计和历史查询。S4 在真实 Codex 中验证健康预检、401 映射、令牌轮换和 MCP 上下文。S5 联验正式安装包、全量渠道、备份升级和 HTML 快照。
