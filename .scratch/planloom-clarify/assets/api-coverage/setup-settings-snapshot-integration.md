# setup、settings、snapshot、integration 契约覆盖对照

> 部分已被取代（2026-11-21）：setup 相关行（初始化、接续、接入已有规划空间、需确认的升级、`initialized`）已由 [ADR 0015](../../../../docs/adr/0015-planning-space-auto-provisioning.md) 取代。

[契约草案：setup、settings、snapshot 与 integration](../../issues/52-contract-setup-settings.md) 的产出（第二轮 2026-11-19 用户确认）。operation 与字段以 [docs/contracts/openapi.yaml](../../../../docs/contracts/openapi.yaml) 为准：本模块 19 个 operation（新增 17 个，`getHealth`、`getAppShell` 为骨架已有），MCP 工具 2 个（`get_health`、`get_business_day_settings`），其余均为 Web 专属。

## 对账依据

- 画板：用 OpenPencil CLI（`openpencil eval`）读取 `docs/design/frontend/planloom.fig` 的 settings 15 张、setup 9 张、snapshot 4 张画板的全部文字，以及 goal-detail、task-detail 的「永久删除结果 快照残留」画板。
- 页面 ticket 的完整 Answer：ticket 39（settings）、40（setup）、41（snapshot）；业务规则：ticket 07（快照与本地服务）、13（技术选型 Q4、Q9、Q18、Q22、Q29）、03（日界与时区）、02 Q8；ADR 0001、0008、0009；数据库：`schema.md` §4.1、§4.2、§4.8 与 setup、settings、snapshot 表。

覆盖状态：**已覆盖**（契约可表达）、**设计缺口**（画板与已定规则或契约不一致，交 [契约对账与冻结](../../issues/20-contract-freeze.md)）、**不需要接口**。

## 全局

| 页面 | UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|---|
| 全部 | 连接状态「已连接」「服务不可用」「服务异常」 | 服务标识、pid、`UP`/`DEGRADED`、是否已初始化；连接失败即「服务不可用」 | `getHealth` | `HealthVO` | 已覆盖；设计缺口 G26，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| 全部 | 未初始化时进入 `/setup` | `initialized` | `getAppShell` | `AppShellVO` | 已覆盖 |

## settings（15 张）

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 日界 `04:00`「00:00–03:59 归前一个业务日」、业务时区 `Asia/Shanghai`「UTC+08:00 · 中国标准时间」、「当前业务日 11月16日 04:00 – 11月17日 04:00」「自 11月10日 起生效」 | 当前配置、显示名、当前业务日区间、生效日期 | `getBusinessDaySettings` | `BusinessDaySettingsVO.current`、`currentBusinessDay` | 已覆盖 |
| 「修改」 | 是否可修改；已有待生效变更时禁用 | 同上 | `allowedActions`、`blockedActions`（`SCHEDULED_CHANGE_EXISTS`） | 已覆盖；设计缺口 G24，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| 修改弹窗：日界 Select、业务时区 Select | 整点候选（前端常量）、时区候选 | `listTimeZones` | `TimeZoneListVO` | 已覆盖 |
| 生效预览：当前 / 修改后、生效日期、过渡日起止与时长、「生效日期延后：11月17日已有正式计划」、作息例外重新解析 | 预览 | `previewBusinessDayChange` | `BusinessDayChangePreviewVO`（`delay.fixedBy`、`transitionDay.durationMinutes`、`affectedExceptions`） | 已覆盖 |
| 无法衔接：生效日期「无法确定」、过渡日「—」、例外缺口说明、确认修改 Disabled | `applicable: false`、`blockingReasons`、例外问题与时段 | 同上 | `BusinessDayExceptionIssueVO` | 已覆盖 |
| 确认修改 | 写入，绑定预览依据 | `updateBusinessDaySettings` | `UpdateBusinessDaySettingsDTO`；409 `PREVIEW_OUTDATED`、`BUSINESS_DAY_CHANGE_SCHEDULED`，422 `BUSINESS_DAY_CHANGE_INVALID` | 已覆盖 |
| 运行配置：运行中、受管进程 / 非受管、服务地址、「启动于」「上次正常停止」、退出原因未知 | 运行状态 | `getRuntimeStatus` | `RuntimeStatusVO`（`processKind`、`lastNormalStopAt`、`lastExit`） | 已覆盖 |
| 「刷新状态」 | 重新读取 | 同上 | — | 已覆盖 |
| 启动方式两张 Choice 卡片 | 真实启动方式、切换 | `getRuntimeStatus`、`updateLaunchMode` | `UpdateLaunchModeDTO{mode, expectedMode}` | 已覆盖 |
| 启动配置无法识别：「恢复为手动启动」「恢复为登录后自动启动」 | `launchMode: UNRECOGNIZED` 与问题类型、配置文件；以 `expectedMode: UNRECOGNIZED` 恢复 | 同上 | `LaunchModeIssueVO` | 已覆盖 |
| 启动方式切换失败：原因与路径、仍为「手动启动」、「重试」 | 500 `LAUNCH_MODE_UPDATE_FAILED` 与重新读取的真实状态 | `updateLaunchMode` | `Problem.launchModeFailure` | 已覆盖 |
| 「查看日志」 | 日志目录路径 | `getPlanningSpace` | `PlanningSpaceVO.logDirectory` | 已覆盖；设计缺口 G25，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| HTML 快照：文件路径与「复制」 | 快照文件 | `getSnapshotStatus` | `SnapshotStatusVO.file`（`LocalPath`） | 已覆盖；设计缺口 G22，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| 最近一次成功、最近一次失败（时间与原因） | 成功时刻、失败时刻与原因枚举 | 同上 | `lastSuccessAt`、`lastFailure` | 已覆盖；「覆盖 7 个业务日…」为固定说明，不需要数据 |
| 「手动生成」 | 生成 | `generateSnapshot` | 500 `SNAPSHOT_GENERATION_FAILED`、409 `SNAPSHOT_GENERATION_IN_PROGRESS` | 已覆盖 |
| 「包含备注与反馈」开关 | 修改设置，关闭时标记失效并刷新 | `updateSnapshotSettings` | `UpdateSnapshotSettingsDTO` | 已覆盖 |
| 云同步提示（快照卡） | 规划空间的云同步检测 | `getSnapshotStatus` | `SnapshotStatusVO.cloudSync` | 已覆盖 |
| 快照生成失败（原子替换失败、业务操作未回滚、可重试） | 失败原因与文件状态 | 同上 | `lastFailure.code: ATOMIC_REPLACE_UNSUPPORTED` | 已覆盖 |
| 快照残留警告：说明、「重试清理」「复制路径」 | 残留状态、文件路径；重试 | `getSnapshotStatus`、`generateSnapshot` | `fileState: RESIDUE`、`residue` | 已覆盖；设计缺口 G23，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| 规划空间：规划空间、数据库文件、应用目录、日志，各带「复制」；「仅本机」 | 四个路径 | `getPlanningSpace` | `PlanningSpaceVO` | 已覆盖 |
| 规划空间位于云同步目录：徽标、Warning 块、iCloud 实际路径 | 云同步检测 | 同上 | `CloudSyncVO{state: SYNCED, provider: ICLOUD_DRIVE}` | 已覆盖 |
| AI 集成：Codex / Claude Code，MCP、Skill 状态，「3 个已安装」、目录，「最近检查」，「兼容性未验证」 | 实时检查 | `getIntegrationStatus` | `IntegrationStatusVO`（`compatibility`、`skills.installedCount`、`checkedAt`） | 已覆盖 |
| 「一键安装全部」、按客户端「安装 / 重新安装 / 重试」 | 安装所列项 | `installIntegrations` | `InstallIntegrationsDTO.items`、`IntegrationInstallResultVO` | 已覆盖 |
| AI 集成冲突：「处理冲突」、MCP 名称被占用、现有指向 | 冲突详情；不覆盖 | `getIntegrationStatus`、`installIntegrations` | `IntegrationConflictVO` | 已覆盖（「处理冲突」只展开详情，Q11） |
| AI 集成安装失败：codex 路径已失效、未覆盖、Skill 不受影响、「重试」 | 逐项结果与原因 | `installIntegrations` | `IntegrationInstallItemVO.failure`（`PATH_INVALID`）、`ProgramState.PATH_INVALID` | 已覆盖 |
| 加载中 | 各卡片独立加载 | 五个读取 | — | 已覆盖 |
| 服务不可用：提示条、禁用修改与安装、保留上次读取的数据并标为可能过期 | 连接失败 | `getHealth` | — | 已覆盖（前端状态） |

## setup（9 张）

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 进入页面：默认表单或已有状态 | 初始化状态、默认位置、本机时区、默认日界 | `getSetupState` | `SetupStateVO`（`defaults`） | 已覆盖 |
| 名称、位置、「使用默认位置」 | 默认位置 | 同上 | `SetupDefaultsVO.location` | 已覆盖 |
| 位置检查结果（空、正在检查、无法访问、非空且不是规划空间、新建子目录建议） | 位置检查 | `checkSetupLocation` | `SetupLocationCheckVO`（`status`、`inaccessibleReason`、`suggestedSubdirectory`） | 已覆盖；「正在检查」为前端请求中状态 |
| 业务时区 Select（本机时区）、日界 Select、作息「未配置」 | 时区候选、整点常量 | `listTimeZones`、`getSetupState` | `localZoneId` | 已覆盖 |
| 「确认创建」 | 后台初始化 | `startSetup` | `StartSetupDTO`；409 `SETUP_LOCATION_CHANGED` 等 | 已覆盖 |
| 正在初始化：进行中、已用时、四步清单与进度条 | 轮询进度 | `getSetupState` | `status: IN_PROGRESS`、`startedAt`、`steps` | 已覆盖 |
| 初始化失败：失败步骤与原因、「重试」「更换位置」 | 失败信息；接续 | `getSetupState`、`resumeSetup` | `SetupFailureVO` | 已覆盖 |
| 识别到已有规划空间：名称、位置、数据库、初始化完成时间、最近使用、「继续使用」「更换位置」 | 已有空间信息；接入 | `checkSetupLocation`、`useExistingPlanningSpace` | `ExistingPlanningSpaceVO` | 已覆盖；设计缺口 G29、G33，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |
| 初始化未完成（可接续）：已完成步数、四步清单、最近尝试、「继续初始化」 | 可接续的初始化 | `checkSetupLocation`、`resumeSetup` | `InterruptedSetupVO` | 已覆盖 |
| 云同步风险提示 | 位置的云同步检测 | `checkSetupLocation` | `SetupLocationCheckVO.cloudSync` | 已覆盖；设计缺口 G28，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |

## snapshot（4 张）

快照由服务端生成静态文件，不新增 Web 路由、MCP 工具或读取 operation（ticket 41 Answer 第 6 条）；内容由生成实现读取各模块的服务层数据。

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 页头、日期索引、日期分区、计划项与计划外活动、「不包含备注与反馈」变体 | 服务层数据与 `include_notes` | — | — | 不需要接口 |

## goal-detail、task-detail 的永久删除结果

| UI 元素或交互 | 所需数据或操作 | operationId | DTO/VO | 覆盖状态 |
|---|---|---|---|---|
| 「永久删除结果 快照残留」弹窗：说明、快照文件与「复制路径」、「前往设置」 | 删除后读取快照状态 | 各永久删除 operation 之后 `getSnapshotStatus` | `SnapshotStatusVO.residue` | 已覆盖；设计缺口 G22、G27，见 [设计缺口补画](../../issues/54-design-gap-fill.md) |

## 必测场景

第一轮 Q6 的验收项与第二轮 Q20 的场景见 ticket 52 Answer「必测场景」。
