# SE06 同进程取消搬迁的目标校验

`61d2419b` 实测确认 P2。旧设置页显示搬迁目标 X 时，点击「取消更换」清除了同一进程中后来安排的目标 Y。工单 13 的 SE06 并发场景失败，其他验收可以继续。工单 14 要求修正已发现的规格缺失并复跑，工单 15 依赖该门禁，修复或经用户裁决前保持待放行。[工单 10](../../../../issues/10-settings-and-recovery.md) · [工单 14](../../../../issues/14-independent-review.md) · [工单 15](../../../../issues/15-pr-and-local-release.md)

在隔离 SQLite 中使用同一后端的两个独立 Chromium 上下文，经设置的「数据」区操作。候选 JAR 在测试前复制到临时目录，SHA-256 为 `449314610ef8ce4d86526fb36ce8ad87f0034e1d0c35f3d846eb909d20ff512b`。两次安排均为 `MOVE`，`deleteOldDirectory` 均为 `false`。重启请求为 `0`，实际服务 PID 与数据库路径从始至终一致。

| 步骤 | HTTP 状态 | 实际待搬迁目标 |
| --- | --- | --- |
| A 安排 X | `200 SUCCESS` | X |
| B 取消 X | `200 SUCCESS` | 无 |
| B 安排 Y | `200 SUCCESS` | Y |
| A 仍显示 X，点击「取消更换」 | `200 SUCCESS`，请求 PID 匹配当前进程 | 无 |
| B 重新读取 | `200` | 无 |

规格要求「高风险确认列真实目标、范围与后果」，以及「重大操作与永久删除的旧确认依据重新核对」。期望旧取消发现目标变化后保留 Y，并向 A 展示当前安排供重新确认。本次只实测撤回了较新的安排。并发重启及实际目录操作仍待另行验证。[交互规格](../../../../spec.md#全站交互约定) · [探针](same-process-cancellation.spec.ts) · [确定性快照](same-process-cancellation.json) · [实际日志](probe.log)

使用集成工作树的 Playwright 与隔离服务夹具，配置见 [playwright.config.ts](playwright.config.ts)。在原工作树执行下列命令，并把 `PLANLOOM_TEST_JAR` 指向复制的候选 JAR。

```sh
node /Users/silas/workspace/planloom-site-experience-integration/node_modules/@playwright/test/cli.js test --config .scratch/site-experience-motion/assets/acceptance/14/relocation-identity/playwright.config.ts --workers=1 --reporter=line
```

## 修复候选复验

候选 JAR SHA-256 为 `38e1c8cc980ca3f546c8f8e51f04db68c33993135a84761c00a716a8837708e0`。`settings-visual.spec.ts` 和 `workspace-availability.spec.ts` 单 worker 9/9 通过。两条新回归中的旧取消和旧关联重启均携带已替换的原 UUID，返回 `409 PLANNING_SPACE_RELOCATION_CHANGED`。较新的目标 Y 保留且在警告与更换弹窗显示，PID 和数据库路径无变化。既有取消、同进程超时恢复、换进程和数据库降级路径也通过。[候选日志](fixed-settings.log)

Web 类型检查、契约一致性检查及反向用例通过。Redocly 全量与改动前的 20 条规则、消息和指针一致。取消在安排搬迁所用锁内核对 UUID 并写入。关联重启在该锁内核对并准备交接，之后由原有 HTTP 完成回调异步开始进程交接。从受理到旧进程退场仍存在安排被替换的窗口。

## 重启受理后的异步交接窗口

独立探针以一个冻结发行 JAR 启动临时 `launchd` 作业。第一个 HTTP 会话安排非删除的 `NEW X`，携带 X 的原 UUID 发出关联重启，并完整接收 `200 SUCCESS`。JDI 在 `RuntimeRestart.restart` 的方法入口命中一次，仅暂停 `planloom-restart` 线程。第二个 HTTP 会话核验原服务 PID 后取消 X、安排 `NEW Y`，读回 Y 的 UUID 及磁盘安排。恢复交接线程后核对实际 `launchd` 和健康回执的新 PID、规划空间路径、SQLite 完整性。期望新进程使用 Y，X 未创建，原目录的数据库仍在。重启响应表示已准备重启，实际启动读取旧进程退出前持久化的最新安排。

需要 macOS 的 GUI `launchd` 域、JDK 25 和 Python 3.11 或更新版本。HTTP 和一次性 JDWP 端口只监听 `127.0.0.1`。脚本的输入是待验原 JAR 和一个尚未存在的证据目录，脚本不依赖项目构建、浏览器或真实规划空间。 [探针](restart-handoff.py) · [JDI 入口](RestartHandoffBreakpoint.java) · [期望](restart-handoff.expected.json)

```sh
evidence="$PWD/.scratch/site-experience-motion/assets/acceptance/14/relocation-identity"
jdk25=$(/usr/libexec/java_home -v 25)
candidate=/实际待测发行包/server.jar
python3 "$evidence/restart-handoff.py" "$jdk25/bin/java" "$candidate" "$evidence/handoff-evidence"
```

工单 15 候选 `47e6a4bc…` 实机通过。受理 X 后暂停的旧进程仍接受第二会话的取消 X 和安排 Y。恢复后 `launchd` 与健康回执均识别新 PID，SQLite 位于 Y 且完整性为 `ok`，X 未创建、原库仍在。下一轮 Web 复验候选的 `RuntimeRestart` 与 `PlanningSpaceServiceImpl` 字节与该包一致。 [HTTP、PID 和 SQLite 投影](step15-handoff/restart-handoff.json) · [JDI 日志](step15-handoff/jdi.log) · [服务日志](step15-handoff/server.log)
