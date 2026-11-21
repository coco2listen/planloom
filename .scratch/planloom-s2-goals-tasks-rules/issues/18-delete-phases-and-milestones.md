# 18: 预览后永久删除阶段与里程碑

Status: resolved
Blocked by: 12

## What to build

误建了阶段或里程碑时，用户在 Web 预览删除，看到引用、历史与可能残留的自由文本，明确确认后永久删除。有阻断引用时拒绝删除。删除会清理应清除的结构化数据与字段修订，保留不含内容的删除元数据，并记录必要的留痕。目标、任务等会使快照失效的永久删除交 S5。

## 验收条件

- [x] 真实 HTTP + 打包 JAR：`previewPhaseDeletion` 与 `previewMilestoneDeletion` 读回引用、历史与有限匹配的自由文本残留；有阻断引用（如有效的成果证明、待确认变更、阶段先后关系）时返回相应的 `blockedActions`，删除返回 409 `DELETION_BLOCKED`。
- [x] 真实 HTTP + 打包 JAR：预览后引用发生变化，删除返回 409 `PREVIEW_OUTDATED`。`deletePhase` 与 `deleteMilestone` 成功后，目标详情不再含该对象，结构化字段与修订已清理，删除元数据保留；同键重放返回原结果且无副作用。
- [x] 真实 HTTP 渠道矩阵：删除与删除预览只接受 Web 凭据。
- [x] MockMvc + 正式 Flyway + 真实 SQLite：用同一测试读库取证清理后的结构化数据、字段修订与保留的删除元数据。
- [x] Playwright + 打包 JAR：在目标详情打开删除预览，查看残留提示后明确确认；关闭弹窗后焦点归还。按画板比对。

## 验收追踪

- 用户故事 11。[验收清单](../../planloom-clarify/assets/implementation-acceptance.md) G2（阶段与里程碑删除后的历史隐私，S2 部分；跨片读取交 S3）、I1（阶段与里程碑删除）。
- [S2 spec](../spec.md) 实现决定 11 · [OpenAPI](../../../docs/contracts/openapi.yaml) `goal` · [修订历史 ADR 0011](../../../docs/adr/0011-operation-record-and-field-revision.md)。

## Comments

- 以 §4.8 已定矩阵解释验收中的「阶段先后关系」。普通先后关系随阶段删除，阶段预览列入 `removedPrecedences`，并在界面说明后继的前置要求变化。仍归入阶段的里程碑持有 `RESTRICT` 外键，归入阶段会返回 `DEPENDENCY_REFERENCES`。阶段切换、里程碑曾经达成、各自的成果证明、任务归属、退出条件引用及待确认提议按实际引用阻断。退役条件和撤回的证明保留为历史。
- 打包 JAR 的 HTTP 验收通过。真实接口读取两个删除预览，覆盖历史名称子串提示、任务和验收历史分组、阶段路线直接编辑和里程碑延期提议阻断、撤回证明和退役条件阻断、`DELETION_BLOCKED` 细节及 `PREVIEW_OUTDATED`。两个删除的同键重放均为 200。普通更新及已清理主目标提议的普通写入重放为 410。目标详情的近期历史只返回匿名删除主体。终态路线提议保留时，将被删引用解析为匿名占位。证据见 `web/tests/expected/goal-deletion.json` 和 `goal-deletion-browser.json`。
- `GoalTransactionTest` 在正式 Flyway SQLite 上注入阶段物理删除故障，观察到阶段、关系、条件及其四条原修订均留存，删除元数据和路线修订均未写入。以原键重试后观察到阶段、关系、条件和原修订均移除，保留两条无内容删除记录和一条目标路线修订。写入 SQL 共享一个 SQLite `IMMEDIATE` 连接。详情批量删除限制读回使长、短路线的查询数均由 15 增至 21。
- 相关四个 operation 已纳入真实 HTTP 渠道矩阵。非法 Bearer、Host、Origin 和合法 MCP 调用 Web 专属入口均按契约处理。浏览器通过 Web 凭据核对显式确认与读回。
- 正式组件区域在 1440×900、1366×768 严格比对通过。阶段拒绝分别差 5,142、5,135 像素，里程碑可删预览分别差 6,830、6,871 像素，既定阈值为 7,000。两种弹窗与页面横向溢出均为 0。关闭后焦点回阶段浮层的删除入口或里程碑更多菜单，删除成功后焦点移至目标标题。截图和差异由 Playwright 记录。
- 既有不可变历史没有引入迁移。新目标的路线修订及路线、阶段切换提议的结构化引用按标识保存。旧开发数据保留原不可变记录，显示时重新解析当前名称和删除标记。保留在其他业务记录的用户或 AI 原文进入残留提示。G2 的跨片历史读取仍由 S3 联验。详见 [API 覆盖](../../planloom-clarify/assets/api-coverage/s2-18-route-deletion.md)。
