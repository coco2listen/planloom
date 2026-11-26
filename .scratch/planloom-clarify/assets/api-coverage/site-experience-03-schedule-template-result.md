# 作息模板保存和结果核实

依据 [作息直接操作与断线续作](../../../site-experience-motion/spec.md#03-作息直接操作与断线续作)、[ADR 0017](../../../../docs/adr/0017-schedule-page-template-only.md)、[ADR 0015](../../../../docs/adr/0015-planning-space-auto-provisioning.md) 与[作息模板现行规格](../../../schedule-template-only/spec.md)。模板保存时刻、当日例外优先、已过时段和历史版本口径按既有约定验证。

| UI | 操作 | 请求与证据 | 已验证边界 |
| --- | --- | --- | --- |
| 周矩阵「保存作息」 | `saveScheduleTemplate` | `PUT /api/schedule/template` 保留 `SaveScheduleTemplateDTO` 和原幂等规则。Web 可带 `X-Planloom-Template-Version`，取编辑时的最新模板版本或首次的 `unconfigured`。同一写事务先核实原键，再比较当前版本；基线变动返回 HTTP 409 `VERSION_CONFLICT`。 | 旧调用方省略可选头时继续使用既有写入语义。已提交的同键同内容请求返回原版本；原键未提交且模板已变化时，即使另一请求写入同样的时段，也不会创建新版本。 |
| 同一标签页重连后继续保存 | `saveScheduleTemplate` | Web 从当前 PID 的 `getPlanningSpace` 确认空间，按数据库路径区分标签页内草稿；保存带 `X-Planloom-Service-Pid`。如果启动更换发生在下一次健康轮询之前，服务端比较当前 PID，发现过期即拒绝。 | 正常重启同一配置路径可取回草稿；经「新建空规划空间」切换为空草稿。支持的空间更换以重启生效且新位置须为空或不存在为前提，手工同路径替换数据库没有稳定空间标识。搬迁到另一位置会分配新的草稿命名空间。 |
| 「结果待核实」「读回作息」 | `readScheduleTemplateResult`，`getSchedulePage` | `POST /api/schedule/template/result` 以原键、原 `SaveScheduleTemplateDTO` 查本空间 `audit.replay`。返回 `Result<ScheduleTemplateVersionVO>`，原键未提交时 `data: null`，其他请求占用键时 HTTP 422。只提供 Web 通道。 | 实际回执或幂等记录可以归因；转为「已保存」前读回相同版本。当前模板内容相同的读回不作为原请求证据。数据库与模板结果在现有接口获取，无新写入和无新的业务日固定行为。 |

`ScheduleContractTest` 为 HTTP 证据。Chromium 打包版用 `schedule-direct-edit.spec.ts` 验证两层草稿、实际断线重启、同 PID 网络隔离、换空间、格子冲突及回执后的读回失败。既有 `schedule-public-states.spec.ts` 验证响应丢失后读回、原键原请求重放和单版本写入。业务日界仍随模板写入前的现有读回比较。
