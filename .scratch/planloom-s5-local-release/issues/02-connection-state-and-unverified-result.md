# 02: 连接状态与「结果待核实」

Status: resolved
Blocked by: None (can start immediately)

## What to build

编辑过程中服务断连时，用户保留已加载信息和未提交内容。写入被禁用，已有数据标明上次读取的时间，首次访问且没有缓存时显示无可用数据。提交后没有收到响应时显示「结果待核实」，连接恢复后重读相关资源。契约要求幂等键的请求在手动重试时保留原键和版本依据，需要重新裁决的操作改用新提交。未初始化的业务路由跳转初始化，运行中的页面收到 `NOT_INITIALIZED` 时显示无顶栏的整页状态。

## 验收条件

- [x] 在适用页面覆盖断连、恢复、首次无缓存三种连接状态，未提交内容在断连和恢复后都保留。
- [x] 响应不明时显示「结果待核实」。恢复后重读，并以服务端观测证明手动重试没有重复写入（同键重放返回原结果）。
- [x] 需要重新裁决的操作在重试时使用新提交，不复用旧键。
- [x] 运行中收到 `NOT_INITIALIZED` 时显示无顶栏的整页状态，未初始化时业务路由跳转初始化。
- [x] 使用打包服务，在 Playwright Chromium 中以可复现的断连和响应丢失条件采集页面快照及请求记录。

## 验收追踪

- 用户故事 13、14。
- [S5 spec](../spec.md)「设置与恢复连接」 · [HTML 只读快照与本地服务规则 Q8](../../planloom-clarify/issues/07-snapshot-and-service.md)。


## Comments

- 实现决定。沿用健康查询与 TanStack Query 缓存。没有收到 HTTP 响应时显示「服务不可用」，服务响应异常或健康结果为 `DEGRADED` 时显示「服务异常」。业务页和设置读取区保留当前缓存及读取时间，空缓存显示「暂无可用数据。」。恢复后重新读取活跃查询。编辑器在请求结果不明时保留原提交并等待读回，手动重试沿用原键和版本依据。用户重新裁决冲突时生成新提交。运行状态、启动方式及快照自身的结果核实由相应功能票验收。
- 实现决定。独立进程停止的红灯用例复现了首次进入目标页时无法下载路由脚本。将业务路由随 Web 入口加载，并保留日计划站内导航，使已打开的标签页在本地服务停机后仍可进入没有业务缓存的路由。Vite 构建报告入口 JavaScript 压缩后约 445 kB，以及未经 gzip 的分块超过 500 kB 的提示。
- **Verified** · 脱机、恢复及空缓存。[`workspace-availability.spec.ts`](../../../web/tests/workspace-availability.spec.ts) 停止真实的隔离 Java 进程后，从已打开的设置页导航到从未访问过的目标页，读到无可用数据提示。作息编辑的 Playwright 请求故障保留输入 `42`，保存控件被禁用，强制触发表单提交发出的 PATCH 数为 0。连接恢复后实际读取返回 200，输入仍为 `42` 且可保存。缓存提示有有效时间戳，1366×768 与 1440×900 的横向溢出均为 0。见[连接快照](../../../web/tests/expected/connection-recovery.json)。
- **Verified** · 不明结果与手动重放。[`settings-schedule.spec.ts`](../../../web/tests/settings-schedule.spec.ts) 将首次 PATCH 送达打包服务并读取 HTTP 200，再丢弃浏览器响应。页面显示「结果待核实」。断连时读回失败并继续禁用重试。恢复后自动 GET 返回 200，届时仍只发过 1 次写入。手动重试发送相同 `Idempotency-Key` 和完整请求体，服务返回相同版本，保存值为 42。见[请求及服务端结果](../../../web/tests/expected/schedule-uncertain-save.json)。
- **Verified** · 重新裁决。[`goal-edit-browser.spec.ts`](../../../web/tests/goal-edit-browser.spec.ts) 从真实并发写入触发冲突，用户选择保留本页值后，浏览器请求的 `baseVersion` 从 1 更新为 2，幂等键更换。见[冲突重试快照](../../../web/tests/expected/goal-edit-browser.json)。
- **Verified** · 初始化入口和运行中失去初始化。全新实例的业务路由跳转 `/setup`。停机后重启一个没有规划空间的真实实例，延迟健康读回，使已打开页面先收到业务 API 的 HTTP 409 `NOT_INITIALIZED`，页面显示初始化入口，主导航数量为 0。见[设置与规划空间状态快照](../../../web/tests/expected/workspace-availability.json)。
- **Verified** · 合入 01、04、05 后，使用 Node 24.22.3、Java 25.0.4.1、Playwright Chromium 和每例独立的 `HOME`、`CODEX_HOME`、`PLANLOOM_HOME`、端口及 SQLite 验证。Web 构建及类型检查通过，Vitest 1/1。用打包 JAR（SHA-256 `dade27139147130255e488adce93742e757c796443048f9198918649789d5e00`）运行 `workspace-availability.spec.ts settings-sections.spec.ts settings-schedule.spec.ts goal-edit-browser.spec.ts`，10/10 通过。断连、重连、首次无缓存及丢响应截图与请求投影作为 Playwright 附件保存于本次本机产物 `/tmp/planloom-s5/02-test/merged/`，可重跑生成。早期回归中三个 AI 安装用例停在安装器文件未构建的夹具阶段，本票验证未运行 Codex。
