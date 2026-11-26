# 设置写入结果的原请求核实

工单 10 的 SE02、SC06。核实入口限 Web，复用对应写入的 `Idempotency-Key` 和完全相同的 DTO，在当前规划空间的只读事务查询 `audit.replay`。成功统一返回 `Result<T>`。`data: null` 表示指定请求没有提交。不同操作、载荷或渠道使用同一键会收到正式错误。未核实期间不重放写入。没有变更原有修改操作、渠道或业务授权。

| 核实入口 | 已提交时的 `data` | 验证 |
| --- | --- | --- |
| `POST /api/settings/business-day/result` | `BusinessDaySettingsOutcomeVO` 的原生效日与结果 | 打包 JAR 中已提交但浏览器丢回执、未提交且改值相同、读回失败后的同键同体重试。`web/tests/business-day-settings.spec.ts` |
| `POST /api/schedule/settings/result` | `ScheduleSettingsVO` 的当前偏好及版本 | 共享表单分组保持已有写入，仅核实待确认组，读回最新字段不覆盖已确认的较新版本。`web/tests/schedule-preferences.spec.ts` |
| `POST /api/repetition/settings/result` | `RepetitionSettingsVO` 的当前间隔及版本 | 打包 JAR 中已提交者不再 PATCH，未提交者返回空结果并按同键同体重试，另一组不重复写入。`web/tests/schedule-preferences.spec.ts` |

设计依据为 `docs/contracts/openapi.yaml` 的三个 `*/result` 操作、原有业务日期及复习偏好修改契约、ADR 0012 和 ADR 0014。
