# 13 真实输入、发行组合与前后性能验收

Status: resolved
Blocked by: 12

## 当前结论

放行候选 `199a3c44a16c9d48ccdb74fbe1fb57b84a968c84` 已通过相对性能复测。常速换 PID 读回的掉帧中位数为 6.67% → 4.17%，4× 窄屏站内旅程两轮均在预算内，设置滚轮、版本历史和作息的复测也已收口。浏览器逐行验收与正式候选的双视口结果见证据。 [性能补验](../assets/performance/acceptance-13/step15-investigation.md) · [浏览器与视觉](../assets/acceptance/13/README.md) · [62 行验收](../assets/acceptance/13/coverage.md) · [最终增量复审](14-independent-review.md#当前结论)

真实 Chrome 已补验活动拖动时的系统窗口失焦，切回后松手保留值，键盘仍可调整。VoiceOver 实际播报、实体触点、原脚本 Finder 直接双击、已登录 Claude Code 的真实审批保留待验证和复测条件。 [实机证据](../assets/acceptance/13/native.md)

正式验收。[共用规格](../spec.md) · [依赖与覆盖](../delivery.md)

## 交付结果

用同条件 before/after 轨迹与真实环境复核全站体验，分别记录隔离浏览器与真实端的证据。

覆盖责任为 见关联验收。关联验收覆盖 全部适用行。

## 验收条件

- [x] 跑按 ADR 0010 的打包、隔离 Chromium、真实 HTTP 和现有相关回归。逐行补结果证据，适用根溢出为 0，正式视觉强制开启后双视口通过；保留原异常记录和可追溯 before/after。
- [x] 使用同一设备设置、数据、常速及固定 4× 诊断节流完成六类轨迹。附原始轨迹与重复命令，报告每次及中位数的帧时间、掉帧、部分呈现、输入延迟/处理/呈现、长任务、布局/绘制、意外偏移；按规格门槛定位并重测失败。
- [x] 真实 macOS Chrome、窗口切换、VoiceOver、真实触点分别记录设备、浏览器、步骤与结果。以候选正式安装包在隔离环境实测 Finder 双击、launchd、Web 项目安装、真实 Codex 与 Claude Code 加载、授权、MCP Inspector 及 Web 读回。真实发行链报告哪些实际成功、失败或不可取得设备/权限，保留替代验收与缺口。
- [x] 依照逐行验收记录真实风险剩余；使用设备或账号不可用时保留未验证状态和复测条件，其余路径继续验收。

## 证据

[验收与性能](../spec.md#验收与性能)、[历史严格失败](../assets/chromium/strict-visual-result.json)、[覆盖索引](../delivery.md#逐行验收索引)。

## Comments

### 第四步候选 `44e2912e`

第四步冻结候选为 `44e2912eade831ae0c81bc73ea9ad6d2e7dd873f`。`npm run verify` 退出 0，核验 JAR 与实际发行 JAR 字节一致。185 个 OpenAPI operation 及契约反向用例有通过记录。正式 TA06 删除弹窗在两个视口均为 0 像素差异，根和弹窗横溢出均为 0。扩展严格检查保留冻结 main 可复现的四组历史差异。逐行对账包含 56 行 Web 和 6 行本地／MCP。 [浏览器和视觉](../assets/acceptance/13/README.md) · [62 行记录](../assets/acceptance/13/coverage.md)

该候选在真实 Mac 的 Chrome、隔离 launchd、Web 安装两类客户端、真实 Codex 授权／拒绝及业务交接、Inspector 的 51 个工具及 Web 读回已验证。当时 VoiceOver 实际播报、实体触点、拖动时系统失焦、原脚本 Finder 双击和已登录 Claude Code 的真实会话授权各自保留未验证及复测条件。 [实机结果](../assets/acceptance/13/native.md)

该候选常速、固定 4× 共 22 组 110 份原始轨迹，另存两端发布分段 20 份，以及相对疑点的 80 份有效追加轨迹。常速绝对指标通过，相对指标在该次复测未通过。常速换 PID 读回和 4× 窄屏组合的完整掉帧中位数分别为 6.82% → 13.33%、15.15% → 18.75%，两轮均触线。4× 作息矩阵、设置滚轮和版本历史重开的共同段亦重复超出 p95 门槛。 [该候选各组数据](../assets/performance/acceptance-13/final/metrics.md) · [相对门槛、分段及复现命令](../assets/performance/acceptance-13/README.md#最终相对门槛复测)

### 放行候选 `199a3c44`

常速换 PID 在双方设置页均就绪、按实际 DOM 状态记录的配对中，实际绘制 p95 为 19.985 → 20.750 ms。4× 窄屏站内旅程两轮的完整掉帧中位数为 24.14% → 20.69% 和 25.00% → 23.33%，候选两轮的「后一天」均为零完整掉帧。真实 Chrome 窗口失焦时 Chromium 已释放捕获。 [性能补验](../assets/performance/acceptance-13/step15-investigation.md) · [设备与替代验收](../assets/acceptance/13/native.md)

### 基线 `94a5f253` 与历史画板

第三步保留了 `main@94a5f253` 的原 JAR、环境、采集脚本和 110 份前态轨迹。11 个场景均有常速及 4× CPU 组，每组 1 次暖机、5 次原始测量。一次连接自动恢复抢先与一次版本历史活动帧数不足均已补采，原样本仍保留。采集时存在同设备的并行构建和无头回归，有配对波动的场景随后在空闲环境重采两端。 [采集与差异记录](../assets/performance/README.md) · [逐次汇总](../assets/performance/before-summary.json)

07 的 TA06 两视口严格门禁已通过，根溢出 0。扩展强制视觉时另外观察到三处历史画板失败，分别为规则变更历史、删除任务占位及执行历史加载更多，使用相同锁定 Chromium 与冻结 main 包逐一复现。保留正式复验边界和历史门槛差异。[07 证据](../assets/implementation/07/review.md)。

08 的历史任务列表画板另有 1440×900 超容差，1366×768 通过；同一强制命令已在冻结 `main@94a5f253` JAR 单独复现。任务执行历史的两视口失败与 07 同一项。08 前后浏览器图片哈希一致，未改历史参考。[基线任务列表结果](../assets/implementation/08/main-task-list-formal/tasks-list-formal-actual.json) · [08 对比](../assets/implementation/08/strict-pixels.json)。
