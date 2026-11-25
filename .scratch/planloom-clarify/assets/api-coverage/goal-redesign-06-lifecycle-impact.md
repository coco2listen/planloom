# Goals 复审 06 影响预览覆盖

依据为 [复审规格](../../../goal-redesign/spec.md)、[工单 06](../../../goal-redesign/issues/06-lifecycle-impact-preview.md)、[Goals 画板及入口索引](../../../../docs/design/frontend/README.md#goals)、[页面布局](../../../../docs/design/frontend/page-layout.md)、[确认渠道 Q11–Q13](../../issues/02-confirmation-channels.md#answer)、[目标与任务模型 Q4、Q14–Q15、Q19](../../issues/05-goal-task-model.md#answer)、[数据库设计 §4.7](../../../../docs/design/database/schema.md#47-待确认变更)、[最终交互 G8](../../issues/54-design-gap-fill.md#answer)、[API 草案 Q21–Q22、Q27](../../issues/15-api-draft.md#answer)和[目标与任务契约及结案后修正](../../issues/49-contract-goal-task.md#answer)。

| 画板与行为 | 契约覆盖 |
| --- | --- |
| S10、S27 暂停目标与展开影响，S13 恢复目标。展示任务排程变化、仍能经其他有效归属排程的共享任务，以及保留原业务状态的关联阶段和里程碑。 | 沿用 `tasksLosingSchedulability`、`tasksRegainingSchedulability`、`activePhases`、`openMilestones`。新增 `sharedTasksStillSchedulable`，沿用 `sharedTasksStillSchedulableCount` 供既有消费者读取。 |
| S5、S7、S8 里程碑暂停、恢复及取消。核对相关任务的排程变化和引用该里程碑的退出条件。 | 沿用任务变化和 `exitConditionsReferencing`。同一套现有任务归属路径计算也能提供仍可通过其他目标排程的任务，里程碑预览以同名数组提供明细。 |
| S14、S28、S29 取消目标。在独立展开行核对只读范围和将失效变更。S8 里程碑取消复用失效行。 | 取消目标后对应路线与成果证明只读，关联对象状态保持原状。新增取消目标专属的 `readOnlyObjects`，列出阶段、里程碑和当前成果证明的类型化引用，其成员身份纳入取消目标的预览依据。新增 `pendingChangeInvalidations` 提供每条变更的 `pendingChangeId`、`changeType` 和 `target`，保留原 `pendingChangesToInvalidate`。 |
| S11 预览过期，S12、S24 目标状态反馈。 | 沿用请求 `baseVersion` 和 `previewBasis`。预览仅 Web 可用且无副作用，执行仍按渠道校验、在同一写事务内核对版本与依据，返回 `409 PREVIEW_OUTDATED` 后在原确认入口重新核对。 |
| P4–P9 MCP 创建生命周期提议，由 Web 读取与审核。 | 沿用当前操作、渠道、工具名及 `Result<T>`。新字段为可选字段，旧持久化预览可缺少；已发布 MCP 响应校验允许附加字段。读取新提议时按现行引用方案复原目标名称和删除状态。 |

02 Q13 与 SQLite 部分唯一索引仍限定一个主目标对象同时最多一条 `PENDING`。一个目标的取消操作可包含其自身及各里程碑的多条不同提议。新增明细保留每条提议独立的标识与类型，即使目标引用相同仍逐条展示。影响预览沿用事务内按变更标识校验和执行，不修改提议创建、取代或持久化规则。

升级前已打开的 Web 目标取消预览需刷新。Web 新预览和 MCP 新提议绑定只读对象清单。审核已经持久化的旧目标取消提议时，服务端根据原始预览缺少 `readOnlyObjects` 识别旧格式，沿用原依据和版本绑定。原事实一致时仍可重新校验和确认，原事实变化时失效。其他生命周期操作沿用各自的预览依据。画板的只读明细使用实例名称，成果证明使用所属成果条件名称，保持与目标详情一致。

OpenAPI 差异于 2026-11-24 由主代理复审通过，先于各端实现。

## 验证

- 旧版打包服务运行新 HTTP 预期时缺少类型明细和只读清单，并且增加当前证明后仍接受旧预览。修复后，真实 SQLite 的 5 个生命周期 HTTP 用例全部通过，覆盖双对象排程和共享任务、失效明细的标识与类型、直接版本和相关对象依据过期、Web/MCP 权限，以及旧版存储格式按原事实重新校验、确认和失效。旧格式回归使用对应旧版的序列化依据，验证里程碑状态变化可在目标版本不变时使提议失效，也验证新版 MCP 提议会因新增成果证明而失效。
- 旧界面无法展开新版影响行。修复后，Chromium 用例确认了目标和里程碑入口、明细展开与收起、过期后刷新并再次确认、状态和指定对象的成功提示。相同主目标引用的双变更以浏览器兼容载荷验证，真实 SQLite 另行验证一个目标下不同里程碑的多条提议。1440×900 和 1366×768 中页面及弹窗横向溢出均为 0 px，390 px 宽度中的弹窗横向溢出为 0 px。
- 在两种桌面尺寸查看了 Chromium 输出，与 S10、S11、S28、S29 的影响摘要、过期和展开状态对照。既有可选像素对比使用旧版全站画板，新版视觉检查依据 Goals 定稿画板与实际截图。Web 类型检查和构建通过，ReUI C1–C4 无命中，Maven verify 的 72 个测试和本地 MCP 的 16 个测试通过。

- 复审另用 `2686fe04` 打包服务写入提议，再以修复后的服务打开同一 SQLite 规划空间。未变化的提议确认后为 `APPLIED`，已变化的提议为 `INVALIDATED`。旧版全站生命周期画板的可选严格像素门禁在 `13872cf6` 和修复包上的六项判定相同，均未达到旧阈值。Goals 复审视觉以 S10、S11、S14 和展开态 S29 为准。
