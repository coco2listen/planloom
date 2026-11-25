# 设置改版 03 · HTML 只读快照移除对账

依据 [工单 03](../../../settings-redesign/issues/03-remove-html-snapshot.md)、[已确认的设置设计](https://github.com/coco2listen/planloom/blob/8cbcc330ddc9849bd13824de8f023289d8174bac/docs/design/frontend/features/settings.figcraft) 和 [数据库结构](../../../../docs/design/database/schema.md)。在 FigCraft 核对了 D1「数据 · 本地路径展开」和行为说明第 8 条。

| 页面或场景 | 契约变更 | 覆盖 |
|---|---|---|
| 设置的规划空间 | `getPlanningSpace` 与 `PlanningSpaceVO` 继续提供位置、数据库文件、应用与日志目录、云同步状态。 | 本票的「数据与快照」仅显示规划空间。分类改名、锚点与搬迁交互由工单 04 实现。 |
| HTML 只读快照设置与手动生成 | 移除 `getSnapshotStatus`、`generateSnapshot`、`updateSnapshotSettings`、专属 DTO、VO 与 `Problem` 数据。 | 已移除三个 Web 专属 operation，无 MCP 工具变更。 |
| 永久删除结果 | 保留各删除 operation 的状态码、响应和幂等约定，删除关于快照生成及结果读回的说明。 | 永久删除沿用原成功反馈。旧稿中的快照残留和清理待核实弹窗已随功能移除。 |

旧快照文件可由用户自行删除。示意页链接无法访问，已确认的 FigCraft 定稿覆盖本票涉及的设置状态。
