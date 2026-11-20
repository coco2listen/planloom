<!-- project-index:begin -->
<!-- 本区域由 project-index 根据实际文件生成；区域外的内容不会被改动。 -->
# 架构决策记录

> 目录：`docs/adr/` · 上级：[项目文档导航](../INDEX.md)

- [以可配置日界划分业务日期](0001-business-day-boundary.md)：决定以业务时区与可配置日界（默认 04:00）划分业务日期，含配置修改的生效规则与夏令时处理规则。
- [任务可由多个目标共享，投入按发生时的归属统计](0002-task-goal-attribution.md)：决定任务与目标多对多、子任务继承根任务归属、投入按执行发生时的归属统计，以及历史归属更正的确认与审计边界。
- [组件层采用 shadcn/ui（Radix）+ Tailwind v4，OpenPencil token 是唯一主题来源](0003-ui-component-layer-and-token-chain.md)：决定前端组件层采用 shadcn/ui（Radix）+ Tailwind v4，以 OpenPencil 导出的 token 为唯一主题来源，只做浅色主题并以 PingFang SC 为唯一字体族。
- [日计划缩略时间轴自研，不引入日历库](0004-self-built-mini-timeline.md)：决定 day-plan 的比例缩略时间轴自研、按业务日实际时长定位且不引入 FullCalendar 等日历库。
- [后端采用 Spring Boot 4.1 + Java 25 + SQLite + MyBatis-Plus，数据库在运行期初始化](0005-backend-runtime-and-persistence.md)：决定后端技术栈、业务数据访问统一用 MyBatis-Plus，以及路由数据源实现 `/setup` 后免重启的读写分池与 BUSY 处理。
- [`docs/contracts/openapi.yaml` 是唯一权威契约，生成、校验与防破坏性变更由固定工具链承担](0006-openapi-contract-and-toolchain.md)：已由 ADR 0014 取代，保留原 OpenAPI 受限子集、代码生成与校验工具链和冻结标准供追溯。
- [前端配套采用 TanStack Router/Query、React Hook Form + Zod、date-fns 与 Recharts](0007-frontend-supporting-libraries.md)：决定前端路由、服务端状态、表单、日期与图表库及其使用边界。
- [本地服务由 launchd 管理，只监听 127.0.0.1，快照原子替换](0008-local-service-launchd-and-request-protection.md)：决定服务进程管理、本机文件布局、Java 路径、Spring Security 请求防护与快照写入方式。
- [MCP 用 TypeScript + stdio，Skill 与 MCP 通过独立安装器快捷安装](0009-skill-and-mcp-distribution.md)：决定 MCP 传输、Skill 源目录与安装方式、安装器约束及只用 Codex 验收。
- [测试基线：真实 SQLite、仅 Chromium、验证外部行为](0010-test-baseline.md)：决定后端、前端、浏览器与 MCP 的测试工具，以及 HTTP 行为和页面几何的验证方式。
- [修订历史用「操作记录 + 字段修订」两张通用表，日计划用整份快照](0011-operation-record-and-field-revision.md)：决定以 operation_record 与 field_revision 两张通用表保存操作来源与字段级修订历史、日计划用整份快照，以及永久删除时的内容清理边界。
- [成功响应统一用 `Result<T>` 包装，API 模型按 DTO/VO 后缀命名](0012-result-wrapper-and-api-model-naming.md)：决定业务 API 成功响应统一用 Result<T>、错误用 Problem，以及手写模型的 DTO/VO 后缀命名。
- [业务当前时刻来自注入的 `Clock`，测试时钟由隔离目录中的文件控制](0013-test-business-clock.md)：决定后端业务当前时刻统一取自注入的 java.time.Clock，评估时由 PLANLOOM_HOME 下的 test-clock.json 固定或显式推进，安装版禁用，并说明不用测试端点或重启服务的原因。
- [OpenAPI 契约用于设计评审，接口代码由各端手写](0014-openapi-as-design-document.md)：决定 OpenAPI 只用于开发前设计评审，各端手写接口代码，并由 Controller 声明 MCP 调用权限。
<!-- project-index:end -->
