# 17: 变更历史核心与入口

Status: resolved
Blocked by: 06

## What to build

用户从任务、目标和规则页面打开某个对象的变更历史，看到每次操作发生的时间、真实渠道和内容变化。历史按对象白名单读取，使用操作发生时的关系，按 `occurredAt` 和操作 ID 降序分页，默认 50 条，最多 200 条。`total`、页面上的近期记录与完整查询使用同一口径。同一操作的多个来源合并为一条，按 `operationId` 去重。字段值的类型与 `HistoryField` 对齐，引用名称批量读取。不写变更历史的写入不产生条目。规划客户端经 MCP 读到相同的历史。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`listEntityHistory` 覆盖分页游标、默认 50 条和上限 200、非法 `entityType` 或 ID 被拒、`current` 只用于 `SCHEDULE_SETTING` 和 `REPETITION_SETTING`。同一操作的操作记录和字段修订只出现一次。S1 的执行补录、作废、恢复，以及 S2 的任务完成，分别读回对应的条目和渠道。
- [x] 真实 HTTP + 打包 JAR（G5）：逐一核对 `HistoryField` 与 `FieldValueType` 的全部对应关系和序列化后的字段块。
- [x] 真实 HTTP + 打包 JAR（G6）：`saveWeekTemplate`、`updateBusinessDaySettings` 和同版本的 `useExistingPlanningSpace` 写入后，读不到对应条目。其余已交付的写入都能映射到 `HistoryOperationType`。
- [x] MockMvc + 真实 SQLite（G4、J11）：在真实数据量下采集历史分页的查询计划、索引使用和查询数量，验证无 N+1。根据 `pending_change.resolved_operation_id` 的实测结果决定是否加索引；需要加索引时，按正式迁移流程提交。
- [x] 真实 HTTP 渠道矩阵：Web 和 MCP 返回相同的业务事实。
- [x] Playwright + 打包 JAR：从任务、目标和规则页面打开历史、翻页并读回来源。任务详情侧栏补上画板中的「变更历史」卡片（当前缺少）。按 OpenPencil 画板比对历史浮层。
- [x] 设计与 API 对账记录在 `api-coverage/s3-17-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 22（渠道与内容部分）、25（历史部分）。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G2（同一操作多数据源不重复）、G4（历史部分）、G5、G6（S1 → S3 部分）、J11（历史）、J13（跨片历史聚合）、E3（历史读回）。
- [S3 spec](../spec.md) 实现决策「变更历史」「跨片交付」 · [统计与变更历史](../../planloom-clarify/issues/51-contract-stats-audit.md) · [OpenAPI](../../../docs/contracts/openapi.yaml) `listEntityHistory`。

## Comments

- **Verified** · JDK 25.0.4.1，Web 构建、JAR 打包和 `clean verify` 通过，后端 32/32，Spotless 与 p3c 通过。在同一打包 JAR 上普通 Playwright 19/19。真实 HTTP 读回同一时刻排序的 204 条，默认首 50、第二页 154、单页上限 200，前后页共 204 个唯一操作 ID。父任务移出和移入只显示该次关系修订，原父保留子任务创建。任务完成经 Web 读回，版本更新经 MCP 读回。详情前两条与分页首两条值相同，Web 与 MCP 内容完全相同。非法对象、定位符、游标和越界上限返回 400，缺失返回 404，无效 Bearer 返回 401。见 `entity-history-pagination.json`。
- **Verified（映射及现有值块）** · 契约枚举与 Java 顺序对账，49 个公开字段和 66 个操作类型逐项一致。类型映射快照与真实 HTTP 序列化覆盖正文、整数、布尔、日期、枚举、单引用、引用列表、依赖、路线、规则范围、成果证明、保存时已解析的作息时段。首轮业务 HTTP 读回 30/49 个字段，随后与 19 联验补齐。见 `HistoryFieldMappingTest` 和 `entity-history-values.json`。
- **Verified** · 用真实接口保存周模板和业务日界，补录执行、作废再恢复后，任务的执行历史读回原活动，对象历史不增加条目。重启到空应用目录并接入同版本 SQLite 规划空间，返回 200 COMPLETED，四种对象历史与接入前相同。按 ADR 和契约的优先级，执行使用既有的执行历史入口。见 `entity-history-exclusions.json`。
- **Verified** · JDK 25、真实 V1 Flyway SQLite 和 MockMvc。1,001 个匹配历史操作及 15,000 条已执行提议，分别读取 2 项和 200 项。两次均为 15 条查询、一个 `DEFERRED/false/true` 只读连接。父任务旧值、新值的索引均命中，实际确认来源查询的计划是 `SCAN p`。独立用相同 DDL 和数据量重复批查 50 个操作 500 次，V1 为 `SCAN p`、469 毫秒，试验索引为 `SEARCH p USING INDEX ix_pending_change_applied_operation`、14 毫秒。V1 查找在该样本上平均约 0.94 毫秒。S3 维持 V1。部分索引候选留待 [S5 升级流程](../../planloom-s5-local-release/spec.md)可用后复测决定。
- **Verified** · 任务、目标、规则三个入口都用真实历史打开浮层并显示 Web、MCP 来源。任务从 50 条加载到 51 条。两个视口的页面和浮层横向溢出均为 0。空目标只有一条近期记录时，历史卡标题本身是入口，使原先的空目标布局保持通过。见 `entity-history-browser.json` 和 [设计与契约对账](../../planloom-clarify/assets/api-coverage/s3-17-entity-history.md)。
- **自主决定** · 详情与分页统一走审计读取。目标、任务只见与对象当时关系相符的字段。旧归档存时间戳，公开值按是否归档转换成 BOOLEAN。归属按契约的引用列表输出目标、阶段、里程碑。旧作息修订中的锚定端点只记录了锚定标志，部分旧记录无法还原保存时本地端点，保留空端点和锚定标记。新修订记录保存时解析的本地时刻和标签标识。规则的 CURRENT 交 18。
- **Failed，视觉放行** · Chromium 严格开关 3 个真实 HTTP 用例通过，1 个浮层视觉用例超标。门槛 7,000 像素。目标浮层所在首屏差异为 1440×900 **50,430**、1366×768 **38,083**。规则为 **77,808 / 72,957**。已按板使用右侧浮层、时间与来源层次，保留圆点和规则版本高亮结构。剩余差异包括目标 06 裁定的底页顺序和此票内较短的历史夹具，规则缺少由 18 交付的当前版本标识，目标板包含由 19 联验的删除占位。任务正式板仅有历史卡，独立浮层是共用交互，像素比较 **Unverified**。严格预期未改宽，后续由 [17 视觉修复票](../visual-follow-ups/17-entity-history.md) 处理。
- **Verified（G5 补验）** · JDK 25 正式迁移、打包 JAR 和真实业务 HTTP。扩充契约字段夹具，读回真实目标、里程碑与条件、任务、决策、规则、标签、作息设置与例外、复习设置及序列产生的 47 个字段，结合 19 的达标与归属更正另 2 个，实际覆盖 49/49 项和 14 种类型化值块。将新旧值的 `type` 和唯一值块逐项与 `HistoryFieldMappingTest`、OpenAPI 对账，类型与值块不一致均为 0。见 `entity-history-values.json` 和 `history-business-sources.json`。
- **自主决定（G5）** · 按 OpenAPI 的 `BASE_BUSINESS_DATE`，复习参与者开启序列时使用已有任务完成操作追加基准业务日修订，沿用同事务和真实发起渠道。合并完成任务的日计划入口也经该参与者。早于本变更的序列按持久化历史读回，未记录的首次基准日修订没有可读取的条目。整行删除与字段级清除按 `HistoryChangeVO` 区分，整行删除保留适用元数据或引用占位，只有字段级删除标记 `contentDeleted`。
- **Verified（评审复核）** · 用 S2 打包 JAR 创建既有 V1 空间并写入活动。评审前的 S3 JAR 重启后业务读回 409，空应用目录接入显示 `UPGRADE_REQUIRED` 并返回 409 `PLANNING_SPACE_INCOMPATIBLE`。修复后从原配置重启可读回原活动，空应用目录识别为 `CURRENT`、接入返回 200 `COMPLETED` 并可继续写入。接入后 Flyway 只有原 V1 成功记录。见 `setup_http.py --existing-v1-jar`。
