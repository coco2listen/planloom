# 01: 设置页四类导航与分区独立加载

Status: ready-for-agent
Blocked by: None (can start immediately)

## What to build

用户打开设置页后，左侧是四类导航，右侧显示当前分类。业务日期、规划空间和 AI 集成等读取区各自加载、刷新和显示失败，一个区失败不影响其他区。服务处于 `DEGRADED` 时，各区按自己依赖的数据决定可用操作，规划空间路径从应用配置读取，健康检查不返回路径。「本地服务」和「数据与快照」两类先放占位，由 06、07 票填充。本票是 S5 设置相关票的前置重构。

## 验收条件

- [ ] 左侧四类导航可用键盘移焦和激活，左侧短栏吸顶，右侧内容与顶栏按[页面布局与滚动](../../../docs/design/frontend/page-layout.md)的整页规则滚动。
- [ ] 已有的各读取区分别加载、局部失败和重试恢复，使用打包服务在 Playwright Chromium 中采集页面快照。
- [ ] `DEGRADED` 时规划空间路径来自应用配置，各区按依赖开放或禁用操作，健康检查响应不含路径。
- [ ] 两个视口各保存横向溢出为 `0` 的快照，按同尺寸、同分类、同状态与数据对照定稿画板。

## 验收追踪

- 用户故事 6、12（设置呈现部分）。
- [S5 spec](../spec.md)「设置与恢复连接」 · [设置原始操作与状态](../../planloom-clarify/issues/39-settings-design.md) · [交互状态增补](../../planloom-clarify/issues/54-design-gap-fill.md)。
