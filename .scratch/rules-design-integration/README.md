# 规则与决策页接入验收

定稿 `rules-7895fdfac018` 已接入 PlanLoom 的 `/rules`、`#decisions` 和 `#decision-<id>`。原项目起点为 `09f5518c`。下表记录原项目打包版的实测结果。两次构建的 10 个静态资源已逐字节比对一致。[构建校验](evidence/project-build-identity.json)

| 验收项 | 状态 | 实测结果 |
| --- | --- | --- |
| 入口与布局 | 通过 | 390、639、640、641、1280 CSS px 的页面横向溢出均为 0。1280 px 主体宽 960 px，行宽 896 px。390 和 1280 px 的规则列表、决策列表与两种详情共 8 组对照，排除顶部 56 px 后，定稿与打包版同数据内容区的差异均为 0 像素。[对照及参考图来源](evidence/visual/comparison.json) |
| 弹窗、焦点与动效 | 通过 | 鼠标和模拟触屏每次打开详情淡入一次，120 ms ease-out。键盘、减少动态效果、进入历史和关闭均即时。Escape 回到触发项，启停导致原行消失时回到已选筛选。正文和范围草稿关闭重开后仍可继续。[布局和动效](evidence/visual/layout-and-motion.json) · [焦点](evidence/business/browser-focus.txt) · [草稿](evidence/business/retained-drafts.json) |
| 规则审核与权限 | 通过 | Web 审核 MCP 创建的四类提议，验证确认、拒绝、重新校验及失效。真实提交成功后丢弃响应，写请求和新增规则均只有一份，核实前重复提交被阻止。导航数与接口同步从 2 到 1 到 0，最后一项消失时隐藏审核区和徽标，待处理决策仍可查看。[审核读回](evidence/business/proposals-run.json) · [导航计数](evidence/business/empty-queue.json) · [渠道权限](evidence/business/http-contract.txt) |
| 规则维护与异常 | 通过 | 390、1280 px 检查正文冲突、范围预览、启停及历史。范围清空后必须选新目标才能恢复，实际删除影响另经 HTTP 用例验证。跨业务日保留筛选，断线保留输入并阻止写入。规则加载、筛选空态及读取失败重试均有记录。[业务逐项验收](evidence/business/README.md) |
| 决策与关联 | 通过 | 三类决策列表仅展示问题，详情可读结论或原因、状态及关联。记录深链、刷新、前进后退、依赖定位和目标／任务跳转均通过。目标删除后可返回决策读到原结论；390 px 验证决策读取失败后原地重试。[决策](evidence/business/decisions-run.json) · [关联与历史回焦](evidence/business/linked-records.json) |
| 工程回归 | 通过 | Web 构建及 TypeScript 检查通过，5 项单测、38 项受影响 Playwright 回归全部通过。后者在原工作区使用隔离打包服务，开启严格视觉门槛，并禁止更新快照。[构建](evidence/project-build.log) · [单测](evidence/project-unit.log) · [38 项回归](evidence/project-regression.log) |

浏览器验收使用桌面 Chromium 系列浏览器和模拟触屏。业务写入使用测试数据库；跨日使用独立服务时钟，断线、指定读取失败和部分空态按场景注入。现有 Web 会话、MCP 渠道权限、版本及幂等校验、审计和 API 契约均沿用原项目。
