# 工单 14 独立复审

独立固定比较点为 `main@94a5f253`。三个未参与第三步实现的审查者分别完成 Standards、Spec、浏览器实操。首轮统一比较 `4ab726a1`；修复后，两条代码审查线对对方负责的变更做增量核对。临时业务回归包与正式候选 JAR 的结果按提交及哈希保留。 [对比提交](review-revisions.txt) · [提交清单](review-commits.txt) · [差异范围](review-diff-stat.txt)

## Standards

| 严重度及覆盖 | 可操作证据 | 裁决与验收归属 |
| --- | --- | --- |
| P2，EX01 | 原计时 POST 提交且丢回执，另一端永久删除相应时段，核实得 410。自动和手动核实后均留着锁。复查又验证了首次读回空之后的重放 410。 | 已修。读回以原键、请求体确认提交身份。已删除有明确反馈，解除核实锁并恢复原路由。原写入未提交时旧动作不得用新键继续。读回失败只允许核实。主责 01、关联 07。 [初始红绿](timer-red.log) · [核实复跑](timer-green.log) · [相邻入口](timer-adjacent.log) · [重放分叉](timer-replay-green.log) |
| P2，SH04、SE07 | 同端口换 PID 和 SQLite 后，原页面健康读取被暂扣，表中曾出现新库任务。首次设置欢迎读回挂起时，旧日界也曾以 200 落入新库。 | 已修。已入场与首读前分别绑定进程。新服务拒绝旧读取和旧设置写入，核实后才可进入新库。主责 10。 [常规旧页红灯](../13/workspace-ownership-final-red.log) · [常规复跑](../13/workspace-ownership-green.log) · [冷开路径红灯](../13/settings-init-red.log) · [冷开复跑](../13/settings-init-green.log) |
| P3，DY02、DY05、EX01–EX04 | 8 个新增核实 HTTP operation 的 Java `@Operation` 缺少契约说明。 | 已同步 8 个 operation 的摘要与说明，并保留独立的 410 响应语义。主责 01、05、06。 [原审查](standards.md) |
| P3，EX02–EX04，维护性判断 | 多个执行接口以相同形状组织操作身份。 | 记录为重复代码的判断项。各调用仍有不同领域渠道、幂等和事务边界。归属 05 的维护观察。 [原审查](standards.md) |

## Spec

| 严重度及覆盖 | 可操作证据 | 裁决与验收归属 |
| --- | --- | --- |
| P1，SH04、SE06、SE07 | 同端口切进程并暂扣旧健康更新，旧页移动表单得到 200 并为新库登记。 | 已修。新库 409；实际无搬迁安排。核实后重开的表单为空。取消、关联重启明确带原进程。主责 10。 [红灯](../13/workspace-ownership-final-red.log) · [复测](../13/workspace-ownership-green.log) |
| P2，SE02 | 两端各改日界，读回仅静默套用新版本，旧草稿可直接覆盖。 | 已修。分别显示业务时区、日界的当前值与草稿，独立选择前禁用保存。保留非冲突输入、真实 200、新版本和原键回执。现有数据提供生效日期。主责 10。 [业务日期复测](business-day-green.log) |
| P2，RU03、SH05 | 键盘确认最后一条新规则提议，焦点落到 `BODY`。 | 已修，保持同一个提议区域及结果。焦点落「新规则已生效」，下一 Tab 到「编辑正文」。主责 09、12。 [红灯](rules-keyboard-red.log) · [绿灯](rules-keyboard-green.log) |
| P2，SE06 | 同一 PID 的旧页仍显示搬迁 X。另一页取消 X、登记 Y。旧页按取消得到 200，Y 实际被清除。两个目录均为隔离 `MOVE`，未重启。 | 用现有搬迁 UUID 校验取消和关联重启，避免旧确认作用于新安排。取消及关联重启均为真实 409、新目标保留，原 PID 与库不变。重启受理到旧进程退出之间，另一请求改动安排的行为尚无验证。主责 10。 [真实复现](relocation-identity/README.md) · [相关浏览器复跑](relocation-identity/green.log) |

## 独立交互顾问

`4ab726a1` 的 11 项独立复跑，10 项通过。设置新增快照指出滚动到数据区后仍显示「正常使用」，而页首缓存提示已出视野。同步使用核实状态后，1440 与 390 断线及复原均保持焦点、区块位移 0 与根溢出 0。TA06 两宽严格像素通过。另核对首轮流水线的多分支、相邻绘制与相对退化的口径。 [独立主报告](interaction-advisor.md) · [最终设置复跑](interaction-advisor-settings-candidate.log) · [性能方法与原始证据](../../performance/acceptance-13/README.md)

`26a3b34a` 冻结包的独立实操门禁 6/6，包括 TA06 两宽、作息两偏好、计时重放 410、规则焦点和两种同 PID 旧搬迁确认。 [独立冻结包复跑](interaction-advisor-frozen.log) · [TA06 像素](interaction-advisor-frozen-ta06-pixels.json)

P2，DY05，归属 01。4× 轨迹中，丢回执后自动核实已开始，旧采集器抓到了短暂出现的手动「读取最新结果」。暂停真实 `publish/result` 的快照复现了同时展示忙态、错误和无须介入的手动按钮。`46d1b45d` 自动核实时沿用原提交忙态。读回失败时显示核实入口。只有确认原写入未提交且完成刷新，才允许同键同体重放。独立代码复审确认成功路由、原请求清理及计时重放 410 的两支均保留。现有 16 项真实 HTTP 浏览器测试通过，自动核实期间快照记录忙态可见、错误及手动入口均不可见。已持有待核实反馈的重进、重连分支沿用既有快照。 [红灯](../13/publish-busy-red.log) · [候选复验](../13/publish-busy-green.log)

## 最终增量复核

- Standards 与 Spec 分别核对 `46d1b45d..f132cf96`。两边均发现路由核实从缓存读取时间戳时，进程及状态可能仍取自上一份渲染。`44e2912e` 核对同一份缓存回执的时间、成功状态、`UP` 和 PID，并让核实回调只更新当次路由状态。首开、快速回到旧地址、恢复、旧 PID 的 HTTP 拒绝各有既有专项。该竞态来自静态核对。 [路由核实实现](/Users/silas/workspace/planloom-site-experience-integration/web/src/layouts/MainLayout.tsx:105)
- 作息焦点仍按规划空间及当次选区持久化，重载、同空间换 PID 与并发重基走原恢复路径。键盘接管先取消旧指针再应用当前选择。日计划复用同一业务时区和格式选项，发布后标题继续一次性聚焦。独立复核未再发现可操作的规格偏差。 [作息专项 16 项](../../performance/acceptance-13/schedule-focus/browser.log) · [性能根因与诊断](../../performance/acceptance-13/README.md)
- `44e2912e` 正式包独立单 worker 实操 9/9 通过。两宽严格删除弹窗、作息两偏好、计时重放 410、规则提交后 Enter/Tab、同 PID 旧搬迁取消／重启，以及发布丢回执按原键回到正式计划标题、用户主动返回后重进继续核实、冷开一次 health 与任务／历史返回同 PID 均有同包证据。 [独立回归](interaction-advisor-44e2912e.log) · [TA06 像素](interaction-advisor-44e2912e-ta06-pixels.json) · [正式 JAR 与独立副本对账](interaction-advisor-44e2912e.sha256)
- SE06 的异步交接窗口经独立静态核对。合同对 HTTP 200 的定义为准备重启，启动时读取持久化的最新安排。要在受理时冻结 X 需新增产品语义，包括是否阻止随后取消、替换及何时解锁。当前实现可重复实测的条件是在隔离 JAR 的交接线程入口单线程暂停，另开会话执行取消和安排并读回实际启动目录。保留该未验证窗口，计入风险记录。 [重启与搬迁合同](/Users/silas/workspace/planloom-site-experience-integration/docs/contracts/openapi.yaml:10745) · [SE06 既有同进程复测](relocation-identity/README.md)

## 收口记录

最终集成候选为 `44e2912eade831ae0c81bc73ea9ad6d2e7dd873f`。62 行覆盖、原有严格画板失败和真实设备缺口与工单 13 对账。现场环境和用例范围沿用相应证据。 [逐行验收](../13/coverage.md) · [两轮 18 项观察对账](original-observations.md) · [实机边界](../13/native.md)

独立实操和代码复核已完成。工单 13 的追加配对仍确认常速换 PID 读回和 4× 窄屏两个整组，以及 4× 作息矩阵、设置滚轮和版本历史重开的子段发生相对退化。13、14 保持待收口，工单 15 的依赖尚未满足。 [性能门槛与两轮对照](../../performance/acceptance-13/README.md#最终相对门槛复测)

[最终固定范围](final-range.txt) · [最终差异](final-stat.txt) · [最终提交索引](final-commits.txt)

## 工单 15 增量复审

Standards 轴复核了 `44e2912e` 之后的性能增量。未发现项目规范违规。PID 作用域查询键由 `setup` 提供统一构造函数，归档和设置复用。

Spec 轴定位了 GO06 的进程交接竞态。归档真实提交成功后，依次暂扣成功回执和新进程的规划空间读取。修复前，完成回执被错误标作规划空间不可用，最终归档版本为 2，且无撤销；修复后，已知结果继续归属原规划空间，核实同一路径后显示一次撤销入口，最终版本为 3。新 PID 已证明是另一空间时继续阻止更新当前空间。换进程错误继续核实原请求，不进入目标版本冲突处置。 [红灯](step15-archive-restart-red.log) · [现有路径与新增回归 49/49](step15-focused-r3.log)

作息矩阵键鼠输入、撤销、窄屏、两层草稿与焦点恢复，设置滚动锚点、状态读回、同库及换库行为均在该 49 项打包 Chromium 回归中通过。后续性能和最终补验见独立记录。 [性能配对与归因](../../performance/acceptance-13/step15-investigation.md)

已补验证预检回执跨 PID 的分支。第二个测试先取得旧进程的真实预检响应，再在新 PID 已生效时释放。修复前没有发出归档结果核实，版本停在 2。修复后先用原键和版本核实，再以同一键重试一次，最终不再归档且版本为 3。最终增量包的六项定向 Chromium 回归均通过，包含两种晚回执顺序、设置缓存位置、旧任务页面和首次业务日期写入的进程隔离。 [预检红灯](step15-archive-restart-red-r2.log) · [两条归档竞态修复](step15-archive-restart-green-r2.log) · [最终六项回归](step15-final-recovery.log)

SE06 的并发窗口补验通过。同一个隔离进程受理 X 的重启、取消 X 及安排 Y，随后新 PID 使用 Y。SQLite 完整性通过，X 未创建，原规划空间保留。 [隔离 JDI、launchd 与 HTTP 证据](relocation-identity/step15-handoff/restart-handoff.json)
