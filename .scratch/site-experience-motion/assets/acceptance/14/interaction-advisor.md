# 工单 14 · 交互与动效独立复审

## 复审对象与口径

- 候选为 `4ab726a1d7c24c95b06411631a94852a5bfa1afa` 的发行 JAR，SHA-256 `232568891f38080a9e353c74e4a19e81505b74d91d9ff1064542e50bcc5b7dc5`。复跑使用临时副本、Java 25、Playwright 1.65.1 锁定的 Chromium 159.0.8154.6，一个无头 worker、实际 HTTP 及每案隔离 SQLite。原始参照为 `main@94a5f253`。[候选 SHA](../13/release-jar-4ab726a1.sha256) · [复跑日志](interaction-advisor-headless.log)
- 这里区分**独立通过**、**既有证据通过**、**失败**和**待验证**。既有证据来自工单专项和 12 集成，设备缺口与未测组合仍保留。每行状态适用于表内明确列出的范围，证据不能在修订、窗口系统、设备和不同性能口径之间转授。[规格](../../../spec.md) · [顾问原观察](../../../advisor-findings.md) · [12 覆盖](../../implementation/12/coverage.md) · [13 逐行明细](../13/coverage-draft.md)

## 代表交互

| 覆盖 ID / 归属 | 复现与原失败 | 候选的可观察结果及边界 |
| --- | --- | --- |
| SH05、GO07、SC01、TA01、EX04 / 08、12 | 用键盘提交里程碑延期，服务端已成功但暂扣回执。按 Escape 和 Enter 后用 Tab 移至设置，再释放回复。默认及 reduce 观察归档、复习开关和作息忙态。B08 含 120/150 ms 自有 thumb 位移与 1 s spinner，B10 忙态落到 BODY 且晚回抢焦。 | 审阅停留在忙态同一区域，Enter 没有二次写入，离开后保持设置焦点。单项与默认、多项与 reduce 一一配对；两种偏好直接测试 thumb 和忙态。reduce 下过渡和自有 spinner 停止，忙态与已保存仍有语义。实际 VoiceOver 播报和交叉偏好矩阵待证。 |
| DY05 / 01 | 发布确认后让隔离 JAR 提交 201，再中止浏览器回执。B05 需要同键重放且目的地落 BODY。 | 一次 POST `201`，一次同键同内容读回 `200`，一份正式计划和一条 `PUBLISHED_FROM_DRAFT` 版本，直接进入相应业务日并聚焦 H1。整页刷新后的待核实续作与同一标签页会话内续作分别判断。 |
| TA06 / 07 | 390×844 用 Enter 开长文任务删除，按 Escape 退出，立即重开。另强制启用双宽正式画板。 | 初始与重开落「取消」，退出回「更多操作」，任务 GET 仍为 200，根与局部溢出均 0。1440×900、1366×768 均为 520×268、0/139,360 差异像素，根与局部溢出均 0。历史画板项目见下表。 |
| SC02–SC04 / 03、12 | 在 09:30 滚轮拖动后调用 DOM `releasePointerCapture`，观察浏览器 `lostpointercapture`，再测试旧指针未松手时 ArrowDown、滚轮接管及快速再按。B08 的 reduce 旧指针可将 09:31 覆盖为 09:33。另停止并重启同一空间的真实隔离 JAR。 | 两偏好均收到实际捕获与失捕获事件，保 09:30；ArrowDown 后 09:31 不被旧鼠标覆盖；滚轮接管到 09:32，Escape 回开始时间；reduce 邻项无 3D 旋转。换 PID/浏览器重载恢复页级与格内输入、选区和焦点。真实系统窗口离焦和物理触点仍需相应输入证据。 |
| SE01、SH04、SE07 / 10、13 | 「数据」深链截住上方 AI 读取，735→390 后释放，再用滚轮、Home 和指针接管。另在 1440 和 390 的数据区停止进程、恢复同一库。 | 上方读回时数据标题相对位移为 0、根溢出 0；三种后续输入能接管。真实断线后旧实现的 4 条状态插入令数据区上移 50/72 px；4ab 的快照观察位移 0、焦点保留、1 条缓存提示且更换位置禁用，恢复后清掉提示。缓存提示出屏时仍可能看到「正常使用」，见下文。 |
| SH01 / 04、13 | 空浏览器 context 首次 `/day/2026-11-19`，随后去任务页并用浏览历史返回。旧候选首屏核实 2 次。 | 首屏核实 1 次，去任务和浏览历史返回均读回同一服务 PID。此项验证请求次数和路由，性能绝对门槛另以最终候选同条件前台轨迹判定。 |

复跑命令，工作目录为候选仓库。当前工作树包含后续修订时，可先以 `git archive 4ab726a1 web/playwright.config.ts web/tests` 将测试树写入独立临时目录并链接项目 `node_modules`，将候选 JAR 复制后核对 SHA。

```sh
export JAVA_HOME="$(/usr/libexec/java_home -v 25)"
export PATH="$JAVA_HOME/bin:$PATH"
export PLANLOOM_TEST_JAR=/tmp/planloom-14-interaction.JLzcjm/server.jar
export PLANLOOM_ENFORCE_FORMAL_VISUAL=1
node_modules/.bin/playwright test --config=web/playwright.config.ts --workers=1 \
  --reporter=line --update-snapshots=none --output=/tmp/planloom-14-interaction.JLzcjm/playwright \
  web/tests/packaged-smoke.spec.ts web/tests/cross-site-consistency.spec.ts \
  web/tests/goal-pending-review.spec.ts web/tests/day-command-recovery.spec.ts \
  web/tests/permanent-goal-task.spec.ts web/tests/schedule-direct-edit.spec.ts \
  web/tests/settings-sections.spec.ts \
  --grep '冷启动复用|开关、保存忙态|暂扣单项和多项|发布已生效但浏览器丢回执|窄屏任务删除|任务删除弹窗对照|作息滚轮丢捕获|同一规划空间重连|数据锚点穿过|设置断线与换进程'
```

## 待关闭发现

交互复跑之外，Standards 与 Spec 报告分别登记了时段删除后的核实、旧列表读取、旧空间搬迁、业务日期字段冲突与规则最后提议返焦。下表在既有窄场景通过旁标出这些更宽的发现。[Standards](standards.md) · [Spec](spec-review.md)

| ID | 严重度、复现、预期与归属 |
| --- | --- |
| SE01、SE07、SH04 | **P2，4ab 的状态显示失败，几何通过。** 在设置「数据」深链停留于底部，停止服务。滚动后的视口可保留数据卡及位置，但缓存徽标在页首；卡内仍显示「正常使用」。用户当前所见状态可能被理解为在线。预期在视口中的相应现有数据行显示当前待核实状态，保留原位与可用性的几何证据。复跑十一项中十项通过。执行到最后一项时，测试已加入局部状态检查，旧 4ab JAR 在 1440 和 390 两次实际返回「正常使用」。位移、焦点、缓存计数、迁移按钮禁用和恢复态均与新版快照一致。[失败实测 JSON](interaction-advisor-4ab-offline-actual.json) · [日志](interaction-advisor-headless.log)主代理在 13 的后继候选加入局部状态；使用同一路径复跑断线/重启两个宽度，并核对 DOM 语义与实际在视口内。 [1440 断线当屏](../../performance/acceptance-13/settings-geometry-after-1440-offline.png) · [375 断线当屏](../../performance/acceptance-13/settings-geometry-after-375-offline.png) |
| SH01、SH04、DY05、DY08、EX01、SH02、GO01、SC02–SC04、ST01–ST02、SE01、SE07 等性能行 | **验收门禁待验证。** 后继二进制必须有清楚的 SHA 配对、常速阈值和 4× 诊断结果。旧候选的异常信号与几何修复都保存，详见下节。归属 13，涉及代码修复时按相同行回归。 |
| RU03、SH05 | **P2，4ab 的最后一条规则新提议确认后焦点失败。** 隔离 4ab JAR 使用现有单条提议测试按 Enter。实际新规则已生效、导航计数清除，结果已显示，焦点落 `BODY`；下一 Tab 到「编辑正文」。预期先落「新规则已生效」结果，再到「编辑正文」。归 09、12。后继候选复跑见下节。[复现日志](rules-keyboard-red.log) · [实际快照](rules-keyboard-red-actual.json) |

### 后继候选复跑

候选 `planloom-0.0.1-acceptance.14.jar` 的独立副本 SHA-256 为 `f47a9d550980716a08b4b176ddc9fc317a3f1379bb56d8a535f8dcfb8b1db527`。规则页将提议子项保留在稳定的 section 下，只随内容变更区域标题与布局。规则浏览器整组 6/6，单提议确认后聚焦「新规则已生效」，下一 Tab 到「编辑正文」。同组继续覆盖窄屏 reduce 审核、计数、拒绝焦点、业务日和字段冲突。[候选复跑](rules-keyboard-green.log)

同一候选的设置断线快照 1/1。1440 和 390 两宽均确认数据卡先为「状态待核实」并禁用更换位置，实际换 PID 后回到「正常使用」。两个阶段均保持原区块焦点、位移 0 与根溢出 0；缓存提示离线一次、恢复移除。该快照读取数据区文字，可见区域几何仍以专项画面核对。[设置复跑](interaction-advisor-settings-candidate.log)

## 首轮轨迹、性能门禁和边界

- 首轮前台 Chromium 使用相同硬件、AC 与 120 Hz 显示模式、锁定 Chromium revision 1255、DPR 1、固定业务钟、种子和 CDP 类别，截图关闭。11 场景各有 1× 和 4×，每组每端 1 次暖机、5 份保留原轨迹。`Scheduler::BeginImplFrame` 多数请求 8.333 ms，因此本机局部动效的两帧预算约 16.67 ms。基线采集有同机并行任务，首次换 PID 和版本历史的短样本有补采和原样保留。安静重采脚本给 1× 与 4× 各选择 7 个 before 场景，after 各 11 个；`compare.py` 只输出组键交集，若拼接首轮的其余组，需逐组注明基线来源。首轮 after SHA-256 为 `6069cde2e968edbddcd8840a91d47813267e2da5250637bcae1f7d33a26ce4a3`，早于冷启动与设置修复。[原采集](../../performance/README.md) · [首轮对照](../../performance/acceptance-13/initial-comparison.json) · [首轮 JAR SHA](../../performance/acceptance-13/jars.sha256)
- 浏览器 `PipelineReporter` 跨多个合成阶段，`presentedPipelineMs` 的 p95 衡量报告持续时间。以 renderer 的 `BeginFrame`/`DrawFrame` 配对可查看相邻绘制节奏，同时结合唯一已调度帧的 Chromium 分类、是否影响平滑和可能漏配的序列。`cadence.py` 当前只纳入相邻序号均有绘制的区间，不能直接衡量停顿或取代掉帧检查；`summarize.py` 的覆盖分段能显示差异，按 reporter 计数也可能把同一调度帧多支路分类合计。原轨迹确认 `schedule-motion-1x-1` 的图层 4、帧 376 同时标全呈现和丢弃，377–379 同时标全呈现和部分呈现。`stats-switch-1x-1` 的帧 371 也同时标全呈现和丢弃。旧汇总的连续掉帧字典按调度序号以后一 reporter 覆盖前者。最终诊断应保留这些分类并用唯一调度帧计算连续完整掉帧。独立检视首轮 `cold-day-1x-1` 前后轨迹均有四个业务标记，无 `EventTiming`，`narrow-date-filter-1x-1` 有 `EventTiming` 以及一条 `LayoutShift`。浏览器事件缺失应保留空值。 [原采集脚本](../../performance/capture.spec.ts) · [汇总实现](../../performance/summarize.py) · [调度分类](../../performance/acceptance-13/cadence.py)
- 首轮常速 `cold-day` 合成流水线 p95 中位数 20.601→26.353 ms，差 +5.752 ms；相邻绘制的五次 p95 中位数为 12.445→13.075 ms，均无唯一调度帧掉帧。`narrow-date-filter`、`publish-lost-receipt`、`publish-timer-review`、`stats-switch` 的 reporter 掉帧比例分别 0→6.250、7.692→14.286、3.571→5.882、13.333→17.647 个百分点。以 `narrow-date-filter` 为例，唯一调度帧分类在两端五次均无 `dropped`，部分呈现每次仍有变化。保留这些原始异常，最终依同一空闲设备和指标归因。发布丢回执的 `publish-withheld-response` 同名段以待核实按钮或目的地「版本历史」为结束条件。1× 旧 before 到待核实，旧 after 已达目的地；此段的同名指标也混入不同后续，性能直接比较需要在共享的按键和真提交/丢回执时刻拆开标记。4× `pending-confirm`、`publish-lost-receipt` 等有额外诊断信号，绝对常速门槛与诊断组分别判定。[对照](../../performance/acceptance-13/initial-comparison.json) · [前调度](../../performance/acceptance-13/before-cadence.json) · [后调度](../../performance/acceptance-13/after-cadence.json)
- `EventTiming` 的延迟、处理、呈现及总时间与脚本的发起到可观察状态为不同量。采集脚本在观测后等两个 `requestAnimationFrame`，并可能等待 HTTP、重启或 fixture routing。关键本地输入 ≤100 ms 用匹配的本地呈现分段及实际事件评估，冷页与网络操作单列。举例，首轮常速 `wheel-keyboard-takeover` 脚本 p95 142.134→149.421 ms，包含十四次 move 及按/松；混合事件的 EventTiming p95 为 26.813→23.389 ms，单次 ArrowDown 若是裁决对象仍需隔离对应帧。新增长任务须沿 renderer 时间线查脚本/布局，`cadence.py` 的 inclusive 子项可相互嵌套。短分段、没有可配对的活跃帧或输入事件、缺失原始分类不能当作通过。[采集脚本](../../performance/capture.spec.ts) · [对照脚本](../../performance/acceptance-13/compare.py)
- 1440 设置旧候选实际断线和恢复发生 y=645→595→645 px，页面高度 1,212→1,387→1,212 px；有 3 条无近期输入的偏移。4ab 的独立页几何 1440 y=645 不变且无偏移，375 y=545 不变但捕捉到无近期输入 `0.000681`，源是分类导航三个链接，记录只有 y/高，不能确定横移数值。375 没有该专项同宽首轮基线，故不能判断该导航偏移是否新引入。状态可见性、几何与 `LayoutShift` 应同时核对。[旧专项](../../performance/acceptance-13/settings-geometry-before.json) · [1440](../../performance/acceptance-13/settings-geometry-after-1440.json) · [375](../../performance/acceptance-13/settings-geometry-after-375.json)

## 正式画板与冻结差异

| 覆盖 ID | 状态、复现与归属 |
| --- | --- |
| TA06 | **独立通过正式门禁。** 07 内容审阅后的专用 `permanent-goal-task` 严格用例，两个桌面视口各 0/139,360 差像素及溢出 0。[独立像素日志](interaction-advisor-ta06-pixels.json)原 B11 回归为 520×268 对历史图 520×284，历史原图与差分可追溯。[B11](../../spec-chromium/formal-visual/result.json) · [07 审阅](../../implementation/07/review.md) |
| HI01 / RU02 | **冻结历史差异。** 强制 `entity-history` 规则变更历史，1440 和 1366 超容差；同一锁定 Chromium 与冻结 main 复现。原画板维护归 HI01 / 08，业务规则归 RU02 / 09。[冻结对照](../../implementation/07/history-formal-frozen.json) |
| HI01 / TA06 | **冻结历史差异。** 强制 `history-business-sources` 的删除占位，两个视口超容差；夹具实际验阶段/里程碑历史与阶段占位，参考名称为已永久删除子任务。归 HI01 / 08，关联 07。[冻结对照](../../implementation/07/history-formal-frozen.json) |
| TA07 | **冻结历史差异。** 强制 `task-execution-history` 加载更多，前后为 44,623／35,953 差像素，截图哈希一致，两宽超容差。归 08。[冻结对照](../../implementation/07/execution-history-formal-frozen.json) · [08 对照](../../implementation/08/strict-pixels.json) |
| TA01 | **冻结历史差异。** 强制 `tasks-visual`，前后为 7,824／6,730 差像素，截图哈希一致，1440 超容差、1366 通过。归 08。[冻结结果](../../implementation/08/main-task-list-formal/tasks-list-formal-actual.json) · [08 对照](../../implementation/08/strict-pixels.json) |

## 原生输入与发行证据

13 原生行记录的正式包 SHA 为 `232568…`。实际 macOS Chrome 158.0.8127.89、系统深色下浅色项目 token、根溢出 0、键盘「待信任目录」focus-visible、窗口前后台切换、Web 双客户端配置写入、实际 launchd、真实 Inspector 均有实测。首轮作息切换窗口流程返回 `HTTP 403`，当时的输入夹具未能进入目标场景，按待验证登记。真实 VoiceOver 首轮未启动，DOM 的礼貌状态检查不替代人机播报。真实触点、Finder 双击实际退出/PATH、Claude 新会话信任及未登录后的实际调用、完整自然语言 Goal Planning 和草稿流程保留各自状态。Codex 的真实接受/拒绝已取得实际审批和持久化对照，和 Inspector 夹具的完整规划路径分别登记。[13 原生发行记录](../13/release-chain.json)

## 覆盖 ID 对账

下表按 `delivery.md` 的 56 个 Web 和 6 个本地行登记。带「既有」的行沿用专项中明确的观测，未独立重跑全部用例。行内的待验证项保留原验收约束和 13 明细中的其余组合。

| ID | 归属 | 结论与证据范围 |
| --- | --- | --- |
| SH01 | 04、13 | 独立通过冷页单次核实和历史响应 PID，04 既有入口/旧链接；最终前台性能待验证。 |
| SH02 | 04、09 | 既有通过六类页面、窄屏断点、Tab、多位徽标及 Chromium 模拟触点；真实物理触点待验证。 |
| SH03 | 04 | 既有通过未知路由、HTTP Problem、无效日期、未来复盘及键盘返回；超长搜索组合待验证。 |
| SH04 | 10、03、05、13 | 独立通过同库换 PID 两层作息草稿及设置位置；4ab 数据状态失败见发现；旧设置搬迁越空间、旧任务获焦读到新库的报告待各自复验。 |
| SH05 | 12、02、04、07 | 独立通过两偏好开关/忙态、真实回执迟到键盘焦点、危险取消重开；既有退出历史和过期提示，VoiceOver 待验证。 |
| WE01 | 04、10、11 | 既有通过同客户端两项、待信任与旧引导保留；原 `aiSkipped=true` 与现行规则差异已裁决，真实播报待验证。 |
| WE02 | 04、03 | 既有通过未配置、失败重试、保存回引导；375 下从作息返程与 reduce 引导继续分开测得。 |
| DY01 | 06、04 | 既有通过日期有效性、返回并恢复原滚动/选择；物理触点和最终窄屏性能待验证。 |
| DY02 | 06 | 既有通过空时段、写入冲突、同值防误归因和失效焦点；筛选叠加移动待验证。 |
| DY03 | 06、03 | 既有通过例外、继承、断线原请求与 DST。 |
| DY04 | 06、04 | 既有通过草稿长文字和较新修订的复核，390 根溢出 0。 |
| DY05 | 01、06 | 独立通过真 201 抛回执后原键读回、目标和版本；整页刷新待核实续作与最终性能待验证。 |
| DY06 | 06、01、12 | 既有通过 B10 默认/reduce 退出重开、晚回、原触发器及 06 历史双宽；最终性能待验证。 |
| DY07 | 06、01、04、05 | 既有通过两侧栏、长名称、未来回返、仅计划外及读回；物理触点待验证。 |
| DY08 | 01、06、12 | 既有通过确认一次、计时继续、可补录、单条礼貌状态；VoiceOver 待验证。 |
| EX01 | 01、12 | 既有通过开始/停止三类回执、唯一运行时段、重锁、跨日和计时文本稳定；硬刷新后的待核实与最终性能待验证；另端永久删除执行时段后的 410 收敛见 Standards。 |
| EX02 | 05 | 既有通过快速提交、执行与任务完成边界及撤销、重锁；reduced 动态偏好与焦点组合待验证。 |
| EX03 | 05 | 既有通过双入口并发保稿选区、重叠与正文冲突；来源及时间只在真实 409 详情验到。 |
| EX04 | 05、06、12 | 独立通过复习开关、取消及空白重开两偏好；既有通过换 PID 和跨库隔离，物理触点待验证。 |
| EX05 | 07、05、09 | 既有通过危险作废恢复、永久删除与统计 0/1200/0 秒及原区域。 |
| EX06 | 06、01、08 | 既有通过 390/reduce 轮次定位和返回、无资格及终态。 |
| GO01 | 08、02 | 既有通过筛选、原滚动及另端重命名后的邻近聚焦；快速物理触点待验证。 |
| GO02 | 08、10 | 既有通过同字段冲突、404 和同库换 PID；硬刷新与挂起 PATCH 后换 PID 待验证。 |
| GO03 | 08、10 | 既有通过成果证明/达成及真实新 PID 保留说明、选区；长路线实体横滚待验证。 |
| GO04 | 08 | 既有通过关联任务、另端更新和重新锁定；编辑同时锁重算待验证。 |
| GO05 | 08 | 既有通过状态和预览过期重审；确认中视口断点变化与提示关联待验证。 |
| GO06 | 02、08 | 既有通过列表可达撤销、同键读回和竞争；真实提示到期与硬刷新/换库续接待验证。 |
| GO07 | 08、09 | 独立通过单/多项实际 HTTP 暂扣和键盘焦点，真实辅助技术读法待验证。 |
| GO08 | 07、08 | 既有通过 Chromium 双窗口预览重核和列表回落；原生窗口跨操作待验证。 |
| TA01 | 08、07、12 | 独立通过包含归档的两偏好开关；既有通过任务筛选/原锚，任务列表另有冻结 1440 差异。 |
| TA02 | 08 | 既有通过窄屏键盘新建和「查看」；物理触点及新建自身提示到期待验证。 |
| TA03 | 08 | 既有通过子任务同/新 PID、取消和原业务日返程；任意来源活动返焦待验证。 |
| TA04 | 08、02 | 既有通过实时依赖重锁、完成/撤销及归档；撤销中另端完成待验证。 |
| TA05 | 08 | 既有通过历史冻结事实、待确认和结果焦点；更正草稿换 PID 待验证。 |
| TA06 | 07、08 | 独立通过窄屏危险焦点/立即重开与正式双宽，既有通过其他删除分支；应用管理 HTML 人工清理响应、硬刷新及真实输入待验证。 |
| TA07 | 08、06 | 既有通过历史重试、原条目和三个复习入口；任意轮次返焦待验证，并有双宽冻结画板差异。 |
| HI01 | 08、07 | 既有通过对象游标/来源、长正文和删引用；窄屏返焦、重复读回和空来源组合待验证，并有两处冻结画板差异。 |
| SC01 | 03、06、12 | 独立通过真实保存时忙态语义及一次已保存，实体矩阵横滚待验证。 |
| SC02 | 03 | 独立通过旧指针移交与快捷操作，既有 1200/1201、拆合与 CDP 触点写入；实体触点待验证。 |
| SC03 | 03、12、13 | 独立通过 Chromium `lostpointercapture`、鼠标与键盘/滚轮接管和 reduce 几何；真实 macOS 窗口、物理触点分别登记。 |
| SC04 | 03 | 独立通过同库换 PID 与重载两层草稿；既有跨库和保存已生效读回失败，提交挂起后整段断线组合待验证。 |
| SC05 | 10 | 既有通过标签颜色、并发改名及引用定位；减动态定位和实际读法待验证。 |
| SC06 | 10、12 | 既有通过偏好独立提交、原键和冲突；深度研究建议开关自身的 reduce 与关闭时序待验证。 |
| RU01 | 09、04 | 既有通过筛选、后台保持选择、长正文、多位徽标及窄屏。 |
| RU02 | 09 | 既有通过 390/reduce 同字段及版本冲突与焦点；关联 HI01 的冻结画板。 |
| RU03 | 09、08 | 既有通过 390/reduce 键盘确认/拒绝、徽标与真实适用范围；4ab 的最后一条新规则提议确认后落 BODY；后继候选已回归通过。实际 VoiceOver 待验证。 |
| RU04 | 09 | 既有通过决策读取失败、关联删除、返回原分组和双宽画板；原生读屏待验证。 |
| ST01 | 09、04 | 既有通过两阶段读回、快切和长范围零溢出；最终常速掉帧待验证。 |
| ST02 | 09、06 | 既有通过键盘、仿真触点、图表口径及尺寸；实体触点、VoiceOver 及 reduce 读回待验证。 |
| SE01 | 10、04、13 | 独立通过 735→390 延迟回读及滚轮/键盘/指针；4ab 缓存状态当屏失败见发现；实体触点待验证。 |
| SE02 | 10 | 既有通过原键归因、时区/日界立即或待生效、保稿；另端并发更改同一日界时，缺少逐字段裁决，见 Spec。系统窄屏选择器待验证。 |
| SE03 | 10、11 | 既有通过隔离项目实际安装器和忽略过期响应；窄屏连续失焦的详情收起落点待验证。 |
| SE04 | 10、11、13 | 既有通过实际写配置与原生 Codex 发现/授权；Claude 信任和实际调用待验证。 |
| SE05 | 10、11、12 | 既有通过实际配置、日志、隔离 launchd；断线叠加剪贴板拒绝待验证。 |
| SE06 | 10 | 既有通过实际路径、确认/取消、恢复、迁移失败；旧已打开搬迁/取消对话能否作用于新空间的静态发现待复验，窄屏取消/失败焦点待验证。 |
| SE07 | 10、03、05、08、13 | 独立通过同库换进程保持作息上下文以及设置位置；4ab 缓存状态当屏失败见发现；旧空间搬迁和旧任务跨空间读取待复验。 |
| LO01 | 11、10、13 | 既有通过实际正式包、隔离 launchd、PID、日志和正式 profile 时钟。 |
| LO02 | 11、13 | 既有通过正式候选终端安装/升级和配置保留，端口冲突早期拒绝；Finder 入口及登录 PATH 待验证。 |
| LO03 | 11、10、13 | 既有通过真实 Chrome Web 写入、终端项目写入和 Codex 发现；Finder 与 Claude 真实信任/调用待验证。 |
| LO04 | 11、13 | 既有通过 Inspector 完整夹具与真实 Codex 审批接受/拒绝的写入 1/0；完整实际 Goal Planning、Claude 审批待验证。 |
| LO05 | 11、01、13 | 既有通过 Inspector/真实 HTTP 草稿及 Web 发布能力；原生对话中的差异裁决和错误话术待验证。 |
| LO06 | 11、01、13 | 既有通过真实 stdio Inspector、原键及跨库隔离和 Codex 权限分支；Claude 登录/批准/真实联验待验证。 |

## 最终冻结包复跑 · `26a3b34a`

冻结提交 `26a3b34af73600f8e48e8ee27e8a9765ab12cc75`，发行目录 `dist/Planloom-0.0.1/server.jar` 与本次独立副本 SHA-256 均为 `73b1e8d6b82f23fbc9622fd732a2bc87c32375834e4144d1ce8ffb371ad543ea`。Java 25、锁定 Chromium、真实隔离 HTTP/SQLite、一个无头 worker。六项悉数通过（1.2 分钟）。同期有集成 `verify`，该批作为功能及画板证据。[最终包执行日志](interaction-advisor-frozen.log)

| ID | 最终包同测场景与验收记录 |
| --- | --- |
| TA06 | 正式门禁显式开启。1440×900、1366×768 均为 520×268，差异各 0/139,360 像素，根和弹窗内部溢出均为 0。四处冻结历史画板差异按上文归属。[本次像素记录](interaction-advisor-frozen-ta06-pixels.json) |
| SC02、SC03 | 两种动效偏好均收到浏览器 `lostpointercapture`。输入保留 09:30，键盘接管后旧鼠标不会覆盖 09:31，滚轮可接到 09:32，Escape 回「开始时间」。实际系统窗口和物理触点以各自原生证据为准。 |
| EX01 | 原键写入已生效且执行时段随后永久删除。重放返回 `410 RESOURCE_DELETED`，临时读回中断后以同键同内容再核实也收到 410。界面告知已永久删除，关闭核实对话，计时可重新开始。此次选中已提交分支。 |
| RU03、SH05 | 单条提议按 Enter 确认后聚焦「新规则已生效」，下一 Tab 到「编辑正文」。正文编辑与 Escape 返焦随原用例通过。 |
| SH04、SE06、SE07 | 两标签页在同 PID 中取消旧安排并创建不同 ID 的新安排；旧窗口的取消和重启均携原 ID 返回 `409 PLANNING_SPACE_RELOCATION_CHANGED`。进程 PID、原数据库和新搬迁目标保留，界面重新呈现新目标。 |

**待验证的重启交接窗口。** 复跑让另一个标签页先替换安排，再让旧窗口送出请求，确认服务器受理时拒绝过时 ID。另一个时序是当前安排的重启已经返回成功，而旧进程尚未退出时，第二个窗口再取消或替换安排。现有代码在准备重启之前核对 ID，响应结束才触发进程交接，下一次启动读取持久化的待更换安排。受理后并发写入能否完成、最终由哪一安排生效，需要可控地暂停真实交接并核对旧、新 PID、HTTP 及最终目录。此次没有运行该时序。[安排查验](/Users/silas/workspace/planloom-site-experience-integration/server/src/main/java/com/planloom/setup/service/impl/PlanningSpaceServiceImpl.java:247) · [响应后的交接](/Users/silas/workspace/planloom-site-experience-integration/server/src/main/java/com/planloom/settings/controller/RestartResponse.java:31) · [启动读安排](/Users/silas/workspace/planloom-site-experience-integration/server/src/main/java/com/planloom/setup/service/impl/WorkspaceRelocation.java:74)
