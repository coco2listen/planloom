# 工单 03 作息直编验收索引

运行基线为 macOS 27.2.1 (26B131) arm64、Node 24.22.3、Playwright 1.65.1 默认无头 Chromium、JDK 25.0.4.1。浏览器夹具用隔离 PLANLOOM_HOME、环回端口、临时规划空间、真实 SQLite、Flyway 和固定业务钟。打包副本为 `/tmp/planloom-03-evidence/planloom-03.jar`，SHA-256 为 `1fd688e50ace341e1c2a1300847683689050390f68cca7bc957e570345f07f72`，打包源码 `134f1dac` 含 integration `657ca661`。

| 覆盖 | 证据 |
| --- | --- |
| SC01 | `settings-schedule.spec.ts` 覆盖点选、继承列直接建立覆盖、撤销移除、放弃、拆合、恢复整点及保存读回。`welcome.spec.ts` 覆盖未配置建议、保存与返回首次引导。`ScheduleContractTest` 确认从保存时刻切换、此前时段保持原有效作息、当日例外优先、历史已排延期模板。 |
| SC02 | `schedule-matrix-interruption.json` 在两种媒体偏好记录 Escape、DOM pointercancel、Chromium 原生 lostpointercapture、模拟 blur 前后范围，三格预览和清理分别可见。Shift+Arrow 把选区扩到三格，390×844、1200×900、1201×900 都保留三格及零横向溢出，1200/1201 px 采用纵向/横向定位。390 px 用 Chromium CDP 触点拖到三格，单次 PUT 写入，经 HTTP 读回三个时段。既有 Chromium 用例覆盖 Shift 点选、跨边界限制和拆合。 |
| SC03 | `schedule-wheel-interruption.json` 在默认和减少动态均测 56 px 开始拖动、ArrowDown 到 09:31、旧指针到 −84 px 后松开，保留 09:31。原生丢捕获回到 09:30；新 wheel 同样接管旧指针，保留 09:32 并回中；Escape 返回开始时间。补验快速松手实际换档、再按立即回中且值稳定，以及仅默认偏好保留邻档 3D；同一 JAR 连跑 3/3 通过。 |
| SC04 / SH04 关联 | `schedule-draft-reconnect.json` 保留 1 处矩阵编辑及格内 09:20、学习、固定占用、拆分 09:37、输入选区 3–5。同 PID 浏览器网络中断，主动移到设置链接的焦点保留；两轮真实停进程并更换 PID、同标签页重载恢复编辑，显式放弃后清除。`schedule-draft-space-switch.json` 用真实 NEW 更换空目录验证隔离，夹具以原配置路径重新打开旧库后取回草稿。`schedule-cell-conflict.json` 读回后显示当前 09:10 和本地 09:20，核实结束时间、标签及另一格的固定占用保留。`schedule-read-back-required.json` 证明已收到写入回执的场景仍需确认读回，只写一次。`ScheduleContractTest` 验证同内容其他请求、原幂等键、过期模板版本与过期服务 PID。 |
| DY03 关联 | `dayplan-schedule.spec.ts`、`schedule-dst.spec.ts` 与合同回归覆盖日计划原地加入和移除当日例外、时间轴和预算读回、断线原请求、DST。 |
| WE02 关联 | 构建 `local/dist` 后，`welcome.spec.ts` 三例通过，含隔离安装入口、作息保存/返回与开始使用。 |

Chromium 触点和 blur 是模拟。真实触屏、原生跨窗口以及整站正式组合依工单 13 验收。作息 ON/OFF 同 PID 由 Chromium 网络层隔离，实际停服重启由 JAR 子进程停止/启动。支持的「新建空规划空间」以不同数据库路径识别。手工同路径换库没有稳定数据库标识，搬迁会使用新路径下的草稿命名空间。数据库降级叠加格内草稿仍由 SH04 主责工单复测。

红灯含 `/tmp/planloom-03-red-wheel`、`/tmp/planloom-03-red-matrix`、`/tmp/planloom-03-red-recovery`、`/tmp/planloom-03-red-additional`、`/tmp/planloom-03-red-contract.log` 和 `/tmp/planloom-03-red-stale-process.log`。浏览器回归及服务器合同日志位于本目录。

最终结果：Chromium 36/36，补验滚轮 3/3，HTTP 合同 31/31，Spotless、p3c、Web 构建及既有 Vitest 通过。
