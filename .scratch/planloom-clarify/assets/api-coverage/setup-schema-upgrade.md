# 初始化升级的运行时覆盖

> 部分已被取代（2026-11-21）：setup 相关行（初始化、接续、接入已有规划空间、需确认的升级、`initialized`）已由 [ADR 0015](../../../../docs/adr/0015-planning-space-auto-provisioning.md) 取代。

S5 03 沿用 [OpenAPI](../../../../docs/contracts/openapi.yaml) 的 setup operation 和 [初始化定稿](../../issues/40-setup-design.md)。业务规则以 [ticket 52 Q15、Q16 与第三轮第 5 条](../../issues/52-contract-setup-settings.md)、[schema.md 的规划空间规则](../../../../docs/design/database/schema.md#planning_space) 和 [ADR 0005](../../../../docs/adr/0005-backend-runtime-and-persistence.md) 为准。

通过 OpenPencil CLI 读取 `planloom.fig` 的 `setup` 页面结构和 Components 的 Badge、Button、Alert、Progress/Segment。以下 ID 对应 `openpencil tree docs/design/frontend/planloom.fig --page setup` 的输出。

| 画板 | operation | 实现 |
|---|---|---|
| 已有规划空间需要升级（`0:5069`） | `checkSetupLocation`、`useExistingPlanningSpace` | 显示实际位置、数据库版本、目标版本和风险。确认携带已检查的规范路径及 `confirmedUpgrade`，服务重读数据库和文件身份。 |
| 数据库升级中（`0:5106`） | `getSetupState` | 轮询 `UPGRADE_EXISTING` 的五步、位置与开始时间。 |
| 数据库升级失败（`0:5170`） | `getSetupState`、`resumeSetup` | 显示失败步骤、原因和可用的恢复文件路径，支持复制、重试及更换位置。 |
| 已有规划空间版本过新（`0:5241`）、已有规划空间无法读取（`0:5280`） | `checkSetupLocation`、`useExistingPlanningSpace` | 显示可判定的兼容性，禁用继续使用；HTTP 拒绝打开不可接入的文件。 |
| 升级成功 临时备份未清理（`0:5315`） | `getSetupState`、`resumeSetup`、`getHealth` | 保留已完成四步、实际备份路径、失败原因及手工移除提示，页面操作为复制路径与重试。 |
