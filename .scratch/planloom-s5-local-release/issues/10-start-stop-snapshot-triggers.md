# 10: 启停触发快照

Status: resolved
Blocked by: 05, 08

## What to build

用户正常停止服务前生成一次快照，停服后可以直接看到最新计划。服务成功启动后也生成一次。正常停止前生成失败时，`planloom stop` 报告失败，服务仍然停止。停服期间不再做定时更新。

## 验收条件

- [x] 用 `planloom stop` 正常停止后，文件反映停止前的数据。停止前生成失败时，输出报告失败，服务实际已停止，退出码符合 05 票的规则。
- [x] `planloom start` 成功后生成一次快照。
- [x] 停服期间跨越业务日界，文件不变。
- [x] 证据为命令输出、快照状态和实际文件。

## 验收追踪

- 用户故事 4、15、23。
- [S5 spec](../spec.md)「快照触发」「正式安装与进程身份」。

## Comments

- 2026-11-21 · 实现决定：启动后把遗留失效核实、受控临时文件清理和例行生成合并成一次。Spring 停止接收 Web 请求后、销毁数据源前生成快照。用应用目录内按 PID 与启停阶段核对的原子回执给安装版 CLI 读回实际结果。
- 2026-11-21 · 实现决定：规划空间未启用时跳过启停生成。停止前生成失败时报告日志位置，服务正常结束，CLI 返回 0。启动确认在已初始化实例等待读回本进程启动快照。
- Verified · macOS 27.2.1 正式发行目录安装至隔离用户主目录，由真实 launchd 启停。正式 CLI 退出 0，停止后 HTML 包含最近录入，重启补建快照并读回 CURRENT。把目标路径布置成包含用户文件的目录，CLI 报告「停止前快照生成失败」，仍停止且退出 0，原用户文件保留。期望在 [CLI 与回执快照](../../../local/test/__snapshots__/snapshot-lifecycle.test.mjs.snap)，运行输出在 /tmp/planloom-s5/evidence/10。
- Verified · 隔离打包 Java 进程发送 SIGTERM 后推进测试时钟跨越业务日界，实际文件未重写，离线 Chromium 无外部请求，显示七格等宽索引和隐私提示。[离线期望](../../../web/tests/expected/snapshot-stopped-offline.json)，截图见 /tmp/planloom-s5/evidence/10/browser/。业务时钟只用于这一隔离测试，正式 LaunchAgent 不设置。
- 2026-11-21 · 评审修复决定：按本地服务 Q12，发布或失败记录提交后写出仅含路径与生成／失败信息的本地状态。停止服务后 `planloom status` 读取它，无需打开业务数据库。历史发行有文件时显示已有文件时间，失败状态按待核实呈现。
- Verified · 正式包的独立本机再验捕获了最新失败后的 `planloom status`。服务停止且原快照路径被目录占用时，输出正确的文件路径、此前的生成时间和本次 `IO_ERROR`，保留该目录的用户文件。见 [真实启停期望](../../../local/test/__snapshots__/snapshot-lifecycle.test.mjs.snap) 与 `/tmp/planloom-s5/evidence/lifecycle-final/`。
- Verified · 集成候选 `4db97876` 重新构建正式包，独立 launchd 启停用例通过。并行压力下曾记录启动结果未确认，此时 JVM 实际在 36.5 秒启动，超过 CLI 的 35 秒上限。浏览器负载结束后同包独立复验通过。日志 `/tmp/planloom-s5/evidence/actual-release-final/lifecycle-standalone.log` 和 `lifecycle-diagnostic-java.log`。
