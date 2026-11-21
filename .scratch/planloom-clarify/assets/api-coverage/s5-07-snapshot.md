# S5 快照状态与手动生成

- 需求与业务规则使用 [S5 工单 07](../../../planloom-s5-local-release/issues/07-snapshot-content-and-manual-generate.md)、07 Q1–Q4 和 52 Q5–Q6。
- 数据读取和受控文件采用 [snapshot_state](../../../../docs/design/database/schema.md#snapshot_state) 与 ADR 0008。07 提供 getSnapshotStatus、generateSnapshot，08 接续提交互斥，11 接续设置修改。
- 交互使用 [snapshot 定稿](../../issues/41-snapshot-design.md) 和 [设置定稿](../../issues/39-settings-design.md)。OpenPencil 核对 snapshot 的 0:4572、0:5033 和设置的 0:4751、0:6293、0:6383、0:6731，检查 Components 的 Badge 和路径操作。快照是本地文件，设置页负责发出生成请求、展示状态、位置和隐私。
- 真实打包服务及文件的 Playwright 证据见工单 Comments。
