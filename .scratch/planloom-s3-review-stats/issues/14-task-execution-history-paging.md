# 14: 任务执行历史分页

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

用户在长期任务的详情页按业务日期继续加载更早的执行历史，完整查看某一天的执行记录。历史按业务日期倒序排列，默认每页 14 日，最多 30 日。游标不透明且稳定，一日不拆到两页，翻页不重复也不跳过日期。任务详情的近期 7 日和累计投入沿用 S2 的实现，这一票用长期数据验证这两项读取和分页读取。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`listTaskExecutionHistory` 覆盖默认页大小、上限 30、越界参数被拒、跨页游标，以及同一日有多条事实，确认翻页不重复、不跳日。翻页过程中补录一条记录，后续翻页仍稳定。任务不存在返回 404。
- [ ] MockMvc + 真实 SQLite（E5）：在有大量执行事实的长期任务上，采集 `getTaskDetail` 与 `listTaskExecutionHistory` 的响应体积、实际查询耗时、查询数量、索引使用和 N+1 证据，并记录观察结果。
- [ ] 真实 HTTP 渠道矩阵：只接受 Web。
- [ ] Playwright + 打包 JAR：从日计划跳到任务详情后，可以继续加载历史，加载过程与 OpenPencil 画板一致。
- [ ] 设计与 API 对账记录在 `api-coverage/s3-14-*.md`。
- [ ] 严格视觉（`PLANLOOM_ENFORCE_FORMAL_VISUAL=1`）：带开关运行本票涉及的视觉用例，在 Comments 中贴出两个视口的像素差、门槛和结果。比对失败时本条保持未勾选，票不能标为完成。放行须经用户逐项同意，并在票中记录原因和后续由哪张票修复。

## 验收追踪

- 用户故事 15、16。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) E5（完整历史与性能；MCP 上下文交 S4）。
- [S3 spec](../spec.md) 实现决策「执行历史」 · [OpenAPI](../../../docs/contracts/openapi.yaml) `listTaskExecutionHistory`。
