# 18: 预览后永久删除阶段与里程碑

Status: ready-for-agent
Blocked by: 12

## What to build

误建了阶段或里程碑时，用户在 Web 预览删除，看到引用、历史与可能残留的自由文本，明确确认后永久删除。有阻断引用时拒绝删除。删除会清理应清除的结构化数据与字段修订，保留不含内容的删除元数据，并记录必要的留痕。目标、任务等会使快照失效的永久删除交 S5。

## 验收条件

- [ ] 真实 HTTP + 打包 JAR：`previewPhaseDeletion` 与 `previewMilestoneDeletion` 读回引用、历史与有限匹配的自由文本残留；有阻断引用（如有效的成果证明、待确认变更、阶段先后关系）时返回相应的 `blockedActions`，删除返回 409 `DELETION_BLOCKED`。
- [ ] 真实 HTTP + 打包 JAR：预览后引用发生变化，删除返回 409 `PREVIEW_OUTDATED`。`deletePhase` 与 `deleteMilestone` 成功后，目标详情不再含该对象，结构化字段与修订已清理，删除元数据保留；同键重放返回原结果且无副作用。
- [ ] 真实 HTTP 渠道矩阵：删除与删除预览只接受 Web 凭据。
- [ ] MockMvc + 正式 Flyway + 真实 SQLite：用同一测试读库取证清理后的结构化数据、字段修订与保留的删除元数据。
- [ ] Playwright + 打包 JAR：在目标详情打开删除预览，查看残留提示后明确确认；关闭弹窗后焦点归还。按画板比对。

## 验收追踪

- 用户故事 11。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G2（阶段与里程碑删除后的历史隐私，S2 部分；跨片读取交 S3）、I1（阶段与里程碑删除）。
- [S2 spec](../spec.md) 实现决定 11 · [OpenAPI](../../../docs/contracts/openapi.yaml) `goal` · [修订历史 ADR 0011](../../../docs/adr/0011-operation-record-and-field-revision.md)。
