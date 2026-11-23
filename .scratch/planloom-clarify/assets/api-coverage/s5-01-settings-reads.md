# S5 设置读取区对账

来源：[S5 设置工单](../../../planloom-s5-local-release/issues/01-settings-nav-and-sections.md)、[设置与初始化契约决定](../../issues/52-contract-setup-settings.md#answer)、[规划空间数据设计](../../../../docs/design/database/schema.md#planning_space)、[定稿 Figma](../../../../docs/design/frontend/planloom.fig)。

用 OpenPencil CLI 从 `settings` 画板读取分类结构、正文数据与局部加载/失败样式，核对 `Components` 的导航项、骨架、提示、按钮和顶栏。

| 画板 | 操作 | 读取依据与交互 |
| --- | --- | --- |
| 默认业务日期、加载中、业务日期读取失败、服务异常 | `getBusinessDaySettings` | 数据库提供日界、时区和业务日；当前契约见 [设置改版 #05 覆盖](settings-business-day-save.md)。失败可按区重试，旧数据标明上次读取，健康异常或业务日期读取失败时禁用修改。 |
| 数据与快照、规划空间加载中、规划空间读取失败、服务异常 数据与快照 | `getPlanningSpace` | 应用配置提供规划空间位置，数据库文件地址由该位置派生。仅 Web 可读取路径，数据库在服务运行中变为不可用时仍可查看与复制。 |
| AI 集成、AI 集成加载中、AI 集成读取失败、服务异常 AI 集成 | `getIntegrationStatus` | 独立于数据库的集成安装器提供客户端状态。刷新失败时显示旧数据并暂停安装，数据库异常时读取成功的区仍可操作。 |
| 顶栏连接状态、服务异常提示 | `getHealth` | 成功数据只有 `initialized`、`pid`、`service`、`status`。路径通过规划空间操作单独读取。 |

HTTP operation、响应类型与渠道声明沿用契约。启动时的数据结构与初始化状态由 S5 工单 03 处理。运行配置与快照读取由工单 06 和 07 补入各自分类。
