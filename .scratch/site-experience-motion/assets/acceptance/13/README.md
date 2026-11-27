# 工单 13 浏览器、性能与实机验收

候选按 ADR 0010 使用锁定 Playwright 1.65.1／Chromium 159.0.8154.6、真实打包 JAR、环回 HTTP、独立规划空间和迁移后的 SQLite。JDK 25、固定业务时钟、健康 PID、路径和测试 profile 均经夹具核对。真实系统和安装使用另一套隔离的生产 profile。62 行分别记录已测试场景、历史失败和设备或组合缺口。 [逐行结果](coverage.md) · [ADR 0010](../../../../../docs/adr/0010-test-baseline.md)

## 浏览器门禁

- 最终候选 `44e2912e` 的 `npm run verify` 退出 0。JUnit 73、Web 单测 1、本地常规 32、隔离 launchd 2，打包冒烟 4、Chromium 常规 315 均通过。普通回归的一个专用严格用例在下方单独启用。验收 JAR、发行 JAR 与独立副本 SHA-256 一致。正式包的 Inspector 和 Codex 后续旅程通过。185 个 OpenAPI operation 及八条反向用例的契约从 `26a3b34a` 起未变。 [最终回归](verify-44e2912e.log) · [最终双哈希](verify-and-release-44e2912e.sha256) · [契约验证](contract-final.log) · [Inspector 旅程](inspector-44e2912e.log) · [Codex 旅程](codex-44e2912e.log)
- 中间候选 `26a3b34a` 的 `npm run verify` 退出 0。JUnit 73、Web 单测 1、本地常规 32、隔离 launchd 2；打包冒烟 4 和 Chromium 常规 315 均通过。核验 JAR 与发行包 JAR 字节一致。185 个 OpenAPI operation 和八条反向用例一致，真实 Inspector 和真实 Codex 项目后续旅程均通过。 [历次回归之一](verify-final.log) · [当时 JAR 对账](../../performance/acceptance-13/verify-and-release.sha256) · [契约验证](contract-final.log) · [Inspector 实际旅程](inspector-frozen.log) · [Codex 实际旅程](codex-frozen.log)

- 起始候选 `f6508b53` 的本轮 `npm run verify` 为 JUnit 73、Web 单测 1、本地常规 32、隔离 launchd 2，打包冒烟 3、Chromium 常规 304 项通过。另有强制视觉项目。[起始回归](verify-f6508b53.log)
- 在独立复审候选 `4ab726a1` 上复跑了跨页两偏好、真发布回执、长名危险弹窗取消重开、作息两种偏好和真实进程、设置锚点与冷启动。发现数据区缓存状态文字，按实际图像继续修正。 [独立实例与所测范围](../14/interaction-advisor.md)
- 冷启动重复健康读取 2→1，进入缓存路由和历史返回各自仍核实同一进程。真实停服和换 PID 的设置数据区在桌面和 390 位移均为 0，保留焦点、横溢出 0、单条缓存提示，缓存状态从「状态待核实」恢复「正常使用」。[冷启动红灯](cold-red.log) · [设置红灯](settings-red.log) · [同包复测](../14/interaction-advisor-settings-candidate.log) · [375 断线截图](../../performance/acceptance-13/settings-geometry-after-375-offline-header.png)
- 已在两个隔离规划空间确认旧页跨 PID 读取和旧搬迁提交的红灯。候选真实 HTTP 返回 409，新库在核实前不显示、无搬迁记录，完成核实后在新空间打开空表单。首开欢迎状态等待时的同类写入另有原始红灯。 [前态](workspace-ownership-final-red.log) · [已入场复跑](workspace-ownership-green.log) · [首开红灯](settings-init-red.log) · [首开复跑](settings-init-green.log)

## 视觉

`PLANLOOM_ENFORCE_FORMAL_VISUAL=1` 在最终 `44e2912e` 的五项针对性运行中，一项正式门禁通过，四项历史差异仍失败。TA06 任务永久删除弹窗在 1440×900、1366×768 均为 0／139,360 像素差异，尺寸 520×268，溢出 0。十份像素记录逐一匹配 `26a3b34a`。历史参考在冻结 `main@94a5f253` 上复现，逐场景记录在覆盖表。 [最终严格日志](strict-44e2912e.log) · [最终像素计数](strict-44e2912e-pixels.json) · [最终图像和快照](strict-44e2912e-artifacts/) · [07 原参考审阅](../../implementation/07/review.md)


| 强制比较 | 1440×900 差异像素 | 1366×768 差异像素 | 结果 |
| --- | --- | --- | --- |
| TA06 任务永久删除弹窗 | 0 | 0 | 双视口通过 |
| HI01 规则变更历史 | 82,429 | 99,460 | 两视口超容差，冻结旧差异 |
| HI01 删除占位历史 | 43,471 | 39,906 | 两视口超容差，冻结旧差异 |
| TA07 执行历史加载更多 | 44,623 | 35,953 | 两视口超容差，冻结旧差异 |
| TA01 任务列表 | 7,824 | 6,730 | 1440 超容差，冻结旧差异 |

以上裁剪比较的像素容差为 7,000。业务回归结果由同一轮普通测试另行核对。

## 实机与性能

实机记录逐项说明原生 Chrome、系统深色、真正的焦点切换、launchd/终端、Codex、Claude Code 和 Inspector 的证据。VoiceOver 实际播报、实体触点、拖动中真正的系统窗口失焦、原脚本 Finder 直双击和 Claude Code 真实会话授权均保留复测条件。 [实机结果](native.md)

首轮保存冻结 main 和 `f6508b53` 各 110 份轨迹。最终 `44e2912e` 各 55 份常速及 4× 样本均完整。常速关键输入至呈现 p95 最高 35.591 ms，作息相邻 DrawFrame p95 为 9.689 ms，未出现连续完整掉帧。换 PID 的设置意外偏移为 0。发布共同忙态两档均无完整掉帧。最终追加两端 80 份有效配对仍复现相对退化，常速换 PID 读回及 4× 窄屏组合均超过完整掉帧门槛。4× 作息松手切入编辑、设置滚轮和版本历史重开的流水线 p95 重复触线。 [最终各组数据](../../performance/acceptance-13/final/metrics.md) · [发布共同段](../../performance/acceptance-13/final-publish-split/comparison.json) · [最终复测与裁决](../../performance/acceptance-13/README.md#最终相对门槛复测)
