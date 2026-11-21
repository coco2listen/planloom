# 01: 设置页四类导航与分区独立加载

Status: resolved
Blocked by: None (can start immediately)

## What to build

用户打开设置页后，左侧是四类导航，右侧显示当前分类。业务日期、规划空间和 AI 集成等读取区各自加载、刷新和显示失败，一个区失败不影响其他区。服务处于 `DEGRADED` 时，各区按自己依赖的数据决定可用操作，规划空间路径从应用配置读取，健康检查不返回路径。「本地服务」和「数据与快照」两类先放占位，由 06、07 票填充。本票是 S5 设置相关票的前置重构。

## 验收条件

- [x] 左侧四类导航可用键盘移焦和激活，左侧短栏吸顶，右侧内容与顶栏按[页面布局与滚动](../../../docs/design/frontend/page-layout.md)的整页规则滚动。
- [x] 已有的各读取区分别加载、局部失败和重试恢复，使用打包服务在 Playwright Chromium 中采集页面快照。
- [x] `DEGRADED` 时规划空间路径来自应用配置，各区按依赖开放或禁用操作，健康检查响应不含路径。
- [x] 两个视口各保存横向溢出为 `0` 的快照，按同尺寸、同分类、同状态与数据对照定稿画板。

## 验收追踪

- 用户故事 6、12（设置呈现部分）。
- [S5 spec](../spec.md)「设置与恢复连接」 · [设置原始操作与状态](../../planloom-clarify/issues/39-settings-design.md) · [交互状态增补](../../planloom-clarify/issues/54-design-gap-fill.md)。


## Comments

### 2026-11-21 实现决定与验收

- 沿用 `/settings?category=…` 及四类链接的键盘语义。右栏短内容从工作区顶部排布，导航独立吸顶。「本地服务」和「HTML 只读快照」保留标题作为 06、07 的接入位置。
- 三个已有读取区复用 `SettingsReadState` 呈现各自的骨架、失败和重试。业务日期和 AI 集成的刷新失败会提示正在显示上次读取的数据，并暂停涉及该区的写入。规划空间的路径复制只依赖已取得的本地路径。
- `getPlanningSpace` 从 `LocalEnvironment.Settings.workspace()` 取得位置并派生数据库路径。`getHealth` 保留既有四字段。覆盖记录见 [S5 设置读取区对账](../../planloom-clarify/assets/api-coverage/s5-01-settings-reads.md)。
- Verified。打包 JAR 中 Tab 可移焦至四类、Enter 激活并聚焦对应内容。两个视口滚动 200 px 后侧栏顶边为 16 px、顶栏顶边为 −200 px、内容顶边为 −60 px。观察期望为 `web/tests/expected/settings-navigation.json`。
- Verified。Playwright 1.65.1 Chromium 在独立应用目录、用户目录、端口和 SQLite 上对业务日期、规划空间、AI 集成各采集加载和失败截图，三次重试均从真实 HTTP 得到 200。故障注入只替换浏览器的目标读取响应。TDD 红阶段复现 AI 读取失败清空旧状态，绿阶段保留两条客户端状态并禁用安装。观察期望为 `web/tests/expected/settings-sections.json`。
- Verified。移动隔离 SQLite 文件使真实健康状态进入 `DEGRADED`。健康数据的键为 `initialized`、`pid`、`service`、`status`。业务日期 HTTP 500 且修改禁用，规划空间 HTTP 200 且位置匹配应用配置、可复制，AI 区读取成功且安装入口维持可用。验收未执行 AI 安装。观察期望为 `web/tests/expected/workspace-availability.json`。
- Verified。1440×900 与 1366×768 横向溢出均为 0。三种加载、三种读取失败、首次打开时的业务日期降级共七种状态，对同尺寸定稿内容区的差异为 1,131–2,042 像素，均在沿用的 3,000 像素容差之内。浏览器、正式画板、差异和像素计数在 Playwright 输出目录 `/tmp/planloom-s5/01-test/visual`，可从同名测试重新生成。规划空间截图对照范围止于快照区域，06、07 用真实数据验收各自接入区。
- `mvn clean verify` 通过 36 个测试，`web build` 和 Vitest 通过。最终打包 JAR 的六个设置及降级用例通过。较早的打包回归通过 13 个用例，另外通过一个无安装器的集成 HTTP 用例。未启动真实 Codex。
